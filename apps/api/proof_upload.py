import httpx, sys, time

BASE = "http://127.0.0.1:8001"
UID = "proof-user"
content = "The cache survives a restart."

r = httpx.post(
    f"{BASE}/api/documents",
    files={"file": ("restart-proof.txt", content.encode("utf-8"), "text/plain")},
    data={"target_lang": "zh"},
    headers={"X-User-ID": UID},
    timeout=60,
)
r.raise_for_status()
tid = r.json()["task_id"]
print("TASK_ID=" + tid, flush=True)

for i in range(60):
    time.sleep(1)
    s = httpx.get(f"{BASE}/api/documents/{tid}", timeout=30).json()
    status = s.get("status")
    print(f"poll {i+1}: {status} | {s.get('translated_text')}", flush=True)
    if status in ("completed", "failed"):
        break

with open("/tmp/proof_tid.txt", "w") as f:
    f.write(tid)
print("SAVED " + tid, flush=True)
