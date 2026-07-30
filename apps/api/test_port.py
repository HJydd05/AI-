"""Quick test: try Gemini API through port 17890."""
import httpx
import os

# Load API key from .env
api_key = ""
env_path = os.path.join(os.path.dirname(__file__), ".env")
with open(env_path, "r", encoding="utf-8") as f:
    for line in f:
        line = line.strip()
        if line.startswith("GEMINI_API_KEY=") and "YOUR_" not in line:
            api_key = line.split("=", 1)[1].strip()
            break

print(f"API Key: {api_key[:6]}...{api_key[-4:]}")

# Test through port 17890
proxy_url = "http://127.0.0.1:17890"
print(f"\nTesting via {proxy_url}...")
try:
    with httpx.Client(proxy=proxy_url, timeout=httpx.Timeout(15.0)) as client:
        r = client.get(
            "https://generativelanguage.googleapis.com/v1beta/models",
            headers={"x-goog-api-key": api_key},
        )
        print(f"Status: {r.status_code}")
        if r.status_code == 200:
            print("SUCCESS! Port 17890 is your proxy!")
            print(f"\nSet in .env: HTTP_PROXY={proxy_url}")
        else:
            print(f"Response: {r.text[:300]}")
except Exception as e:
    print(f"FAILED: {type(e).__name__}: {e}")

# Also try port 8765
proxy_url2 = "http://127.0.0.1:8765"
print(f"\nTesting via {proxy_url2}...")
try:
    with httpx.Client(proxy=proxy_url2, timeout=httpx.Timeout(15.0)) as client:
        r = client.get(
            "https://generativelanguage.googleapis.com/v1beta/models",
            headers={"x-goog-api-key": api_key},
        )
        print(f"Status: {r.status_code}")
        if r.status_code == 200:
            print("SUCCESS! Port 8765 is your proxy!")
            print(f"\nSet in .env: HTTP_PROXY={proxy_url2}")
        else:
            print(f"Response: {r.text[:300]}")
except Exception as e:
    print(f"FAILED: {type(e).__name__}: {e}")
