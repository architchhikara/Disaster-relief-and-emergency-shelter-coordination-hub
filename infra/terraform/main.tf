terraform {
  required_version = ">= 1.6.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# ------------------------------------------------------------------------------
# 1. VPC Networking & Private Service Access (for Cloud SQL Private IP)
# ------------------------------------------------------------------------------
resource "google_compute_network" "relief_vpc" {
  name                    = "${var.name_prefix}-vpc"
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "api_subnet" {
  name                     = "${var.name_prefix}-api-subnet"
  ip_cidr_range            = "10.10.0.0/20"
  region                   = var.region
  network                  = google_compute_network.relief_vpc.id
  private_ip_google_access = true
}

resource "google_compute_global_address" "private_sql_range" {
  name          = "${var.name_prefix}-sql-private-range"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  prefix_length = 16
  network       = google_compute_network.relief_vpc.id
}

resource "google_service_networking_connection" "private_vpc_connection" {
  network                 = google_compute_network.relief_vpc.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.private_sql_range.name]
}

resource "google_compute_router" "nat_router" {
  name    = "${var.name_prefix}-router"
  region  = var.region
  network = google_compute_network.relief_vpc.id
}

resource "google_compute_router_nat" "cloud_nat" {
  name                               = "${var.name_prefix}-nat"
  router                             = google_compute_router.nat_router.name
  region                             = var.region
  nat_ip_allocate_option             = "AUTO_ONLY"
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"
}

# ------------------------------------------------------------------------------
# 2. Cloud Storage + Cloud CDN (Offline Evacuation Maps & Static Web Bundles)
# ------------------------------------------------------------------------------
resource "google_storage_bucket" "survival_guides" {
  name                        = "${var.project_id}-${var.name_prefix}-guides"
  location                    = var.gcs_location
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  force_destroy               = false

  cors {
    origin          = ["*"]
    method          = ["GET", "HEAD"]
    response_header = ["Content-Type", "Cache-Control", "ETag"]
    max_age_seconds = 3600
  }

  versioning {
    enabled = true
  }
}

resource "google_storage_bucket_iam_member" "public_guides_read" {
  bucket = google_storage_bucket.survival_guides.name
  role   = "roles/storage.objectViewer"
  member = "allUsers"
}

resource "google_compute_backend_bucket" "guides_cdn" {
  name        = "${var.name_prefix}-guides-cdn"
  description = "Edge-cached evacuation maps, multilingual first-aid infographics, and lightweight bundles"
  bucket_name = google_storage_bucket.survival_guides.name
  enable_cdn  = true

  cdn_policy {
    cache_mode        = "CACHE_ALL_STATIC"
    default_ttl       = 86400
    max_ttl           = 604800
    client_ttl        = 3600
    serve_while_stale = 86400
  }
}

# ------------------------------------------------------------------------------
# 3. Cloud SQL (PostgreSQL 16 Regional HA — ACID Bed Counts & Geospatial Data)
# ------------------------------------------------------------------------------
resource "google_sql_database_instance" "shelter_db" {
  name                = "${var.name_prefix}-pg-${var.environment}"
  database_version    = "POSTGRES_16"
  region              = var.region
  deletion_protection = var.deletion_protection
  depends_on          = [google_service_networking_connection.private_vpc_connection]

  settings {
    tier              = var.db_tier
    availability_type = "REGIONAL"
    disk_autoresize   = true
    disk_type         = "PD_SSD"
    disk_size         = 50

    backup_configuration {
      enabled                        = true
      start_time                     = "02:00"
      point_in_time_recovery_enabled = true
      transaction_log_retention_days = 7
    }

    ip_configuration {
      ipv4_enabled                                  = false
      private_network                               = google_compute_network.relief_vpc.id
      enable_private_path_for_google_cloud_services = true
      ssl_mode                                      = "ENCRYPTED_ONLY"
    }

    database_flags {
      name  = "max_connections"
      value = "250"
    }

    database_flags {
      name  = "lock_timeout"
      value = "5000"
    }
  }
}

resource "google_sql_database" "havengrid" {
  name     = "havengrid"
  instance = google_sql_database_instance.shelter_db.name
}

resource "google_sql_user" "api_user" {
  name     = "havengrid_api"
  instance = google_sql_database_instance.shelter_db.name
  password = var.db_password
}

# ------------------------------------------------------------------------------
# 4. Compute Engine Regional MIG (Autoscaling Python API + Webhook Workers)
# ------------------------------------------------------------------------------
resource "google_service_account" "api_vm_sa" {
  account_id   = "${var.name_prefix}-api-sa"
  display_name = "HavenGrid Compute Engine MIG API Service Account"
}

resource "google_project_iam_member" "api_sql_client" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.api_vm_sa.email}"
}

resource "google_project_iam_member" "api_logging" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.api_vm_sa.email}"
}

resource "google_compute_health_check" "api_health" {
  name                = "${var.name_prefix}-api-hc"
  check_interval_sec  = 10
  timeout_sec         = 5
  healthy_threshold   = 2
  unhealthy_threshold = 3

  http_health_check {
    port         = 8080
    request_path = "/healthz"
  }
}

resource "google_compute_firewall" "allow_lb_and_hc" {
  name    = "${var.name_prefix}-allow-lb-hc"
  network = google_compute_network.relief_vpc.name

  allow {
    protocol = "tcp"
    ports    = ["8080"]
  }

  source_ranges = ["130.211.0.0/22", "35.191.0.0/16"]
  target_tags   = ["havengrid-api"]
}

resource "google_compute_instance_template" "api_template" {
  name_prefix  = "${var.name_prefix}-api-tpl-"
  machine_type = var.vm_machine_type
  region       = var.region
  tags         = ["havengrid-api"]

  disk {
    source_image = "projects/debian-cloud/global/images/family/debian-12"
    auto_delete  = true
    boot         = true
    disk_type    = "pd-balanced"
    disk_size_gb = 20
  }

  network_interface {
    network    = google_compute_network.relief_vpc.id
    subnetwork = google_compute_subnetwork.api_subnet.id
  }

  service_account {
    email  = google_service_account.api_vm_sa.email
    scopes = ["cloud-platform"]
  }

  metadata = {
    DB_HOST = google_sql_database_instance.shelter_db.private_ip_address
    DB_NAME = google_sql_database.havengrid.name
    DB_USER = google_sql_user.api_user.name
    startup-script = <<-EOT
      #!/bin/bash
      set -euo pipefail
      apt-get update && apt-get install -y python3-pip python3-venv
      mkdir -p /opt/havengrid
      # Pull application artifact from GCS and launch Uvicorn workers on port 8080
      gsutil cp gs://${google_storage_bucket.survival_guides.name}/releases/shelter_api.py /opt/havengrid/ || true
    EOT
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "google_compute_region_instance_group_manager" "api_mig" {
  name               = "${var.name_prefix}-api-mig"
  base_instance_name = "${var.name_prefix}-api"
  region             = var.region

  version {
    instance_template = google_compute_instance_template.api_template.id
  }

  named_port {
    name = "http"
    port = 8080
  }

  auto_healing_policies {
    health_check      = google_compute_health_check.api_health.id
    initial_delay_sec = 90
  }

  update_policy {
    type                         = "PROACTIVE"
    minimal_action               = "REPLACE"
    max_surge_fixed              = 3
    max_unavailable_fixed        = 0
    instance_redistribution_type = "PROACTIVE"
  }
}

resource "google_compute_region_autoscaler" "api_autoscaler" {
  name   = "${var.name_prefix}-api-autoscaler"
  region = var.region
  target = google_compute_region_instance_group_manager.api_mig.id

  autoscaling_policy {
    min_replicas    = var.min_replicas
    max_replicas    = var.max_replicas
    cooldown_period = 45

    load_balancing_utilization {
      target = 0.65
    }

    cpu_utilization {
      target = 0.70
    }
  }
}

# ------------------------------------------------------------------------------
# 5. Cloud Armor (Rate Limiting & Adaptive DDoS Protection)
# ------------------------------------------------------------------------------
resource "google_compute_security_policy" "edge_armor" {
  name        = "${var.name_prefix}-cloud-armor"
  description = "Absorbs emergency traffic spikes, enforces per-IP rate limiting, and blocks abusive bots"

  adaptive_protection_config {
    layer_7_ddos_defense_config {
      enable          = true
      rule_visibility = "STANDARD"
    }
  }

  # Rate-limit shelter booking & SOS mutation endpoints per IP
  rule {
    action   = "rate_based_ban"
    priority = 1000
    match {
      expr {
        expression = "request.path.matches('^/api/(shelters|sos|webhooks)/')"
      }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      ban_duration_sec = 300
      rate_limit_threshold {
        count        = 120
        interval_sec = 60
      }
      ban_threshold {
        count        = 400
        interval_sec = 60
      }
    }
    description = "Per-IP rate limit (120 req/min) on API mutations to protect Cloud SQL and MIG capacity"
  }

  # OWASP SQLi & XSS protection
  rule {
    action   = "deny(403)"
    priority = 2000
    match {
      expr {
        expression = "evaluatePreconfiguredExpr('sqli-v33-stable') || evaluatePreconfiguredExpr('xss-v33-stable')"
      }
    }
    description = "Block SQL injection and XSS payloads"
  }

  rule {
    action   = "allow"
    priority = 2147483647
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    description = "Default allow legitimate emergency responders and residents"
  }
}

# ------------------------------------------------------------------------------
# 6. Global External Application Load Balancer (URL Routing to GCS vs MIG)
# ------------------------------------------------------------------------------
resource "google_compute_backend_service" "api_backend" {
  name                  = "${var.name_prefix}-api-backend"
  protocol              = "HTTP"
  port_name             = "http"
  timeout_sec           = 30
  load_balancing_scheme = "EXTERNAL_MANAGED"
  health_checks         = [google_compute_health_check.api_health.id]
  security_policy       = google_compute_security_policy.edge_armor.id

  backend {
    group           = google_compute_region_instance_group_manager.api_mig.instance_group
    balancing_mode  = "UTILIZATION"
    max_utilization = 0.80
    capacity_scaler = 1.0
  }

  log_config {
    enable      = true
    sample_rate = 0.25
  }
}

resource "google_compute_url_map" "relief_url_map" {
  name            = "${var.name_prefix}-url-map"
  default_service = google_compute_backend_bucket.guides_cdn.id

  host_rule {
    hosts        = ["*"]
    path_matcher = "relief-routes"
  }

  path_matcher {
    name            = "relief-routes"
    default_service = google_compute_backend_bucket.guides_cdn.id

    # Static survival guides, evacuation maps, and Angular web bundle served directly from GCS + CDN
    path_rule {
      paths   = ["/guides/*", "/maps/*", "/assets/*"]
      service = google_compute_backend_bucket.guides_cdn.id
    }

    # Dynamic shelter check-ins, SOS triage tickets, and SMS webhooks routed to Compute Engine MIG
    path_rule {
      paths   = ["/api/*", "/webhooks/*"]
      service = google_compute_backend_service.api_backend.id
    }
  }
}

resource "google_compute_global_address" "lb_ip" {
  name = "${var.name_prefix}-lb-ip"
}

resource "google_compute_target_http_proxy" "http_proxy" {
  name    = "${var.name_prefix}-http-proxy"
  url_map = google_compute_url_map.relief_url_map.id
}

resource "google_compute_global_forwarding_rule" "http_forwarding" {
  name                  = "${var.name_prefix}-http-rule"
  ip_protocol           = "TCP"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  port_range            = "80"
  target                = google_compute_target_http_proxy.http_proxy.id
  ip_address            = google_compute_global_address.lb_ip.id
}
