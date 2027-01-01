#!/usr/bin/env python3
"""No network or customer data: test recovery manifest and corruption detection."""
import hashlib,json,shutil,subprocess,sys,tempfile
from pathlib import Path
verify=Path(__file__).with_name("verify-portal-backup.py")
with tempfile.TemporaryDirectory(prefix="hoa-recovery-fixture-") as td:
    root=Path(td)/"source"; root.mkdir()
    files={"roles.sql":b"-- synthetic roles\n","schema.sql":b"create table demo(id int);\n","data.sql":b"insert into demo values (1);\n","uploads/client-files/sample.txt":b"fictional file","uploads/finance-receipts/sample.txt":b"fictional receipt"}
    for name,data in files.items():
        p=root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
    (root/"sha256.json").write_text(json.dumps({k:hashlib.sha256(v).hexdigest() for k,v in files.items()}))
    restored=Path(td)/"isolated";shutil.copytree(root,restored)
    def run(): return subprocess.run([sys.executable,str(verify),str(restored)],capture_output=True,text=True)
    assert run().returncode==0,"valid restore failed"
    (restored/"uploads/finance-receipts/sample.txt").write_bytes(b"corrupt")
    assert run().returncode!=0,"corruption not detected"
    shutil.copytree(root,restored,dirs_exist_ok=True)
    (restored/"uploads/client-files/sample.txt").unlink()
    assert run().returncode!=0,"missing storage file not detected"
    print("PASS: isolated fixture recovery, corruption and missing-file checks.")
