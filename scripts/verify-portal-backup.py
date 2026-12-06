#!/usr/bin/env python3
"""Check a backup after copying it into the isolated recovery environment."""

import argparse
import hashlib
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    root = args.directory.resolve()
    manifest = json.loads((root / "sha256.json").read_text())
    required = {"roles.sql", "schema.sql", "data.sql"}
    if not required.issubset(manifest):
        parser.exit(1, "Backup manifest is missing database exports.\n")
    actual = {path.relative_to(root).as_posix()
              for path in (root / "uploads").rglob("*") if path.is_file()}
    if actual != set(manifest) - required:
        parser.exit(1, "Storage file list differs from the backup manifest.\n")
    for name, expected in manifest.items():
        path = (root / name).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            parser.exit(1, "Backup contains a missing or invalid path.\n")
        with path.open("rb") as handle:
            if hashlib.file_digest(handle, "sha256").hexdigest() != expected:
                parser.exit(1, "Backup checksum mismatch.\n")
    print(f"Verified {len(actual)} storage files and three database exports.")


if __name__ == "__main__":
    main()
