variable "project_id" {
  description = "Google Cloud Project ID"
  type        = string
}

variable "region" {
  description = "Primary GCP region for Compute Engine MIG and Cloud SQL Regional HA"
  type        = string
  default     = "us-central1"
}

variable "gcs_location" {
  description = "Multi-region location for Cloud Storage offline survival guides"
  type        = string
  default     = "US"
}

variable "name_prefix" {
  description = "Resource naming prefix"
  type        = string
  default     = "havengrid"
}

variable "environment" {
  description = "Deployment environment (prod, staging)"
  type        = string
  default     = "prod"
}

variable "vm_machine_type" {
  description = "Compute Engine machine type for API MIG instances"
  type        = string
  default     = "e2-standard-2"
}

variable "min_replicas" {
  description = "Minimum warm backend VM replicas"
  type        = number
  default     = 2
}

variable "max_replicas" {
  description = "Maximum burst replicas during disaster traffic spikes"
  type        = number
  default     = 40
}

variable "db_tier" {
  description = "Cloud SQL PostgreSQL machine tier"
  type        = string
  default     = "db-custom-4-15360"
}

variable "db_password" {
  description = "PostgreSQL API user password (inject via Secret Manager / Infra Manager)"
  type        = string
  sensitive   = true
}

variable "deletion_protection" {
  description = "Protect Cloud SQL instance from accidental deletion"
  type        = bool
  default     = true
}
