# HavenGrid — Disaster Relief & Emergency Shelter Coordination Hub

HavenGrid is an open, mission-critical coordination platform that connects displaced residents, municipal civil protection responders, volunteers, and child protection specialists with real-time emergency shelter capacity, SOS triage dispatch, WASH/supply inventory, verified helplines, and offline-cacheable multilingual survival guides.

The shelter safeguarding data model and triage workflows follow the **UNICEF Brazil & G20 Disaster Risk Reduction Working Group (GTRRD)** [*Guidelines for Child and Adolescent-Centered Disaster Response and Emergency Shelter*](https://www.unicef.org/brazil/media/31931/file/gtrrd-g20_en_v2.pdf.pdf).

---

## Key Capabilities

- **Live Geospatial Operations & Atomic Bed Allocation**: Interactive sector map with multi-hazard early warning overlays (flood, landslide, heatwave) and ACID-safe bed check-in/release preventing concurrent double-booking.
- **Child & Adolescent-Centered Shelter Safeguards (UNICEF / G20 DRR)**: Tracks and verifies 6 core shelter standards—Child-Friendly Spaces (CFS), Gender-Safe WASH, MHPSS psychosocial support, disability inclusion, family unity zones, and learning continuity kits—plus disaggregated minor occupancy.
- **SOS Triage & Field Webhook Dispatch**: Ingests SMS webhooks, mobile app reports, and field radio alerts; automatically escalates unaccompanied minor reports to `CRITICAL` child protection priority and recommends verified CFS+WASH shelters.
- **WASH, Nutrition & Verified Helplines**: Manages non-negative inventory for drinking water, menstrual dignity kits, infant nutrition, CFS learning kits, and medical cold-chain stock alongside audited municipal and child-protection referral numbers.
- **Low-Bandwidth Offline Survival Guides**: Serves lightweight multilingual guides (English, Portuguese, Spanish, French, Hindi) with 2G text-only mode, local browser cache packs, and standalone offline HTML/SVG downloads.

---

## Documentation Index

This repository follows **Google Engineering Documentation** standards (`g3doc` style—docs live alongside code and are reviewed in the same CLs):

| Document | Purpose | Audience |
| :--- | :--- | :--- |
| [`docs/DESIGN_DOC.md`](docs/DESIGN_DOC.md) | Formal Google Design Doc: problem statement, goals/non-goals, ACID concurrency invariants, security/child-protection privacy model, and trade-offs. | Software Engineers, Architects, Tech Leads |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Google Cloud system topology (Cloud Load Balancing + Cloud Armor, Compute Engine MIG, Cloud SQL PostgreSQL 16 HA, Cloud Storage CDN), failure modes, and capacity sizing. | Cloud Architects, Infrastructure Engineers |
| [`docs/RUNBOOK.md`](docs/RUNBOOK.md) | Google SRE SLIs/SLOs, error budgets, alert playbooks, disaster traffic spike response, and postmortem workflow. | SREs, On-Call Responders, EOC Ops |
| [`docs/GCP_DEPLOYMENT_GUIDE.md`](docs/GCP_DEPLOYMENT_GUIDE.md) | Step-by-step Google Cloud manual prerequisites (project, billing, APIs, Secret Manager, DNS/HTTPS, IAP schema init) and full deployment walkthrough. | Cloud Engineers, DevOps, Operators |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Google Style Guides (TypeScript/Angular, Python, SQL, Terraform), Material Design 3 standards, Small CL practices, and Code Review checklist. | All Contributors |

---

## Repository Structure

```text
.
├── docs/
│   ├── ARCHITECTURE.md            # GCP topology, networking, resilience & capacity
│   ├── DESIGN_DOC.md              # Google-format technical design & trade-offs
│   └── RUNBOOK.md                 # SRE SLOs, incident playbooks & disaster cutover
├── infra/
│   ├── infra-manager/
│   │   └── deployment.yaml        # Google Cloud Infrastructure Manager spec
│   └── terraform/
│       ├── main.tf                # VPC, Cloud Armor, LB, MIG, Cloud SQL, GCS CDN
│       ├── variables.tf           # Parameterized deployment inputs
│       └── outputs.tf             # LB Anycast IP, Cloud SQL private IP, GCS bucket
├── scripts/
│   ├── shelter_api.py             # Python 3.12 FastAPI + psycopg3 MIG API service
│   └── gcs_sync_guides.py         # Python Cloud Storage gzip publisher & manifest builder
├── sql/
│   └── schema.sql                 # Cloud SQL PostgreSQL 16 DDL + SELECT FOR UPDATE proc
├── src/
│   ├── app/
│   │   ├── components/            # Zoneless Angular 21 OnPush standalone views
│   │   ├── data/                  # 5-language offline survival guide catalog
│   │   ├── models/                # Strict TypeScript domain contracts
│   │   └── services/              # Signals-based ReliefHub state & offline cache
│   ├── server-store.ts            # Concurrency-locked local runtime store
│   └── server.ts                  # Express SSR host & REST API with rate limiting
├── CONTRIBUTING.md                # Google coding standards & CL review guidelines
└── README.md
```

---

## Quickstart (Local Development)

### Prerequisites

- **Node.js** 20+ and **npm** 10+
- **Python** 3.12+ (for running or testing the Compute Engine MIG API and GCS scripts)
- **Terraform** 1.6+ and **Google Cloud CLI (`gcloud`)** (for provisioning GCP infrastructure)

### Run the Angular 21 SSR Application

```bash
npm install
npm run dev
```

The application serves on `http://localhost:3000`.

### Verify Build, Lint & Tests

```bash
npm run lint
npm run build
npm test
```

---

## Deploying Production Infrastructure (Google Cloud)

### 1. Provision GCP Resources via Infrastructure Manager

```bash
gcloud infra-manager deployments apply \
  projects/${PROJECT_ID}/locations/us-central1/deployments/havengrid-prod \
  --service-account="projects/${PROJECT_ID}/serviceAccounts/infra-manager-sa@${PROJECT_ID}.iam.gserviceaccount.com" \
  --local-source="infra/terraform" \
  --input-values="project_id=${PROJECT_ID},region=us-central1,environment=prod,min_replicas=2,max_replicas=40"
```

### 2. Apply Cloud SQL PostgreSQL ACID Schema

```bash
psql "host=${CLOUD_SQL_PRIVATE_IP} dbname=havengrid user=havengrid_api sslmode=require" \
  -f sql/schema.sql
```

### 3. Publish Gzipped Offline Survival Guides to Cloud Storage CDN

```bash
python3 scripts/gcs_sync_guides.py \
  --source ./dist/guides \
  --bucket "${PROJECT_ID}-havengrid-guides" \
  --prefix guides
```

---

## License & Attribution

Built following Google Material Design 3, Google Engineering Style Guides, and the UNICEF Brazil / SEDEC / G20 DRR Working Group Child-Centered Disaster Response guidelines.
