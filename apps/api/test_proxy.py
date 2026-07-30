"""Diagnose proxy configuration and test Gemini connectivity through proxy."""
import os
import sys
import socket
import urllib.request

# Load .env file manually
env_path = os.path.join(os.path.dirname(__file__), ".env")
if os.path.exists(env_path):
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, val = line.split("=", 1)
                os.environ.setdefault(key.strip(), val.strip())

# 1. Check environment proxy variables
print("=== Environment Proxy Variables ===")
proxy_vars = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY",
              "http_proxy", "https_proxy", "all_proxy", "NO_PROXY", "no_proxy"]
for v in proxy_vars:
    val = os.environ.get(v)
    if val:
        print(f"  {v} = {val}")
    else:
        print(f"  {v} = (not set)")

# 2. Check Windows system proxy
print("\n=== Windows System Proxy ===")
try:
    proxies = urllib.request.getproxies()
    if proxies:
        for k, v in proxies.items():
            print(f"  {k} = {v}")
    else:
        print("  No system proxy detected")
except Exception as e:
    print(f"  Error reading system proxy: {e}")

# 3. Scan common local proxy ports
print("\n=== Scanning Common Local Proxy Ports ===")
common_ports = [
    (7890, "Clash HTTP"),
    (7891, "Clash SOCKS5"),
    (1080, "SOCKS5 (v2ray/shadowsocks)"),
    (10809, "V2Ray HTTP"),
    (10808, "V2Ray SOCKS5"),
    (8080, "HTTP Proxy"),
    (33210, "Clash Verge"),
    (2080, "Surge/Mihomo"),
    (7897, "Clash Verge Rev"),
    (1234, "ClashX"),
]
found_proxies = []
for port, name in common_ports:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(0.5)
        result = s.connect_ex(("127.0.0.1", port))
        s.close()
        if result == 0:
            print(f"  [OK] Port {port} OPEN - {name} (http://127.0.0.1:{port})")
            found_proxies.append(f"http://127.0.0.1:{port}")
        else:
            print(f"  [--] Port {port} closed - {name}")
    except Exception:
        print(f"  [--] Port {port} error - {name}")

# 4. Load API key
api_key = os.environ.get("GEMINI_API_KEY", "")
if not api_key or "YOUR_" in api_key or api_key.startswith("replace"):
    print("\n=== No valid GEMINI_API_KEY found, skipping API tests ===")
    sys.exit(0)

print(f"\n=== API Key: {api_key[:6]}...{api_key[-4:]} ===")

# 5. Test direct connection (no proxy)
print("\n--- Test 1: Direct connection (no proxy) ---")
try:
    import httpx
    with httpx.Client(timeout=httpx.Timeout(10.0)) as client:
        r = client.get(
            "https://generativelanguage.googleapis.com/v1beta/models",
            headers={"x-goog-api-key": api_key},
        )
        print(f"  Direct: status={r.status_code}")
        if r.status_code == 200:
            print("  [SUCCESS] Direct connection works! No proxy needed.")
            sys.exit(0)
except Exception as e:
    print(f"  Direct: FAILED - {type(e).__name__}: {e}")

# 6. Test through each found proxy
if found_proxies:
    for proxy_url in found_proxies:
        print(f"\n--- Test 2: Via proxy {proxy_url} ---")
        try:
            with httpx.Client(
                proxy=proxy_url,
                timeout=httpx.Timeout(15.0),
            ) as client:
                r = client.get(
                    "https://generativelanguage.googleapis.com/v1beta/models",
                    headers={"x-goog-api-key": api_key},
                )
                print(f"  Proxy: status={r.status_code}")
                if r.status_code == 200:
                    print(f"  [SUCCESS] Proxy {proxy_url} works!")
                    print(f"\n=== SOLUTION ===")
                    print(f"Add this line to apps/api/.env:")
                    print(f"  HTTP_PROXY={proxy_url}")
                    print(f"Then restart uvicorn.")
                    sys.exit(0)
                else:
                    print(f"  Response: {r.text[:200]}")
        except Exception as e:
            print(f"  Proxy: FAILED - {type(e).__name__}: {e}")

    print("\n=== All proxies failed. ===")
    print("Check that your VPN/proxy is running and allows connections from localhost.")
else:
    print("\n=== No local proxy ports detected. ===")
    print("If you're using a system-wide VPN (not a local proxy):")
    print("  The VPN might not route Python traffic. Try:")
    print('  1. Check your VPN settings - enable "TUN mode" or "System Proxy"')
    print('  2. Or set env vars before running uvicorn:')
    print('     $env:HTTPS_PROXY="http://127.0.0.1:YOUR_PORT"')
    print('     $env:HTTP_PROXY="http://127.0.0.1:YOUR_PORT"')
    print("  3. Or check if your VPN provides a local HTTP proxy port")
