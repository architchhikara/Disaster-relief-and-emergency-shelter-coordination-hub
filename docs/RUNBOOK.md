# HavenGrid Production SRE Runbook

This runbook follows **Google Site Reliability Engineering (SRE)** practices for operating HavenGrid during steady-state municipal readiness and active disaster events.

---

## 1. Service Level Indicators (SLIs) & Objectives (SLOs)

| User Journey | SLI Definition | 30-Day SLO Target | Error Budget (30d) |
| :--- | :--- | :--- | :--- |
| **Static Survival Guides & Maps** | Proportion of `GET /guides/*` & `/maps/*` requests returning HTTP `2xx`/`3xx` from Cloud CDN | **99.99%** | 4.3 minutes |
| **Shelter Availability Reads** | Proportion of `GET /api/overview` requests returning HTTP `200` within `300 ms` (p99) | **99.95%** | 21.6 minutes |
| **Atomic Bed Reservations** | Proportion of valid `POST /api/shelters/:id/reserve` requests completing with `200` or expected `409` within `500 ms` (p99) | **99.95%** | 21.6 minutes |
| **SOS Webhook Ingestion** | Proportion of valid `POST /api/webhooks/sos-sms` requests persisted (`201`) within `500 ms` (p99) | **99.99%** | 4.3 minutes |
| **Zero Overbooking Invariant** | Count of shelters where `occupied_beds > total_beds` | **0 (Strict Invariant)** | 0 |

---

## 2. Severity Levels & Paging Policy

- **SEV-0 (Critical Disaster Impact)**: Total outage of SOS ingestion or shelter booking during an active municipal emergency declaration. *Response SLA: < 5 minutes.*
- **SEV-1 (Degraded Operations)**: API error rate > 1% or p99 latency > 1s, Cloud SQL failover in progress, or MIG at 90% max replicas. *Response SLA: < 15 minutes.*
- **SEV-2 (Non-Urgent Degradation)**: CDN cache hit ratio drop (< 85%), single zone instance churn, or non-critical supply sync warning. *Response SLA: Next business day (or < 1 hour during active emergency).*

---

## 3. Incident Playbooks

### Playbook A: Sudden Disaster Traffic Spike (MIG Approaching `max_replicas`)

**Symptoms**: Load Balancer RPS jumps 50x+; MIG replica count approaches 35/40; p95 API latency rises.

1. **Verify Static Offload**: Confirm in Cloud Monitoring that `/guides/*` and `/maps/*` are hitting `havengrid-guides-cdn` with cache hit ratio > 95% and NOT falling through to `havengrid-api-backend`.
2. **Raise MIG Ceiling Immediately** (via Infrastructure Manager / Terraform variable override):
   ```bash
   gcloud compute instance-groups managed set-autoscaling havengrid-api-mig \
     --region=us-central1 --min-num-replicas=6 --max-num-replicas=80
   ```
   *(Follow up with an Infrastructure Manager CL so Terraform state matches live configuration.)*
3. **Check Cloud SQL Connection Pool Saturation**: Verify active connections remain below `max_connections = 250`. If scaling beyond 12 MIG VMs, reduce per-VM `max_size` in `scripts/shelter_api.py` or enable PgBouncer pooling.

---

### Playbook B: Cloud Armor `HTTP 429` Blocking Legitimate EOC / Responder NAT IPs

**Symptoms**: Municipal dispatch center or field hospital sharing a single egress NAT IP receives `HTTP 429` on `/api/shelters/*/reserve`.

1. Inspect Cloud Logging (`jsonPayload.enforcedSecurityPolicy.name="havengrid-cloud-armor"`) to confirm the blocked IP belongs to a verified municipal EOC or hospital NAT gateway.
2. Add a higher-priority allow rule (`priority = 500`) in `infra/terraform/main.tf` scoped strictly to the verified EOC `/32` CIDR block and apply via Infrastructure Manager.
3. Never disable the global default rate-limiting rule (`priority = 1000`) during an active event.

---

### Playbook C: Cloud SQL Lock Contention (`lock_timeout` Errors on Hot Shelter)

**Symptoms**: Elevated HTTP `500` or `400` responses citing `canceling statement due to lock timeout` on a single high-demand shelter.

1. Check active blocking queries in Cloud SQL Insights or via read-only inspection:
   ```sql
   SELECT pid, state, wait_event_type, wait_event, now() - query_start AS duration, query
     FROM pg_stat_activity
    WHERE datname = 'havengrid' AND state <> 'idle'
    ORDER BY duration DESC;
   ```
2. Verify no long-running ad-hoc `SELECT ... FOR UPDATE` sessions are holding locks interactively.
3. Confirm clients are supplying stable `Idempotency-Key` headers so automated retries do not queue duplicate transactions.

---

### Playbook D: Unaccompanied Minor SOS Escalation Verification

**Operational Check** (aligned with UNICEF / G20 DRR GTRRD guidelines):

1. Whenever `unaccompanied_minor = true` is ingested, verify the ticket appears at `CRITICAL` priority in the SOS Triage queue.
2. Confirm dispatch is routed exclusively to a shelter with verified `child_friendly_space = true`, `gender_safe_wash = true`, and `mhpss_support = true`.
3. Immediately notify the on-duty Child Protection & Family Reunification Desk via the verified helpline directory.

---

## 4. Routine Operational Procedures

### Publishing Updated Offline Survival Guides

1. Update localized guide files and validate byte budgets (`< 25 KB` total gzipped in 2G mode).
2. Run the Python Cloud Storage publisher:
   ```bash
   python3 scripts/gcs_sync_guides.py \
     --source ./dist/guides \
     --bucket "${PROJECT_ID}-havengrid-guides" \
     --prefix guides
   ```
3. Verify `offline-manifest.json` SHA-256 hashes and invalidate stale CDN paths only if an urgent safety correction was issued:
   ```bash
   gcloud compute url-maps invalidate-cdn-cache havengrid-url-map \
     --path "/guides/*"
   ```

---

## 5. Blameless Postmortems (Google SRE Standard)

Every SEV-0 / SEV-1 incident or near-miss overbooking event requires a **blameless postmortem** within 48 hours of incident closure containing:

1. **Incident Summary & Impact** (duration, affected shelters/residents, error budget consumed).
2. **Root Cause & Trigger** (systemic causes, never individual blame).
3. **Timeline** (UTC timestamps from detection to mitigation to full recovery).
4. **What Went Well / What Went Wrong / Where We Got Lucky**.
5. **Tracked Action Items** (owner, priority, and due date for preventative engineering fixes).
