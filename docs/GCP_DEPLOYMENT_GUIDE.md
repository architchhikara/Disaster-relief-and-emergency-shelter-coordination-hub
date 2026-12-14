# Google Cloud End-to-End Setup & Deployment Guide

This guide walks through the **complete step-by-step process** to build, bootstrap, and deploy HavenGrid on Google Cloud—specifically highlighting the **one-time Google Cloud Console / CLI prerequisites that live outside Terraform**, followed by Infrastructure Manager provisioning, database initialization, application deployment, SSL/DNS setup, monitoring, and verification.

---

## High-Level Process Overview

```text
Phase 1: GCP Bootstrap (Manual / Outside Terraform)
   └─ Create Project → Link Billing → Enable APIs → Create Infra Manager SA → Store DB Secret
Phase 2: Provision Core Infrastructure (Automated via Infrastructure Manager + Terraform)
   └─ VPC + NAT + Cloud Armor + Global LB + Compute Engine MIG + Cloud SQL HA + GCS CDN
Phase 3: Initialize Database & Upload Application Artifacts
   └─ Apply sql/schema.sql → Upload Python MIG API → Build Angular App → Publish Offline Guides
Phase 4: Production Hardening (Outside Basic IaC)
   └─ Custom Domain DNS + Managed HTTPS Cert → SMS Gateway Webhook → Cloud Monitoring Alerts
Phase 5: Smoke Test & Concurrency Verification
   └─ Verify /healthz, CDN offload, Cloud Armor 429s, and ACID bed reservation lock
```

---

## Prerequisites (Local Workstation or Cloud Shell)

You can run every command below either in **Google Cloud Shell** (recommended—tools are pre-installed) or locally with:

- [Google Cloud CLI (`gcloud`)](https://cloud.google.com/sdk/docs/install) authenticated (`gcloud auth login`)
- Python 3.12+ and Node.js 20+
- PostgreSQL client (`psql`) for schema initialization

Set your reusable shell environment variables first:

```bash
export PROJECT_ID="havengrid-relief-prod"       # Must be globally unique
export BILLING_ACCOUNT_ID="XXXXXX-XXXXXX-XXXXXX" # From: gcloud billing accounts list
export REGION="us-central1"
export GCS_LOCATION="US"
export DEPLOYMENT_NAME="havengrid-prod"
export DOMAIN_NAME="relief.example.org"        # Optional custom domain for HTTPS
```

---

## Phase 1: Manual GCP Bootstrap (Not Managed by Terraform)

Terraform cannot create its own execution identity or enable foundational billing/APIs on a blank project. Perform these steps once per environment.

### Step 1.1 — Create the Project & Link Billing

1. Create the project and set it active:
   ```bash
   gcloud projects create "${PROJECT_ID}" --name="HavenGrid Relief Hub"
   gcloud config set project "${PROJECT_ID}"
   ```
2. Find your Billing Account ID and link it:
   ```bash
   gcloud billing accounts list
   gcloud billing projects link "${PROJECT_ID}" \
     --billing-account="${BILLING_ACCOUNT_ID}"
   ```

### Step 1.2 — Enable Required Google Cloud APIs

```bash
gcloud services enable \
  compute.googleapis.com \
  sqladmin.googleapis.com \
  servicenetworking.googleapis.com \
  storage.googleapis.com \
  secretmanager.googleapis.com \
  config.googleapis.com \
  cloudbuild.googleapis.com \
  monitoring.googleapis.com \
  logging.googleapis.com \
  iap.googleapis.com
```

### Step 1.3 — Create the Infrastructure Manager Service Account

Google Cloud Infrastructure Manager runs Terraform on your behalf using a dedicated Service Account (never your personal user credentials):

```bash
export IM_SA="infra-manager-sa@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud iam service-accounts create infra-manager-sa \
  --display-name="HavenGrid Infrastructure Manager Deployer"

# Grant required provisioning roles (tighten further in regulated orgs)
for ROLE in \
  roles/config.agent \
  roles/compute.admin \
  roles/cloudsql.admin \
  roles/servicenetworking.networksAdmin \
  roles/storage.admin \
  roles/iam.serviceAccountAdmin \
  roles/iam.serviceAccountUser \
  roles/resourcemanager.projectIamAdmin
do
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${IM_SA}" \
    --role="${ROLE}"
done
```

### Step 1.4 — Create Production Secrets in Secret Manager

Never commit database passwords or SMS webhook secrets into Git or Terraform `.tfvars` files:

```bash
# 1. Generate and store the Cloud SQL API user password
export DB_PASSWORD="$(openssl rand -base64 24)"
printf "%s" "${DB_PASSWORD}" | gcloud secrets create havengrid-db-password \
  --data-file=- --replication-policy="automatic"

# 2. Generate and store the HMAC secret shared with your SMS/field webhook gateway
openssl rand -hex 32 | gcloud secrets create havengrid-sms-webhook-secret \
  --data-file=- --replication-policy="automatic"
```

---

## Phase 2: Provision Infrastructure with Infrastructure Manager & Terraform

### Step 2.1 — Preview the Terraform Plan (Dry Run)

```bash
gcloud infra-manager previews create "${DEPLOYMENT_NAME}-preview" \
  --location="${REGION}" \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/${IM_SA}" \
  --local-source="infra/terraform" \
  --input-values="project_id=${PROJECT_ID},region=${REGION},gcs_location=${GCS_LOCATION},environment=prod,min_replicas=2,max_replicas=40,db_password=${DB_PASSWORD}"
```

Inspect the preview output in the **Google Cloud Console → Infrastructure Manager → Previews** or via:

```bash
gcloud infra-manager previews describe "${DEPLOYMENT_NAME}-preview" \
  --location="${REGION}"
```

### Step 2.2 — Apply the Deployment

```bash
gcloud infra-manager deployments apply \
  "projects/${PROJECT_ID}/locations/${REGION}/deployments/${DEPLOYMENT_NAME}" \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/${IM_SA}" \
  --local-source="infra/terraform" \
  --input-values="project_id=${PROJECT_ID},region=${REGION},gcs_location=${GCS_LOCATION},environment=prod,min_replicas=2,max_replicas=40,db_password=${DB_PASSWORD}"
```

### Step 2.3 — Capture Deployed Outputs

```bash
gcloud infra-manager revisions describe \
  "projects/${PROJECT_ID}/locations/${REGION}/deployments/${DEPLOYMENT_NAME}/revisions/r-0" \
  --format="yaml(terraformBlueprint.outputs)"
```

Record these four outputs for Phase 3:
- `load_balancer_ip` (Global Anycast IP)
- `cloud_sql_private_ip` (Private VPC IP of PostgreSQL 16 HA)
- `cloud_sql_connection_name`
- `guides_bucket_name` (e.g., `${PROJECT_ID}-havengrid-guides`)

### Step 2.4 — Grant MIG Service Account Access to Secret Manager

So Compute Engine VMs can fetch `DB_PASSWORD` and `SMS_WEBHOOK_SECRET` at boot without storing secrets in VM metadata:

```bash
export API_SA="havengrid-api-sa@${PROJECT_ID}.iam.gserviceaccount.com"

for SECRET in havengrid-db-password havengrid-sms-webhook-secret; do
  gcloud secrets add-iam-policy-binding "${SECRET}" \
    --member="serviceAccount:${API_SA}" \
    --role="roles/secretmanager.secretAccessor"
done
```

---

## Phase 3: Initialize Database & Deploy Code Artifacts

### Step 3.1 — Apply the PostgreSQL ACID Schema (`sql/schema.sql`)

Because Cloud SQL uses a **private IP only** (no public internet exposure), connect via an IAP-tunneled bastion VM or one of the MIG VMs using Identity-Aware Proxy (IAP):

```bash
# Pick one running MIG instance name
export MIG_VM=$(gcloud compute instances list \
  --filter="name~'^havengrid-api-'" --limit=1 --format="value(name)")
export MIG_ZONE=$(gcloud compute instances list \
  --filter="name=${MIG_VM}" --format="value(zone)")

# Copy schema.sql over IAP tunnel and execute against Cloud SQL private IP
gcloud compute scp sql/schema.sql "${MIG_VM}:/tmp/schema.sql" \
  --zone="${MIG_ZONE}" --tunnel-through-iap

gcloud compute ssh "${MIG_VM}" --zone="${MIG_ZONE}" --tunnel-through-iap --command="
  sudo apt-get update && sudo apt-get install -y postgresql-client
  export PGPASSWORD=\$(gcloud secrets versions access latest --secret=havengrid-db-password)
  psql \"host=${CLOUD_SQL_PRIVATE_IP} dbname=havengrid user=havengrid_api sslmode=require\" \
    -f /tmp/schema.sql
"
```

Verify the schema and `reserve_shelter_beds()` stored procedure exist:

```sql
\dt
\df reserve_shelter_beds
```

### Step 3.2 — Upload Python FastAPI Service & Roll the MIG

1. Upload `scripts/shelter_api.py` (and a `requirements.txt` containing `fastapi`, `uvicorn[standard]`, `psycopg[binary]`, `psycopg-pool`, `pydantic`) to the releases prefix in Cloud Storage:
   ```bash
   gsutil cp scripts/shelter_api.py "gs://${PROJECT_ID}-havengrid-guides/releases/shelter_api.py"
   ```
2. Configure systemd on the instance template (or bake a Packer/Artifact Registry container image in CI) so Uvicorn runs automatically on port `8080` using secrets fetched from Secret Manager (`uvicorn shelter_api:app --host 0.0.0.0 --port 8080 --workers 4`).
3. Trigger a zero-downtime rolling replace across the Regional MIG:
   ```bash
   gcloud compute instance-groups managed rolling-action replace havengrid-api-mig \
     --region="${REGION}"
   ```

### Step 3.3 — Build & Publish the Angular Frontend + Offline Survival Guides

1. Build the production Angular browser bundle:
   ```bash
   npm ci
   npm run build
   ```
2. Upload static Angular web assets to the Cloud Storage CDN bucket:
   ```bash
   gsutil -m rsync -r -d dist/app/browser "gs://${PROJECT_ID}-havengrid-guides/"
   ```
3. Compress and publish offline evacuation maps & multilingual guides with SHA-256 manifest:
   ```bash
   pip install google-cloud-storage
   python3 scripts/gcs_sync_guides.py \
     --source ./dist/guides \
     --bucket "${PROJECT_ID}-havengrid-guides" \
     --prefix guides
   ```

---

## Phase 4: Production Hardening (DNS, HTTPS, Webhooks & Observability)

These steps tie HavenGrid into external DNS, TLS certificates, SMS gateways, and SRE alerting.

### Step 4.1 — Configure DNS & Google-Managed HTTPS Certificate

1. At your DNS registrar (or Cloud DNS), create an `A` record pointing `${DOMAIN_NAME}` to `load_balancer_ip`.
2. Provision a Google-managed TLS certificate and attach an HTTPS proxy on port `443`:
   ```bash
   gcloud compute ssl-certificates create havengrid-ssl-cert \
     --domains="${DOMAIN_NAME}" --global

   gcloud compute target-https-proxies create havengrid-https-proxy \
     --url-map="havengrid-url-map" \
     --ssl-certificates="havengrid-ssl-cert"

   gcloud compute forwarding-rules create havengrid-https-rule \
     --load-balancing-scheme=EXTERNAL_MANAGED \
     --address="havengrid-lb-ip" \
     --global \
     --target-https-proxy="havengrid-https-proxy" \
     --ports=443
   ```
3. Wait until `gcloud compute ssl-certificates describe havengrid-ssl-cert --global` reports `status: ACTIVE`, then redirect HTTP `80` → HTTPS `443`.

### Step 4.2 — Connect Your SMS / Field Radio Webhook Gateway

Configure your municipal SMS provider (e.g., Twilio, Vonage, or local civil defense gateway) to forward incoming disaster SMS messages to:

- **Endpoint**: `https://${DOMAIN_NAME}/api/webhooks/sos-sms`
- **Method**: `POST` (`Content-Type: application/json`)
- **Signature Header**: `X-HavenGrid-Signature` computed as `HMAC-SHA256(raw_body, havengrid-sms-webhook-secret)`

### Step 4.3 — Set Up Cloud Monitoring SLOs & Paging Alerts

In **Google Cloud Console → Monitoring → Alerting**, create notification channels (PagerDuty, SMS, Email) and alert policies matching [`docs/RUNBOOK.md`](RUNBOOK.md):

1. **API 5xx Rate > 1%** over 2 minutes (`loadbalancing.googleapis.com/https/request_count`).
2. **MIG Utilization > 80%** or replica count >= 90% of `max_replicas`.
3. **Cloud SQL CPU > 80%** or active connections > 200 (`cloudsql.googleapis.com/database/postgresql/num_backends`).
4. **Cloud Armor 429 Spike** to catch accidental throttling of a municipal EOC NAT IP.

---

## Phase 5: End-to-End Verification Checklist

Run these checks before declaring production readiness:

1. **MIG Health Check**:
   ```bash
   curl -i "https://${DOMAIN_NAME}/api/healthz"
   # Expect: HTTP/2 200 {"status":"ok"}
   ```
2. **Static Offload to Cloud Storage CDN** (confirm `Age` / `Via: 1.1 google` cache headers and zero backend VM hit):
   ```bash
   curl -I "https://${DOMAIN_NAME}/guides/offline-manifest.json"
   ```
3. **ACID Concurrency Lock Test**: Send two simultaneous `POST /api/shelters/{id}/reserve` calls for the last available bed using different `Idempotency-Key` headers; confirm one returns `HTTP 200` and the second returns `HTTP 409 Conflict`.
4. **Child Protection Escalation Test**: Post an SOS webhook with `"unaccompanied_minor": true` and `"severity": "STANDARD"`; confirm the API stores `severity = "CRITICAL"` and returns `"child_protection_escalated": true`.
5. **Cloud SQL HA Failover Drill** (staging only): Trigger a manual failover in Cloud SQL Console and verify the MIG reconnects automatically within ~60 seconds without losing committed reservations.

---

## Optional: Clean Teardown (Staging / Sandbox Environments)

To avoid ongoing billing in a test project:

1. Set `deletion_protection = false` in Infrastructure Manager inputs (required before destroying Cloud SQL).
2. Delete the Infrastructure Manager deployment:
   ```bash
   gcloud infra-manager deployments delete \
     "projects/${PROJECT_ID}/locations/${REGION}/deployments/${DEPLOYMENT_NAME}"
   ```
3. Delete manually created secrets and the staging project if no longer needed.
