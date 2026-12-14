"""
HavenGrid Cloud Storage Static Survival Guide Publisher (Python 3.12)
Compresses offline evacuation maps and multilingual first-aid guides with gzip,
generates an offline cache manifest, and uploads them to Cloud Storage + Cloud CDN
for reliable delivery over degraded low-bandwidth mobile networks.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import mimetypes
from pathlib import Path
from google.cloud import storage


CACHE_CONTROL_IMMUTABLE = "public, max-age=86400, stale-while-revalidate=604800"


def publish_guides(source_dir: Path, bucket_name: str, prefix: str = "guides") -> dict:
    client = storage.Client()
    bucket = client.bucket(bucket_name)
    manifest: dict[str, dict] = {"files": {}, "prefix": prefix}

    for file_path in sorted(source_dir.rglob("*")):
        if not file_path.is_file():
            continue

        rel_path = file_path.relative_to(source_dir).as_posix()
        raw_bytes = file_path.read_bytes()
        sha256 = hashlib.sha256(raw_bytes).hexdigest()
        content_type, _ = mimetypes.guess_type(file_path.name)
        content_type = content_type or "application/octet-stream"

        compress = content_type.startswith(("text/", "application/json", "image/svg+xml"))
        payload = gzip.compress(raw_bytes, compresslevel=9) if compress else raw_bytes

        blob = bucket.blob(f"{prefix}/{rel_path}")
        blob.cache_control = CACHE_CONTROL_IMMUTABLE
        if compress:
            blob.content_encoding = "gzip"
        blob.upload_from_string(payload, content_type=content_type)

        manifest["files"][rel_path] = {
            "sha256": sha256,
            "raw_bytes": len(raw_bytes),
            "wire_bytes": len(payload),
            "content_type": content_type,
        }

    manifest_blob = bucket.blob(f"{prefix}/offline-manifest.json")
    manifest_blob.cache_control = "public, max-age=300"
    manifest_blob.upload_from_string(
        json.dumps(manifest, indent=2),
        content_type="application/json",
    )
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync offline survival guides to Cloud Storage")
    parser.add_argument("--source", type=Path, required=True, help="Local directory of guides/maps")
    parser.add_argument("--bucket", type=str, required=True, help="Target GCS bucket name")
    parser.add_argument("--prefix", type=str, default="guides", help="Destination object prefix")
    args = parser.parse_args()

    result = publish_guides(args.source, args.bucket, args.prefix)
    print(f"Published {len(result['files'])} offline assets to gs://{args.bucket}/{args.prefix}/")


if __name__ == "__main__":
    main()
