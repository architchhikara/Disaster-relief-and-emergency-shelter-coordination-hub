# System Architecture & Google Cloud Topology

This document describes the production Google Cloud architecture, traffic routing boundaries, data persistence topology, and Infrastructure as Code (IaC) layout for **HavenGrid**.

---

## 1. End-to-End Request Flow

```text
                       Displaced Residents (2G/3G/4G)      Field Responders & SMS Gateways
                                    │                                    │
                                    ▼                                    ▼
                 ┌──────────────────────────────────────────────────────────────────┐
                 │        Global External Application Load Balancer (Anycast)       │
                 │            + Cloud Armor (Adaptive DDoS + Per-IP Rate Limit)     │
                 └──────────────────────┬───────────────────────────┬───────────────┘
                                        │                           │
            GET /guides/*, /maps/*,     │                           │  /api/*, /webhooks/*
            /assets/* (Static Offload)  │                           │  (Dynamic Mutations)
                                        ▼                           ▼
                 ┌──────────────────────────────┐    ┌─────────────────────────────────────┐
                 │  Cloud Storage + Cloud CDN   │    │  Compute Engine Regional MIG        │
                 │  (Multi-Region Bucket)       │    │  (Python 3.12 FastAPI + Uvicorn)    │
                 │  • Gzipped Multilingual HTML │    │  • Min 2 → Max 40 VMs across 3 zones│
                 │  • Offline SVG Evac Maps     │    │  • Autohealing (/healthz :8080)     │
                 │  • Angular Web Bundle        │    │  • HMAC SMS Webhook Verification    │
                 └──────────────────────────────┘    └──────────────────┬──────────────────┘
                                                                        │ Private VPC Peering
                                                                        │ (TLS ENCRYPTED_ONLY)
                                                                        ▼
                                                     ┌─────────────────────────────────────┐
                                                     │  Cloud SQL (PostgreSQL 16 HA)       │
                                                     │  • Regional Primary + Standby Zone  │
                                                     │  • ACID SELECT ... FOR UPDATE Locks │
                                                     │  • UNICEF / G20 DRR Safeguard Flags │
                                                     │  • Automated Backups + 7-day PITR   │
                                                     └─────────────────────────────────────┘
```

---

## 2. Core Google Cloud Building Blocks

### 2.1 Cloud Load Balancing & Cloud Armor (`infra/terraform/main.tf`)

- **Anycast Global Entrypoint**: Terminates traffic at the Google edge closest to affected disaster regions, minimizing TLS handshake latency over degraded cellular links.
- **URL Map Path Isolation (`havengrid-url-map`)**:
  - Static routes (`/guides/*`, `/maps/*`, `/assets/*`) terminate directly at the **Cloud Storage Backend Bucket** (`havengrid-guides-cdn`) with Cloud CDN enabled (`default_ttl = 86400`, `serve_while_stale = 86400`).
  - Dynamic routes (`/api/*`, `/webhooks/*`) forward to the **Compute Engine MIG Backend Service** (`havengrid-api-backend`).
- **Cloud Armor Security Policy (`havengrid-cloud-armor`)**:
  - Enables Adaptive Protection Layer 7 DDoS defense.
  - Enforces per-IP rate limiting (`120 req/min` allow, `HTTP 429` exceed, `300s` ban above `400 req/min`) on mutation endpoints (`/api/(shelters|sos|webhooks)/`).
  - Applies preconfigured OWASP ModSecurity rules (`sqli-v33-stable`, `xss-v33-stable`).

### 2.2 Compute Engine Regional MIG (`infra/terraform/main.tf`, `scripts/shelter_api.py`)

- **Multi-Zone Resilience**: Regional Managed Instance Group distributes `e2-standard-2` instances evenly across 3 availability zones.
- **Autoscaling Policy**: Scales from `min_replicas = 2` (warm standby) up to `max_replicas = 40` targeting `65%` Load Balancing utilization or `70%` CPU utilization with a 45-second cooldown.
- **Zero-Downtime Updates & Autohealing**: Proactive rolling replacement (`max_surge_fixed = 3`, `max_unavailable_fixed = 0`) paired with HTTP `/healthz` checks every 10 seconds.
- **Async Python Service**: `scripts/shelter_api.py` uses FastAPI + `psycopg_pool.AsyncConnectionPool` (2–20 connections per instance) to keep Cloud SQL connection usage bounded.

### 2.3 Cloud SQL for PostgreSQL 16 Regional HA (`infra/terraform/main.tf`, `sql/schema.sql`)

- **High Availability**: `REGIONAL` availability type maintains a synchronous standby replica in a secondary zone for automatic failover.
- **Private-Only Networking**: Public IPv4 is disabled (`ipv4_enabled = false`); connectivity occurs strictly over Private Service Access inside `havengrid-vpc` with mandatory TLS (`ssl_mode = ENCRYPTED_ONLY`).
- **ACID Data Integrity**:
  - `shelters` enforces `CHECK (occupied_beds >= 0 AND occupied_beds <= total_beds)` and `CHECK (children_housed >= 0 AND children_housed <= occupied_beds)`.
  - `reserve_shelter_beds()` acquires a row-level `FOR UPDATE` lock and checks `bed_reservations.idempotency_key` before updating counts and incrementing `version`.
  - `lock_timeout = 5000` prevents lock starvation during extreme write spikes.
- **Disaster Recovery**: Daily automated backups plus 7-day Point-in-Time Recovery (PITR) transaction logs and `deletion_protection = true`.

### 2.4 Cloud Storage & Low-Bandwidth Delivery (`scripts/gcs_sync_guides.py`)

- **Uniform Bucket-Level Access**: Public read-only access (`roles/storage.objectViewer`) is scoped strictly to the static guides bucket; zero PII or operational data is stored in Cloud Storage.
- **Compression & Offline Manifest**: `scripts/gcs_sync_guides.py` applies gzip level-9 compression to HTML, JSON, and SVG guides, sets `Cache-Control: public, max-age=86400, stale-while-revalidate=604800`, and emits `offline-manifest.json` with SHA-256 checksums for client verification.

---

## 3. Infrastructure as Code (Terraform & Infrastructure Manager)

All infrastructure is declaratively defined in HCL under `infra/terraform/` and orchestrated through **Google Cloud Infrastructure Manager** (`infra/infra-manager/deployment.yaml`):

| File | Responsibility |
| :--- | :--- |
| `infra/terraform/main.tf` | VPC, Subnet, Cloud NAT, Private Service Access, GCS Bucket + CDN, Cloud SQL HA, Service Account + IAM, MIG + Autoscaler, Cloud Armor, External LB + URL Map |
| `infra/terraform/variables.tf` | Typed input variables with safe defaults (`min_replicas`, `max_replicas`, `db_tier`, `deletion_protection`) |
| `infra/terraform/outputs.tf` | Exports Anycast LB IP, Cloud SQL connection name & private IP, GCS bucket name, and MIG self-link |
| `infra/infra-manager/deployment.yaml` | Infrastructure Manager deployment specification and `gcloud infra-manager` CLI configuration |

---

## 4. Failure Modes & Graceful Degradation

| Failure Scenario | Built-In Mitigation | User Experience |
| :--- | :--- | :--- |
| **Single Zone Outage** | Regional MIG shifts load to healthy zones; Cloud SQL Regional HA fails over to standby zone (~60s). | Static survival guides remain 100% available via CDN; API mutations recover automatically. |
| **100x Resident Read Storm** | URL map offloads `/guides/*` and `/maps/*` directly to Cloud CDN + Cloud Storage. | Zero additional CPU/memory load on Compute Engine MIG or Cloud SQL. |
| **Loss of Mobile Connectivity** | Angular `ReliefHub` caches shelter snapshot in `localStorage`; guides downloadable as standalone HTML/SVG. | Residents and field teams view cached shelter capacities, helplines, and survival steps offline. |
| **Concurrent Booking Collision** | PostgreSQL `SELECT ... FOR UPDATE` serializes transactions; second caller receives HTTP `409 Conflict`. | Responder immediately sees exact remaining capacity and routes family to next open CFS shelter. |
