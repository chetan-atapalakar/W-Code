#!/usr/bin/env python3
import getpass,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
from security import password_hash
password=getpass.getpass("New Codebox password: ")
if len(password)<12: raise SystemExit("Use at least 12 characters.")
if password!=getpass.getpass("Confirm password: "): raise SystemExit("Passwords do not match.")
print("\nACCESS_PASSWORD_HASH="+password_hash(password))
