# Run in the goalcollector folder:  python test_ai.py   (never prints your keys)
import os, socket, threading, time, urllib.request, urllib.error
from pathlib import Path
from dotenv import load_dotenv
load_dotenv(Path(__file__).parent / ".env")
HOST = "generativelanguage.googleapis.com"
key = os.getenv("GEMINI_API_KEY", "")
print("GEMINI_API_KEY found:", bool(key), "| GOOGLE_API_KEY also set:", bool(os.getenv("GOOGLE_API_KEY")))
print("Proxy settings:", [k for k in os.environ if k.lower() in ("http_proxy", "https_proxy")] or "none")

def step(name, fn, limit=20):
    box, start = [], time.time()
    def run():
        try: box.append("OK " + str(fn()))
        except urllib.error.HTTPError as e: box.append(f"HTTP {e.code}: {e.read()[:200]}")
        except Exception as e: box.append(f"FAILED {type(e).__name__}: {str(e)[:200]}")
    t = threading.Thread(target=run, daemon=True); t.start(); t.join(limit)
    print(f"{name}: {box[0] if box else 'NO ANSWER'} ({time.time() - start:.1f}s)")

def connect(family):
    addr = socket.getaddrinfo(HOST, 443, family, socket.SOCK_STREAM)[0][4]
    with socket.socket(family, socket.SOCK_STREAM) as s:
        s.settimeout(15); s.connect(addr)
    return "connected"

def web(url, headers):
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=15) as r:
        return r.status

def sdk():
    from google import genai
    model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    client = genai.Client()
    client.interactions.create(model=model, input="Say hi", store=False,
                               generation_config={"thinking_level": "low"})
    return f"{model} replied"

step("1. Connect to Google (IPv4)", lambda: connect(socket.AF_INET))
step("2. Connect to Google (IPv6)", lambda: connect(socket.AF_INET6))
step("3. Plain web request with your key", lambda: web(f"https://{HOST}/v1beta/models", {"x-goog-api-key": key}))
step("4. Google library request", sdk, 120)
if os.getenv("GROQ_API_KEY"):
    step("5. Groq request", lambda: web("https://api.groq.com/openai/v1/models",
         {"Authorization": "Bearer " + os.environ["GROQ_API_KEY"], "User-Agent": "vivere"}))