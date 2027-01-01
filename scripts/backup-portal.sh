#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ $# != 1 || -z ${HOA_DATABASE_URL:-} || -z ${HOA_STORAGE_PROFILE:-} ]]; then
  echo 'Usage: set HOA_DATABASE_URL and HOA_STORAGE_PROFILE, then run backup-portal.sh NEW_DIRECTORY' >&2
  exit 2
fi

destination=$1
if [[ -e $destination ]]; then
  echo 'Choose a new backup directory.' >&2
  exit 2
fi

mkdir -m 700 -- "$destination"
destination=$(cd -- "$destination" && pwd)
trap 'echo "Backup incomplete. Keep it private and do not use it for recovery." >&2' ERR

endpoint='https://qitbfjlsebdkejsnzcap.storage.supabase.co/storage/v1/s3'
supabase db dump --db-url "$HOA_DATABASE_URL" --role-only --file "$destination/roles.sql"
supabase db dump --db-url "$HOA_DATABASE_URL" --file "$destination/schema.sql"
supabase db dump --db-url "$HOA_DATABASE_URL" --data-only --use-copy \
  -x storage.buckets_vectors -x storage.vector_indexes --file "$destination/data.sql"
mkdir -- "$destination/uploads"
for bucket in client-files avatars finance-receipts; do
  aws --profile "$HOA_STORAGE_PROFILE" --endpoint-url "$endpoint" --region ap-southeast-1 \
    s3 sync "s3://$bucket/" "$destination/uploads/$bucket/" --only-show-errors
done

python3 - "$destination" <<'PY'
import hashlib
import json
from pathlib import Path
import sys

root = Path(sys.argv[1])
files = [root / name for name in ("roles.sql", "schema.sql", "data.sql")]
files.extend(path for path in (root / "uploads").rglob("*") if path.is_file())
manifest = {}
for path in sorted(files):
    with path.open("rb") as handle:
        manifest[path.relative_to(root).as_posix()] = hashlib.file_digest(handle, "sha256").hexdigest()
(root / "sha256.json").write_text(json.dumps(manifest, indent=2) + "\n")
print(f"Backup export completed with {len(manifest) - 3} storage files.")
PY
