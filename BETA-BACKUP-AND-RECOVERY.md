# Beta backup and recovery

No production access or deployment is included. The backup command is intentionally restricted to the HOA beta project. Do not store database URLs, S3 credentials, backup archives, or age private keys in GitHub or Vercel public files.

## Set up (requires an owner-approved private machine and destination)
- Install the official Supabase CLI, AWS CLI, age and flock on a private machine with an encrypted disk.
- Create a beta-only database connection and beta-only S3 profile; keep them in a mode-600 private environment file outside this repository. Never use production credentials.
- Set HOA_BETA_DATABASE_URL, HOA_BETA_STORAGE_PROFILE, HOA_BETA_BACKUP_DIRECTORY (private mode 700), HOA_BETA_AGE_RECIPIENT (public encryption key). Secure the corresponding private age identity separately.
- Run scripts/backup-beta-private.sh manually and verify the result before scheduling it. The script enforces the beta project and encrypts its archive; it does not delete existing backups.
- Once the private machine/destination and credentials have been approved, schedule with the machine's cron or equivalent: daily at a low-traffic time, sourcing the private env file and executing the script. Monitor success and available space. Do not schedule on an ephemeral preview or a public GitHub workflow.

## Recovery drill
- Run python3 scripts/test-backup-recovery.py for the synthetic manifest integrity test.
- For a real drill, decrypt one beta archive into a new private directory on the isolated machine, run scripts/verify-portal-backup.py, then restore the database to a disposable local Supabase stack, not the beta or live project. Restore Storage files through the S3 or Storage API. Compare aggregate record counts, check sample fictional file downloads, verify RLS, and document results. Vault secrets and auth settings need separate validation; a manifest test alone is not proof of disaster recovery.
- No actual export, live backup schedule, or full database restore has been activated by this preview. They require an approved private destination, usable beta credentials, and a disposable restore target.
