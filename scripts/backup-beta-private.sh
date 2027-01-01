#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${HOA_BETA_DATABASE_URL:?Set beta database URL in a private environment file}"
: "${HOA_BETA_STORAGE_PROFILE:?Set beta S3 profile}"
: "${HOA_BETA_BACKUP_DIRECTORY:?Set a private absolute backup directory outside the repository}"
: "${HOA_BETA_AGE_RECIPIENT:?Set an age public encryption recipient}"
project='pwbrreezfrjiprdolxfv'
python3 - "$project" <<'PY'
import os, sys
from urllib.parse import urlparse
p=urlparse(os.environ["HOA_BETA_DATABASE_URL"]); ref=sys.argv[1]
direct=p.hostname=="db."+ref+".supabase.co"
pooler=(p.hostname or "").endswith(".pooler.supabase.com") and p.username=="postgres."+ref
if p.scheme not in ("postgres","postgresql") or not (direct or pooler):
    raise SystemExit("Refusing non-beta database URL")
PY
for tool in supabase aws age python3 tar flock; do command -v "$tool" >/dev/null || { echo "Missing required tool: $tool" >&2; exit 2; }; done
root="$HOA_BETA_BACKUP_DIRECTORY"
[[ "$root" = /* && ! -L "$root" ]] || { echo "Use an absolute private directory, not a symlink" >&2; exit 2; }
repo_root="$(cd "$(dirname "$0")/.." && pwd -P)"
root="$(realpath -m -- "$root")"
case "$root/" in "$repo_root/"*) echo "Backup directory must be outside the repository" >&2; exit 2;; esac
mkdir -p -m 700 -- "$root"
[[ "$(stat -c '%a' "$root")" = 700 && "$(stat -c '%u' "$root")" = "$(id -u)" ]] || { echo "Backup directory must be owned by you and mode 700" >&2; exit 2; }
exec 9>"$root/.backup.lock"; flock -n 9 || exit 0
work="$(mktemp -d "$root/.work.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
dest="$work/backup"; mkdir -m 700 "$dest" "$dest/uploads"
supabase db dump --db-url "$HOA_BETA_DATABASE_URL" --role-only --file "$dest/roles.sql"
supabase db dump --db-url "$HOA_BETA_DATABASE_URL" --file "$dest/schema.sql"
supabase db dump --db-url "$HOA_BETA_DATABASE_URL" --data-only --use-copy -x storage.buckets_vectors -x storage.vector_indexes --file "$dest/data.sql"
for bucket in client-files avatars finance-receipts; do
  aws --profile "$HOA_BETA_STORAGE_PROFILE" --endpoint-url "https://$project.storage.supabase.co/storage/v1/s3" --region ap-southeast-1 s3 sync "s3://$bucket/" "$dest/uploads/$bucket/" --only-show-errors
done
python3 - "$dest" <<'PY'
import hashlib,json,sys
from pathlib import Path
root=Path(sys.argv[1]); files=[root/x for x in ("roles.sql","schema.sql","data.sql")]
files += [p for p in (root/"uploads").rglob("*") if p.is_file()]
manifest={}
for p in files:
    with p.open("rb") as f: manifest[p.relative_to(root).as_posix()]=hashlib.file_digest(f,"sha256").hexdigest()
(root/"sha256.json").write_text(json.dumps(manifest,indent=2)+"\n")
PY
python3 "$(dirname "$0")/verify-portal-backup.py" "$dest"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
tar -C "$work" -cf - backup | age -r "$HOA_BETA_AGE_RECIPIENT" -o "$work/archive.tar.age"
test -s "$work/archive.tar.age"
mv -n -- "$work/archive.tar.age" "$root/hoa-beta-$stamp.tar.age"
echo "Encrypted beta backup prepared: hoa-beta-$stamp.tar.age"
