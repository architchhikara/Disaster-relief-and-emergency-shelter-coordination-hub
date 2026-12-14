-- HavenGrid Cloud SQL (PostgreSQL 16) Production Schema
-- Enforces ACID bed capacity invariants and UNICEF / G20 DRR (GTRRD)
-- child-centered emergency shelter safeguarding standards.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS shelters (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                   VARCHAR(32) NOT NULL UNIQUE,
  name                   TEXT NOT NULL,
  district               TEXT NOT NULL,
  address                TEXT NOT NULL,
  latitude               DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude              DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  total_beds             INTEGER NOT NULL CHECK (total_beds > 0),
  occupied_beds          INTEGER NOT NULL DEFAULT 0 CHECK (occupied_beds >= 0 AND occupied_beds <= total_beds),
  children_housed        INTEGER NOT NULL DEFAULT 0 CHECK (children_housed >= 0 AND children_housed <= occupied_beds),
  status                 VARCHAR(24) NOT NULL DEFAULT 'OPEN'
                         CHECK (status IN ('OPEN', 'NEAR_CAPACITY', 'FULL', 'STANDBY')),
  hazards_supported      TEXT[] NOT NULL DEFAULT ARRAY['FLOOD', 'EARTHQUAKE', 'HEATWAVE', 'LANDSLIDE', 'DROUGHT'],
  child_friendly_space   BOOLEAN NOT NULL DEFAULT FALSE,
  mhpss_support          BOOLEAN NOT NULL DEFAULT FALSE,
  gender_safe_wash       BOOLEAN NOT NULL DEFAULT FALSE,
  disability_inclusive   BOOLEAN NOT NULL DEFAULT TRUE,
  family_unity_zones     BOOLEAN NOT NULL DEFAULT TRUE,
  school_continuity_kit  BOOLEAN NOT NULL DEFAULT FALSE,
  medical_station        BOOLEAN NOT NULL DEFAULT FALSE,
  backup_power           BOOLEAN NOT NULL DEFAULT TRUE,
  coordinator_phone      VARCHAR(32) NOT NULL,
  version                INTEGER NOT NULL DEFAULT 1,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shelters_coords ON shelters (latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_shelters_status ON shelters (status);
CREATE INDEX IF NOT EXISTS idx_shelters_ccdrr ON shelters (child_friendly_space, gender_safe_wash, mhpss_support);

CREATE TABLE IF NOT EXISTS bed_reservations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shelter_id      UUID NOT NULL REFERENCES shelters(id) ON DELETE RESTRICT,
  beds_delta      INTEGER NOT NULL CHECK (beds_delta <> 0),
  children_delta  INTEGER NOT NULL DEFAULT 0,
  responder_name  TEXT NOT NULL,
  party_reference TEXT NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sos_tickets (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code          VARCHAR(32) NOT NULL UNIQUE,
  source_channel       VARCHAR(24) NOT NULL CHECK (source_channel IN ('SMS_WEBHOOK', 'MOBILE_APP', 'FIELD_RADIO')),
  hazard_type          VARCHAR(24) NOT NULL CHECK (hazard_type IN ('FLOOD', 'EARTHQUAKE', 'HEATWAVE', 'LANDSLIDE', 'DROUGHT', 'MEDICAL')),
  severity             VARCHAR(16) NOT NULL CHECK (severity IN ('CRITICAL', 'URGENT', 'STANDARD')),
  status               VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DISPATCHED', 'RESOLVED')),
  caller_name          TEXT NOT NULL,
  contact_phone        VARCHAR(32) NOT NULL,
  people_count         INTEGER NOT NULL CHECK (people_count > 0),
  children_count       INTEGER NOT NULL DEFAULT 0 CHECK (children_count >= 0 AND children_count <= people_count),
  unaccompanied_minor  BOOLEAN NOT NULL DEFAULT FALSE,
  accessibility_needs  TEXT NOT NULL DEFAULT 'Standard intake',
  latitude             DOUBLE PRECISION NOT NULL,
  longitude            DOUBLE PRECISION NOT NULL,
  location_note        TEXT NOT NULL,
  triage_notes         TEXT NOT NULL,
  assigned_shelter_id  UUID REFERENCES shelters(id),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS supply_inventory (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hub_name        TEXT NOT NULL,
  district        TEXT NOT NULL,
  item_name       TEXT NOT NULL,
  category        VARCHAR(24) NOT NULL
                  CHECK (category IN ('WATER', 'WASH_HYGIENE', 'FOOD', 'MEDICAL', 'CHILD_PROTECTION', 'POWER', 'SHELTER_GEAR')),
  unit            VARCHAR(32) NOT NULL,
  quantity        INTEGER NOT NULL CHECK (quantity >= 0),
  reorder_level   INTEGER NOT NULL CHECK (reorder_level >= 0),
  latitude        DOUBLE PRECISION NOT NULL,
  longitude       DOUBLE PRECISION NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS verified_helplines (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_name  TEXT NOT NULL,
  category     VARCHAR(48) NOT NULL,
  phone_number VARCHAR(32) NOT NULL,
  languages    TEXT[] NOT NULL,
  hours_label  TEXT NOT NULL DEFAULT '24/7 Active',
  verified_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Atomic ACID row-locking bed reservation procedure with child-headcount tracking
CREATE OR REPLACE FUNCTION reserve_shelter_beds(
  p_shelter_id      UUID,
  p_beds_requested  INTEGER,
  p_children_delta  INTEGER,
  p_responder_name  TEXT,
  p_party_reference TEXT,
  p_idempotency_key VARCHAR(128)
) RETURNS TABLE (
  reservation_id UUID,
  new_occupied   INTEGER,
  remaining_beds INTEGER,
  new_status     VARCHAR(24)
) LANGUAGE plpgsql AS $$
DECLARE
  v_total      INTEGER;
  v_occupied   INTEGER;
  v_children   INTEGER;
  v_next_occ   INTEGER;
  v_next_child INTEGER;
  v_status     VARCHAR(24);
  v_res_id     UUID;
BEGIN
  SELECT id INTO v_res_id FROM bed_reservations WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN
    SELECT occupied_beds, total_beds - occupied_beds, status
      INTO v_next_occ, remaining_beds, v_status
      FROM shelters WHERE id = p_shelter_id;
    RETURN QUERY SELECT v_res_id, v_next_occ, remaining_beds, v_status;
    RETURN;
  END IF;

  SELECT total_beds, occupied_beds, children_housed
    INTO v_total, v_occupied, v_children
    FROM shelters
   WHERE id = p_shelter_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHELTER_NOT_FOUND';
  END IF;

  v_next_occ := v_occupied + p_beds_requested;
  IF v_next_occ > v_total THEN
    RAISE EXCEPTION 'INSUFFICIENT_CAPACITY: requested %, remaining %', p_beds_requested, (v_total - v_occupied);
  END IF;
  IF v_next_occ < 0 THEN
    RAISE EXCEPTION 'INVALID_RELEASE: cannot release below zero occupied beds';
  END IF;

  v_next_child := LEAST(v_next_occ, GREATEST(0, v_children + COALESCE(p_children_delta, 0)));

  v_status := CASE
    WHEN v_next_occ >= v_total THEN 'FULL'
    WHEN (v_next_occ::NUMERIC / v_total::NUMERIC) >= 0.85 THEN 'NEAR_CAPACITY'
    ELSE 'OPEN'
  END;

  UPDATE shelters
     SET occupied_beds   = v_next_occ,
         children_housed = v_next_child,
         status          = v_status,
         version         = version + 1,
         updated_at      = NOW()
   WHERE id = p_shelter_id;

  INSERT INTO bed_reservations (shelter_id, beds_delta, children_delta, responder_name, party_reference, idempotency_key)
  VALUES (p_shelter_id, p_beds_requested, COALESCE(p_children_delta, 0), p_responder_name, p_party_reference, p_idempotency_key)
  RETURNING id INTO v_res_id;

  RETURN QUERY SELECT v_res_id, v_next_occ, (v_total - v_next_occ), v_status;
END;
$$;
