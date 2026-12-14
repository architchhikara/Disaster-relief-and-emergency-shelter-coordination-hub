"""HavenGrid Compute Engine MIG Backend API (Python 3.12 + FastAPI + psycopg3).

Follows the Google Python Style Guide and implements ACID shelter bed
reservations plus UNICEF / G20 DRR (GTRRD) child-centered safeguarding triage.
"""
from __future__ import annotations

from contextlib import asynccontextmanager
import hashlib
import hmac
import os
from typing import Literal
import uuid

from fastapi import FastAPI, Header, HTTPException, Request
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, Field

DB_CONNINFO = (
    f"host={os.environ.get('DB_HOST', '127.0.0.1')} "
    f"dbname={os.environ.get('DB_NAME', 'havengrid')} "
    f"user={os.environ.get('DB_USER', 'havengrid_api')} "
    f"password={os.environ.get('DB_PASSWORD', '')} "
    "sslmode=require"
)
WEBHOOK_SECRET = os.environ.get("SMS_WEBHOOK_SECRET", "").encode("utf-8")

pool: AsyncConnectionPool | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
  """Manages async PostgreSQL connection pool startup and teardown."""
  global pool
  pool = AsyncConnectionPool(
      conninfo=DB_CONNINFO, min_size=2, max_size=20, open=False
  )
  await pool.open()
  try:
    yield
  finally:
    await pool.close()


app = FastAPI(
    title="HavenGrid Relief Coordination API",
    version="2.0.0",
    lifespan=lifespan,
)


class ReservationRequest(BaseModel):
  """Payload for atomic shelter bed check-in or release."""

  beds_delta: int = Field(
      ..., ge=-50, le=50, description="Positive to reserve, negative to release"
  )
  children_delta: int = Field(
      default=0,
      ge=-50,
      le=50,
      description="Disaggregated count of children/adolescents in party",
  )
  responder_name: str = Field(..., min_length=2, max_length=120)
  party_reference: str = Field(..., min_length=2, max_length=120)


class SosWebhookPayload(BaseModel):
  """Payload for SMS/field triage with child protection indicators."""

  source_channel: Literal["SMS_WEBHOOK", "MOBILE_APP", "FIELD_RADIO"] = (
      "SMS_WEBHOOK"
  )
  hazard_type: Literal[
      "FLOOD", "EARTHQUAKE", "HEATWAVE", "LANDSLIDE", "DROUGHT", "MEDICAL"
  ]
  severity: Literal["CRITICAL", "URGENT", "STANDARD"]
  caller_name: str
  contact_phone: str
  people_count: int = Field(..., ge=1, le=200)
  children_count: int = Field(default=0, ge=0, le=200)
  unaccompanied_minor: bool = False
  accessibility_needs: str = "Standard intake"
  latitude: float = Field(..., ge=-90, le=90)
  longitude: float = Field(..., ge=-180, le=180)
  location_note: str
  triage_notes: str


@app.get("/healthz")
async def health_check() -> dict[str, str]:
  """HTTP health check endpoint probed by Cloud Load Balancing & MIG."""
  return {"status": "ok"}


@app.post("/api/shelters/{shelter_id}/reserve")
async def reserve_beds(
    shelter_id: uuid.UUID,
    payload: ReservationRequest,
    idempotency_key: str = Header(..., alias="Idempotency-Key"),
) -> dict[str, str | int]:
  """Executes an ACID transaction with SELECT ... FOR UPDATE row locking.

  Prevents two responders from double-booking the final shelter slot while
  updating disaggregated child occupancy counts.
  """
  assert pool is not None
  async with pool.connection() as conn:
    async with conn.transaction():
      try:
        cur = await conn.execute(
            """
            SELECT reservation_id, new_occupied, remaining_beds, new_status
              FROM reserve_shelter_beds(%s, %s, %s, %s, %s, %s)
            """,
            (
                shelter_id,
                payload.beds_delta,
                payload.children_delta,
                payload.responder_name,
                payload.party_reference,
                idempotency_key,
            ),
        )
        row = await cur.fetchone()
      except Exception as exc:
        msg = str(exc)
        if "INSUFFICIENT_CAPACITY" in msg:
          raise HTTPException(
              status_code=409,
              detail="Shelter capacity exceeded under atomic lock.",
          ) from exc
        if "SHELTER_NOT_FOUND" in msg:
          raise HTTPException(
              status_code=404, detail="Shelter not found."
          ) from exc
        raise HTTPException(
            status_code=400, detail="Reservation rejected."
        ) from exc

  return {
      "reservation_id": str(row[0]),
      "occupied_beds": row[1],
      "remaining_beds": row[2],
      "status": row[3],
  }


@app.post("/api/webhooks/sos-sms", status_code=201)
async def ingest_sos_webhook(
    request: Request,
    payload: SosWebhookPayload,
    x_havengrid_signature: str | None = Header(default=None),
) -> dict[str, str | bool]:
  """Ingests SMS or field triage webhooks with HMAC-SHA256 verification.

  Automatically escalates severity to CRITICAL when an unaccompanied minor is
  reported, per UNICEF / G20 DRR child protection protocols.
  """
  raw_body = await request.body()
  if WEBHOOK_SECRET:
    expected = hmac.new(WEBHOOK_SECRET, raw_body, hashlib.sha256).hexdigest()
    if not x_havengrid_signature or not hmac.compare_digest(
        expected, x_havengrid_signature
    ):
      raise HTTPException(
          status_code=401, detail="Invalid webhook HMAC signature."
      )

  effective_severity = (
      "CRITICAL" if payload.unaccompanied_minor else payload.severity
  )
  ticket_code = f"SOS-{uuid.uuid4().hex[:6].upper()}"
  assert pool is not None
  async with pool.connection() as conn:
    async with conn.transaction():
      await conn.execute(
          """
          INSERT INTO sos_tickets (
            ticket_code, source_channel, hazard_type, severity,
            caller_name, contact_phone, people_count, children_count,
            unaccompanied_minor, accessibility_needs,
            latitude, longitude, location_note, triage_notes
          ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
          """,
          (
              ticket_code,
              payload.source_channel,
              payload.hazard_type,
              effective_severity,
              payload.caller_name,
              payload.contact_phone,
              payload.people_count,
              min(payload.people_count, payload.children_count),
              payload.unaccompanied_minor,
              payload.accessibility_needs,
              payload.latitude,
              payload.longitude,
              payload.location_note,
              payload.triage_notes,
          ),
      )
  return {
      "ticket_code": ticket_code,
      "status": "PENDING",
      "child_protection_escalated": payload.unaccompanied_minor,
  }
