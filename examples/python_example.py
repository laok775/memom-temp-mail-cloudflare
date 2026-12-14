"""Minimal Memom Temp Mail API example (Python 3.8+, `pip install requests`).

Get a key: sign in at https://tfm.memom.mom/ -> "My mailboxes" -> API panel.
    export MEMOM_API_KEY=meow_xxx
    python python_example.py [prefix]

Use requests/httpx rather than urllib: urllib's default User-Agent may be
blocked by Cloudflare with a 403.
"""
import os
import sys
import time

import requests

API = "https://tfm.memom.mom/api/v1"
session = requests.Session()
session.headers["Authorization"] = f"Bearer {os.environ['MEMOM_API_KEY']}"


def call(method: str, path: str, **kwargs) -> dict:
    resp = session.request(method, API + path, timeout=20, **kwargs)
    data = resp.json()
    if not resp.ok or not data.get("ok"):
        raise RuntimeError(f"{method} {path} -> {resp.status_code}: {data.get('message')}")
    return data


me = call("GET", "/me")
print("User:", me["user"]["name"], "| quota:", me["quota"])

body = {"prefix": sys.argv[1]} if len(sys.argv) > 1 else {}
address = call("POST", "/mailboxes", json=body)["mailbox"]["address"]
print("Inbox:", address, "(use it to sign up somewhere)")

deadline = time.time() + 120
while time.time() < deadline:
    emails = call("GET", f"/mailboxes/{address}/emails",
                  params={"unread_only": 1, "limit": 5})["emails"]
    if emails:
        mail = emails[0]
        print("From:", mail["from_address"])
        print("Subject:", mail["subject"])
        print("Code:", mail["verification_code"])
        break
    time.sleep(5)
else:
    print("No mail yet.")
