"""Phase-2 regression suite — reproduces every reported defect.

Run against a live server:  python regression_test.py
"""

import io
import os
import sys
import time

import httpx

BASE = os.environ.get("API_BASE_URL", "http://localhost:8000")
USER = "regression-user-001"
HEADERS = {"X-User-ID": USER}

# Shared client with a generous default timeout. The model endpoint (Qwen) and
# cold-start DB init can make the first request slower than httpx's 5s default,
# which otherwise throws a spurious ReadTimeout and aborts the whole suite.
CLIENT = httpx.Client(timeout=30)

passed, failed = 0, 0


def check(name: str, ok: bool, detail: str = "") -> None:
    global passed, failed
    if ok:
        passed += 1
        print(f"  PASS  {name}")
    else:
        failed += 1
        print(f"  FAIL  {name}  {detail}")


def translate(text: str, target: str, source: str = "auto") -> str:
    # The model endpoint (Qwen/DashScope) can return a intermittent 503 under
    # cold start / rate limiting. Retry a few times so a flaky upstream doesn't
    # fail the whole suite — we are testing storage/translation behaviour, not
    # the model provider's uptime.
    last_err = None
    for attempt in range(4):
        r = CLIENT.post(
            f"{BASE}/api/translate",
            json={
                "text": text,
                "source_lang": source,
                "target_lang": target,
                "stream": False,
            },
            headers=HEADERS,
            timeout=90,
        )
        if r.status_code == 200:
            return r.json()["translated_text"]
        last_err = r.status_code
        if r.status_code == 503:
            time.sleep(2 + attempt * 2)
            continue
        r.raise_for_status()
    raise RuntimeError(f"translate failed after retries, last status={last_err}")


def upload_and_wait(filename: str, content: str, target: str) -> dict:
    files = {"file": (filename, io.BytesIO(content.encode("utf-8")), "text/plain")}
    r = CLIENT.post(
        f"{BASE}/api/documents",
        files=files,
        data={"target_lang": target},
        headers=HEADERS,
        timeout=60,
    )
    r.raise_for_status()
    task_id = r.json()["task_id"]

    for _ in range(180):
        time.sleep(1)
        s = CLIENT.get(f"{BASE}/api/documents/{task_id}", timeout=30).json()
        if s["status"] in ("completed", "failed"):
            return {"task_id": task_id, **s}
    return {"task_id": task_id, "status": "timeout"}


# ── 1. Glossary setup ──────────────────────────────────────────────
print("\n[1] Glossary CRUD + injection")

for entry in CLIENT.get(f"{BASE}/api/glossary", headers=HEADERS).json()["items"]:
    CLIENT.delete(f"{BASE}/api/glossary/{entry['id']}", headers=HEADERS)

for src, tgt in [("API", "应用程序接口"), ("DTV", "数字信号电视")]:
    r = CLIENT.post(
        f"{BASE}/api/glossary",
        json={"source_term": src, "target_term": tgt},
        headers=HEADERS,
        timeout=30,
    )
    check(f"create glossary {src}", r.status_code == 201, r.text[:120])

listed = CLIENT.get(f"{BASE}/api/glossary", headers=HEADERS).json()
check("glossary list has 2", listed["total"] == 2, str(listed))

# The reported defect: glossary terms ignored during translation.
out = translate("The API and DTV standards are widely adopted.", "zh")
print(f"        -> {out}")
check("glossary term API applied", "应用程序接口" in out, out)
check("glossary term DTV applied", "数字信号电视" in out, out)

# ── 2. Reported translation defects ────────────────────────────────
print("\n[2] Core translation defects")

out = translate("Computer", "zh")
print(f"        Computer -> {out}")
check("single word EN->ZH is Chinese", "计算机" in out or "电脑" in out, out)

out = translate("英文", "en")
print(f"        英文 -> {out}")
check("short ZH not treated as command", "English" in out, out)

out = translate("请输入需要翻译的内容", "en")
print(f"        -> {out}")
check("instruction-like text translated literally", "enter" in out.lower() or "input" in out.lower(), out)

# ── 3. Acronym handling (no glossary entry) ────────────────────────
print("\n[3] Unknown/known acronym handling")

out = translate("The RTOS scheduler uses EDF for task ordering.", "zh")
print(f"        -> {out}")
check("acronyms preserved, not dropped", "RTOS" in out and "EDF" in out, out)

# ── 4. Multi-language matrix ───────────────────────────────────────
print("\n[4] Multi-language support")

matrix = [
    ("Good morning, my friend.", "ja"),
    ("Good morning, my friend.", "ko"),
    ("Good morning, my friend.", "ru"),
    ("Good morning, my friend.", "fr"),
    ("Good morning, my friend.", "es-MX"),
    ("今天的会议推迟到下午三点。", "ja"),
]
for text, tgt in matrix:
    try:
        out = translate(text, tgt)
        print(f"        -> [{tgt}] {out}")
        check(f"EN/ZH -> {tgt}", bool(out.strip()) and out.strip() != text, out)
    except Exception as exc:
        check(f"EN/ZH -> {tgt}", False, str(exc)[:120])

r = CLIENT.post(
    f"{BASE}/api/translate",
    json={"text": "hi", "target_lang": "klingon", "stream": False},
    timeout=30,
)
check("unsupported language rejected (422)", r.status_code == 422, str(r.status_code))

# ── 5. Document translation + export with a Chinese filename ───────
print("\n[5] Document translation & export (non-ASCII filename)")

doc = "The API gateway routes all requests."
task = upload_and_wait("季度技术报告.txt", doc, "zh")
check("chinese-filename doc completed", task["status"] == "completed", str(task)[:200])
if task["status"] == "completed":
    print(f"        -> {task['translated_text'][:90]}")
    check("doc glossary applied", "应用程序接口" in task["translated_text"], task["translated_text"][:200])

    for fmt in ("txt", "md"):
        r = CLIENT.get(f"{BASE}/api/documents/{task['task_id']}/export", params={"format": fmt}, timeout=30)
        check(f"export {fmt} returns 200", r.status_code == 200, f"{r.status_code} {r.text[:150]}")
        check(f"export {fmt} has content", len(r.content) > 50, str(len(r.content)))
        cd = r.headers.get("content-disposition", "")
        check(f"export {fmt} RFC5987 header", "filename*=UTF-8''" in cd, cd)

# Chinese document must actually be translated, not echoed.
zh_doc = "人工智能正在深刻改变企业的运作方式。\n\n越来越多的公司开始部署机器学习模型。"
task2 = upload_and_wait("中文长文.txt", zh_doc, "en")
check("chinese doc completed", task2["status"] == "completed", str(task2)[:150])
if task2["status"] == "completed":
    print(f"        -> {task2['translated_text'][:90]}")
    check("chinese doc actually translated", task2["translated_text"].strip() != zh_doc.strip(), "echoed original")

# ── 6. History ─────────────────────────────────────────────────────
print("\n[6] Translation history")

h = CLIENT.get(f"{BASE}/api/history", headers=HEADERS, timeout=30)
check("history endpoint 200", h.status_code == 200, h.text[:150])
if h.status_code == 200:
    data = h.json()
    print(f"        -> {data['total']} entries")
    check("history recorded translations", data["total"] > 0, str(data)[:150])
    if data["items"]:
        item = data["items"][0]
        check(
            "history item well-formed",
            all(k in item for k in ("source_text", "translated_text", "source_lang", "target_lang", "type")),
            str(item)[:150],
        )

h_guest = CLIENT.get(f"{BASE}/api/history", timeout=30)
check("guest history returns empty not error", h_guest.status_code == 200, h_guest.text[:120])

# ── Summary ────────────────────────────────────────────────────────
print(f"\n{'=' * 52}\n  PASSED: {passed}   FAILED: {failed}\n{'=' * 52}")
sys.exit(1 if failed else 0)
