output "load_balancer_ip" {
  description = "Global Anycast IP address for HavenGrid Cloud Load Balancer"
  value       = google_compute_global_address.lb_ip.address
}

output "cloud_sql_connection_name" {
  description = "Cloud SQL PostgreSQL instance connection name"
  value       = google_sql_database_instance.shelter_db.connection_name
}

output "cloud_sql_private_ip" {
  description = "Private VPC IP address of the Cloud SQL Regional HA primary"
  value       = google_sql_database_instance.shelter_db.private_ip_address
}

output "guides_bucket_name" {
  description = "Cloud Storage bucket serving offline evacuation maps and survival guides"
  value       = google_storage_bucket.survival_guides.name
}

output "mig_self_link" {
  description = "Regional Managed Instance Group self link"
  value       = google_compute_region_instance_group_manager.api_mig.self_link
}
