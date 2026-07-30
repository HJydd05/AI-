"""Minimal connectivity test — step by step."""
import sys
import socket

sys.stdout.reconfigure(encoding='utf-8')

# Step 1: DNS
print("Step 1: DNS resolution for generativelanguage.googleapis.com")
try:
    ips = socket.getaddrinfo("generativelanguage.googleapis.com", 443, socket.AF_INET)
    for ip in ips[:3]:
        print(f"  OK: {ip[4][0]}")
except Exception as e:
    print(f"  FAIL: {type(e).__name__}: {e}")
    sys.exit(1)

# Step 2: TCP to Google
print("\nStep 2: TCP connect to generativelanguage.googleapis.com:443")
try:
    s = socket.create_connection(("generativelanguage.googleapis.com", 443), timeout=10)
    print(f"  OK: connected to {s.getpeername()}")
    s.close()
except Exception as e:
    print(f"  FAIL: {type(e).__name__}: {e}")

# Step 3: TCP to Baidu (control)
print("\nStep 3: TCP connect to www.baidu.com:443 (control test)")
try:
    s = socket.create_connection(("www.baidu.com", 443), timeout=10)
    print(f"  OK: connected to {s.getpeername()}")
    s.close()
except Exception as e:
    print(f"  FAIL: {type(e).__name__}: {e}")

# Step 4: SSL handshake to Google
print("\nStep 4: SSL handshake to generativelanguage.googleapis.com:443")
import ssl
try:
    ctx = ssl.create_default_context()
    s = socket.create_connection(("generativelanguage.googleapis.com", 443), timeout=15)
    ss = ctx.wrap_socket(s, server_hostname="generativelanguage.googleapis.com")
    print(f"  OK: SSL established, cipher={ss.cipher()}")
    ss.close()
except Exception as e:
    print(f"  FAIL: {type(e).__name__}: {e}")

# Step 5: Check proxy env
print("\nStep 5: Proxy environment variables")
import os
for k in ["HTTP_PROXY","HTTPS_PROXY","http_proxy","https_proxy"]:
    v = os.environ.get(k, "")
    print(f"  {k}={v}")

# Step 6: Check Windows registry proxy
print("\nStep 6: Windows Internet Settings proxy")
try:
    import winreg
    key = winreg.OpenKey(winreg.HKEY_CURRENT_USER,
        r"Software\Microsoft\Windows\CurrentVersion\Internet Settings")
    proxy_enable, _ = winreg.QueryValueEx(key, "ProxyEnable")
    print(f"  ProxyEnable={proxy_enable}")
    try:
        proxy_server, _ = winreg.QueryValueEx(key, "ProxyServer")
        print(f"  ProxyServer={proxy_server}")
    except FileNotFoundError:
        print("  ProxyServer=(not set)")
    winreg.CloseKey(key)
except Exception as e:
    print(f"  Error reading registry: {e}")

print("\nDone.")
