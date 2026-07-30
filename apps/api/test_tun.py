"""Test: clear all proxy settings and try direct connection.
If TUN mode is truly working, direct connection should succeed."""
import os
import sys

# 1. Clear ALL proxy environment variables
proxy_keys = [
    "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY",
    "http_proxy", "https_proxy", "all_proxy",
]
for k in proxy_keys:
    os.environ.pop(k, None)
    os.environ[k] = ""

print("=== Cleared proxy env vars ===")
for k in proxy_keys:
    print(f"  {k} = '{os.environ.get(k, '')}'")

# 2. Load API key
api_key = ""
env_path = os.path.join(os.path.dirname(__file__), ".env")
with open(env_path, "r", encoding="utf-8") as f:
    for line in f:
        line = line.strip()
        if line.startswith("GEMINI_API_KEY=") and "YOUR_" not in line:
            api_key = line.split("=", 1)[1].strip()
            break

print(f"\nAPI Key: {api_key[:6]}...{api_key[-4:]}")

# 3. Also clear proxy from .env for this test
os.environ["HTTP_PROXY"] = ""

# 4. Test direct connection (no proxy at all)
import httpx
print("\n=== Test: Direct connection (no proxy, relying on TUN mode) ===")
try:
    # Create client with NO proxy, trust_env=False to ignore system proxy
    with httpx.Client(
        timeout=httpx.Timeout(20.0),
        trust_env=False,  # <-- KEY: ignore system proxy settings
    ) as client:
        r = client.get(
            "https://generativelanguage.googleapis.com/v1beta/models",
            headers={"x-goog-api-key": api_key},
        )
        print(f"  Status: {r.status_code}")
        if r.status_code == 200:
            print("  SUCCESS! TUN mode works for direct connections!")
            print("  Solution: set HTTP_PROXY= (empty) in .env")
            print("  And add trust_env=False to httpx clients")
        else:
            print(f"  Response: {r.text[:300]}")
except Exception as e:
    print(f"  FAILED: {type(e).__name__}: {e}")
    print("\n  TUN mode is NOT routing Python traffic to Google.")
    print("  Possible causes:")
    print("  1. TUN adapter not properly configured")
    print("  2. VPN node is down/not working")
    print("  3. DNS resolution failing for Google domains")

# 5. Test DNS resolution
print("\n=== Test: DNS resolution ===")
import socket
try:
    ips = socket.getaddrinfo("generativelanguage.googleapis.com", 443)
    for ip in ips[:3]:
        print(f"  Resolved: {ip[4][0]}")
except Exception as e:
    print(f"  DNS FAILED: {type(e).__name__}: {e}")

# 6. Test basic TCP connectivity
print("\n=== Test: TCP connectivity to Google ===")
try:
    s = socket.create_connection(("generativelanguage.googleapis.com", 443), timeout=10)
    print(f"  TCP connected to: {s.getpeername()}")
    s.close()
except Exception as e:
    print(f"  TCP FAILED: {type(e).__name__}: {e}")

# 7. Test connectivity to a Chinese site (should always work)
print("\n=== Test: TCP connectivity to Baidu (control test) ===")
try:
    s = socket.create_connection(("www.baidu.com", 443), timeout=10)
    print(f"  TCP connected to: {s.getpeername()}")
    s.close()
except Exception as e:
    print(f"  TCP FAILED: {type(e).__name__}: {e}")
