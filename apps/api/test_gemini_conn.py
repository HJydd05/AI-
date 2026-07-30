"""Quick diagnostic: test Gemini API connectivity with the REAL API key.

Usage:
    cd apps/api
    .venv\\Scripts\\python.exe test_gemini_conn.py
"""
import os
import sys
from pathlib import Path

# Load .env manually (simple parser)
env_path = Path(__file__).parent / ".env"
api_key = ""
if env_path.exists():
    for line in env_path.read_text(encoding="utf-8").splitlines():
        if line.startswith("GEMINI_API_KEY="):
            api_key = line.split("=", 1)[1].strip()
            break

if not api_key or api_key.startswith("YOUR_"):
    print("ERROR: GEMINI_API_KEY not set in .env or still placeholder")
    sys.exit(1)

print(f"API Key: {api_key[:8]}...{api_key[-4:]}")
print()

import httpx

# Test 1: Native Gemini API (health check endpoint)
print("1. Testing native API (models list)...")
try:
    r = httpx.get(
        "https://generativelanguage.googleapis.com/v1beta/models",
        headers={"x-goog-api-key": api_key},
        timeout=30,
    )
    print(f"   Status: {r.status_code}")
    if r.status_code == 200:
        data = r.json()
        models = [m.get("name", "?") for m in data.get("models", [])[:5]]
        print(f"   Available models (first 5): {models}")
    else:
        print(f"   Body: {r.text[:200]}")
except Exception as e:
    print(f"   FAILED: {type(e).__name__}: {e}")
print()

# Test 2: OpenAI-compatible endpoint (CORRECT URL)
print("2. Testing OpenAI-compatible endpoint (correct URL: /chat/completions)...")
try:
    r = httpx.post(
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": "gemini-2.0-flash",
            "messages": [{"role": "user", "content": "Say hello in Chinese"}],
            "max_tokens": 20,
        },
        timeout=30,
    )
    print(f"   Status: {r.status_code}")
    if r.status_code == 200:
        data = r.json()
        content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
        print(f"   Response: {content}")
        print("   >>> SUCCESS! Translation will work.")
    else:
        print(f"   Body: {r.text[:300]}")
except Exception as e:
    print(f"   FAILED: {type(e).__name__}: {e}")
print()

# Test 3: WRONG endpoint (what the code was using before the fix)
print("3. Testing WRONG endpoint (old buggy URL: /v1/chat/completions)...")
try:
    r = httpx.post(
        "https://generativelanguage.googleapis.com/v1beta/openai/v1/chat/completions",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": "gemini-2.0-flash",
            "messages": [{"role": "user", "content": "hi"}],
            "max_tokens": 1,
        },
        timeout=30,
    )
    print(f"   Status: {r.status_code}")
    print(f"   Body: {r.text[:200]}")
except Exception as e:
    print(f"   FAILED: {type(e).__name__}: {e}")

print()
print("=== Summary ===")
print("If test 2 shows SUCCESS, the fix is working. Restart uvicorn and try translating.")
print("If test 2 also fails, check your VPN/proxy connectivity to Google APIs.")
