# Design Doc: HavenGrid Disaster Relief & Child-Centered Emergency Shelter Hub

| Field | Value |
| :--- | :--- |
| **Status** | Approved / Implemented |
| **Authors** | HavenGrid Architecture & Civic Engineering Team |
| **Reviewers** | Cloud Infrastructure, SRE, Child Protection Advisory |
| **Last Updated** | 2026-12-14 |
| **Standards Reference** | [UNICEF Brazil & G20 DRR Working Group (GTRRD) Shelter Guidelines](https://www.unicef.org/brazil/media/31931/file/gtrrd-g20_en_v2.pdf.pdf) |

---

## 1. Objective

Design and operate a high-availability, low-bandwidth disaster relief and emergency shelter coordination platform that enables municipal civil protection teams, humanitarian volunteers, and displaced residents to:

1. Allocate shelter beds with **strict ACID consistency** so concurrent responders can never double-book the final available slot.
2. Enforce **Child and Adolescent-Centered Disaster Risk Reduction (CCDRR)** safeguards—including Child-Friendly Spaces (CFS), Gender-Safe WASH, MHPSS psychosocial care, disability inclusion, and family unity—at shelter intake and SOS triage.
3. Absorb sudden 100x emergency traffic spikes without degrading transactional write availability, while serving critical survival guides over degraded 2G/3G cellular networks.

---

## 2. Background & Context

During sudden-onset floods, landslides, earthquakes, droughts, and extreme heatwaves, municipal shelter coordination fails in three predictable ways:

1. **Read-Storm Overload**: Tens of thousands of residents simultaneously check evacuation maps and survival instructions, saturating the same backend servers that field responders use to update bed counts and dispatch rescues.
2. **Capacity Race Conditions**: Two rescue buses or intake coordinators attempt to reserve the last remaining beds at an upland shelter simultaneously; without row-level locking and idempotency keys, shelters silently overbook, forcing displaced families back into hazardous zones.
3. **Protection Blind Spots**: Generic bed-count spreadsheets omit disaggregated counts of children and adolescents, fail to verify gender-segregated illuminated WASH facilities, and do not escalate unaccompanied minors to child protection social workers—directly conflicting with the UNICEF Brazil & G20 DRR (GTRRD) shelter protection framework.

---

## 3. Goals and Non-Goals

### Goals

- **Zero Double-Booking**: Guarantee `0 <= occupied_beds <= total_beds` and `0 <= children_housed <= occupied_beds` under concurrent write load via PostgreSQL `SELECT ... FOR UPDATE` row locks and idempotency keys.
- **Static/Dynamic Traffic Isolation**: Offload 100% of evacuation map and multilingual survival guide traffic to Cloud Storage + Cloud CDN at the Global Load Balancer layer so backend Compute Engine VMs only handle authenticated/rate-limited API mutations and triage reads.
- **UNICEF / G20 DRR Compliance by Default**: Embed the 6-point shelter protection checklist, unaccompanied minor auto-escalation (`severity = CRITICAL`), and CFS+WASH dispatch prioritization directly into the data model and UI.
- **2G/Offline Resilience**: Deliver compact text-first survival guides (`< 25 KB` gzipped total) and browser-cached shelter snapshots for intermittent connectivity.
- **Accessible Google Material Design 3 UI**: Meet WCAG 2.1 AA contrast, keyboard focus navigation, and non-color-only state signaling on desktop and mobile viewports.

### Non-Goals

- **Long-Term Case Management / Medical EHR**: HavenGrid handles acute 72-hour emergency intake and referral routing; long-term social welfare case files remain in municipal government systems.
- **Biometric Tracking of Minors**: To prevent privacy harms and comply with child protection data minimization principles, HavenGrid stores aggregated minor counts and party references rather than biometric identifiers or public lists of children's names.
- **Custom Mapping Tile Hosting**: Vector evacuation overlays use lightweight offline-exportable SVG schematics rather than heavy raster tile servers.

---

## 4. Detailed System Design

### 4.1 Frontend Architecture (Angular 21 Zoneless + Material Design 3)

- **Zoneless Signals Reactivity**: All application state is managed via `signal()` and `computed()` inside the singleton `ReliefHub` service (`src/app/services/relief-hub.ts`) with `ChangeDetectionStrategy.OnPush` on every standalone component—eliminating zone.js overhead and minimizing CPU/battery drain on field mobile devices.
- **Reactive Forms Only**: Every mutation form (atomic bed check-in, shelter registration, SOS intake, helpline verification) uses strictly typed Angular Reactive Forms with client and server validation.
- **Four Focused Operational Views**:
  1. `OperationsView` (`src/app/components/operations-view.ts`): 4-metric tabular summary strip, interactive geospatial MHEWS map (`SectorMap`), selected shelter inspector with live UNICEF/G20 DRR 6-point safeguard toggles, atomic check-in/release form with concurrent lock verification, and filterable shelter registry.
  2. `SosTriageView` (`src/app/components/sos-triage-view.ts`): Real-time triage queue with unaccompanied minor priority banners and smart CFS+WASH shelter pre-selection during dispatch.
  3. `SuppliesHelplinesView` (`src/app/components/supplies-helplines-view.ts`): Atomic non-negative inventory adjustments across Water, WASH/Dignity, Infant Nutrition, Child Protection, Medical, and Power categories, plus verified municipal and GBV/Child Protection referral helplines.
  4. `GuidesView` (`src/app/components/guides-view.ts`): 5-language (EN, PT, ES, FR, HI) offline survival guides including the UNICEF/G20 DRR Child-Centered Shelter schematic, 2G low-bandwidth toggle, and standalone offline HTML downloads.
- **Strict UI Isolation**: Infrastructure and IaC details are intentionally excluded from the resident/responder UI to minimize cognitive load during high-stress emergency operations; engineering blueprints live strictly in `/infra`, `/sql`, `/scripts`, and `/docs`.

### 4.2 ACID Concurrency & Row-Locking Protocol

Shelter bed mutations (`POST /api/shelters/:id/reserve`) execute the following transactional contract (implemented in PostgreSQL `sql/schema.sql:reserve_shelter_beds()` and mirrored in the Python FastAPI service `scripts/shelter_api.py` and local Node SSR store `src/server-store.ts`):

1. **Idempotency Deduplication**: Look up the request's `Idempotency-Key` header in `bed_reservations`. If present (e.g., due to flaky mobile/SMS retries), immediately return the original committed result with HTTP `200` without mutating counts.
2. **Pessimistic Row Lock**: Execute `SELECT total_beds, occupied_beds, children_housed FROM shelters WHERE id = $1 FOR UPDATE`. Concurrent transactions targeting the same shelter serialize cleanly on the single row lock (`lock_timeout = 5000ms` configured in Cloud SQL to fail fast rather than pile up connections).
3. **Invariant Check**: Verify `0 <= occupied_beds + beds_delta <= total_beds`. Violations abort the transaction and return HTTP `409 Conflict` with the exact remaining bed count.
4. **Atomic Commit**: Update `occupied_beds`, `children_housed`, derived `status` (`OPEN` / `NEAR_CAPACITY` >= 85% / `FULL`), increment optimistic `version`, and append an immutable row to `bed_reservations` in the same transaction.

### 4.3 SOS Triage & Child Protection Escalation

When an SOS ticket is ingested via `POST /api/sos` or `POST /api/webhooks/sos-sms`:

- **HMAC Verification**: External SMS gateway webhooks must supply a valid `X-HavenGrid-Signature` (HMAC-SHA256 over raw body).
- **Mandatory Escalation Rule**: If `unaccompanied_minor == true`, the server unconditionally elevates `severity` to `CRITICAL`, regardless of the caller-submitted severity.
- **Transactional Dispatch**: `PATCH /api/sos/:id/dispatch` invokes the atomic bed reservation lock for `ticket.people_count` (and `ticket.children_count`) with deterministic idempotency key `dispatch-{ticketId}-{shelterId}` before marking the ticket `DISPATCHED`.

### 4.4 REST API Contract Summary

| Method & Path | Purpose | Key Status Codes |
| :--- | :--- | :--- |
| `GET /api/overview` | Fetch current snapshot of shelters, ledger, SOS queue, supplies, helplines | `200`, `429` |
| `POST /api/shelters` | Register a new shelter with coordinates and CCDRR safeguards | `201`, `400` |
| `PATCH /api/shelters/:id/safeguards` | Toggle individual UNICEF/G20 DRR protection checklist items | `200`, `404` |
| `POST /api/shelters/:id/reserve` | Atomic check-in/release (`Idempotency-Key` header supported) | `200`, `400`, `404`, `409` |
| `POST /api/shelters/:id/simulate-race` | Execute 2 concurrent reservations to verify zero double-booking | `200`, `404` |
| `POST /api/sos` | Ingest SOS triage ticket (auto-escalates unaccompanied minors) | `201`, `400` |
| `PATCH /api/sos/:id/dispatch` | Atomically lock shelter beds and dispatch SOS party | `200`, `404`, `409` |
| `PATCH /api/sos/:id/resolve` | Mark SOS ticket resolved | `200`, `404` |
| `POST /api/supplies/:id/adjust` | Increment/decrement supply stock with non-negative check | `200`, `400`, `409` |
| `POST /api/helplines` | Publish a verified municipal or child-protection helpline | `201`, `400` |

---

## 5. Security, Privacy & Child Protection Governance

- **Edge Protection (Cloud Armor)**: Per-IP rate limiting (`120 req/min`, 300s ban above `400 req/min`) on `/api/*` and preconfigured OWASP SQLi/XSS WAF rules protect Cloud SQL and MIG capacity from abusive traffic or bot floods.
- **Network Isolation**: Cloud SQL PostgreSQL runs with `ipv4_enabled = false` on a private VPC peering range; only Compute Engine MIG instances inside `api_subnet` can reach port `5432` over mandatory TLS (`ssl_mode = ENCRYPTED_ONLY`).
- **Child Protection Data Minimization**: Shelter tables record numeric `children_housed` counts—never names, ages, or photos of minors—limiting exposure risk in the event of device loss in the field.
- **Least-Privilege IAM**: Compute Engine VMs run under a dedicated service account (`havengrid-api-sa`) granted only `roles/cloudsql.client` and `roles/logging.logWriter`.

---

## 6. Alternatives Considered & Trade-offs

| Decision | Chosen Approach | Alternative Considered | Rationale |
| :--- | :--- | :--- | :--- |
| **Bed Count Concurrency** | PostgreSQL `SELECT ... FOR UPDATE` + `CHECK` constraint | NoSQL document store (Firestore) with client-side transactions | Relational `CHECK` constraints, SQL audit joins, and deterministic row-level lock queuing provide simpler, auditable ACID guarantees for high-contention single-shelter bookings. |
| **Static Survival Guides** | Cloud Storage Backend Bucket + Cloud CDN via LB URL Map | Serving guides from Compute Engine API VMs | Completely decouples massive resident read spikes from responder write latency and reduces compute cost during disasters. |
| **Backend Compute** | Regional Compute Engine MIG (Python FastAPI + Uvicorn) | Single zonal VM or unmanaged instances | Multi-zone MIG provides zero-downtime proactive rolling updates, HTTP `/healthz` autohealing, and elastic 2→40 replica scaling. |
| **Offline Evacuation Maps** | Lightweight inline/exportable vector SVG (`< 15 KB`) | Heavy raster map SDK tiles | Works reliably over congested 2G links and remains readable when offline without external API dependencies. |

---

## 7. Testing & Verification Plan

- **Unit & Component Tests**: Angular Vitest suite (`npm test`) verifying signal derivations, form validators, and child-protection escalation logic.
- **Static Analysis & AOT Gate**: Strict TypeScript (`strict: true`, `noPropertyAccessFromIndexSignature: true`), Angular AOT production build (`npm run build`), and `angular-eslint` accessibility checks (`npm run lint`).
- **Concurrency Verification**: Automated simultaneous reservation test (`POST /api/shelters/:id/simulate-race`) verifying that two concurrent responders racing for the remaining bed(s) yield exactly one HTTP `200` and one HTTP `409 Conflict`.
- **Infrastructure Validation**: `terraform validate` and Infrastructure Manager preview (`gcloud infra-manager deployments apply --preview`) prior to production rollout.
