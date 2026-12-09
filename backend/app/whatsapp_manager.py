"""
WhatsApp Baileys Service Process Manager.
Ensures local Node.js engine is running on port 3001.
"""
import sys
import os
import shutil
import socket
import subprocess
import threading
import time
import json
import urllib.request
from pathlib import Path

EXPECTED_ENGINE_VERSION = "7.2.0-v2"
_service_process = None
_launch_lock = threading.Lock()


def is_service_listening(host: str = "127.0.0.1", port: int = 3001) -> bool:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(0.4)
            return s.connect_ex((host, port)) == 0
    except Exception:
        return False


def _is_expected_engine_running(port: int = 3001) -> bool:
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{port}/api/whatsapp/status")
        with urllib.request.urlopen(req, timeout=1.5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("engineVersion") == EXPECTED_ENGINE_VERSION
    except Exception:
        return False


def _stop_stale_port_listener(port: int = 3001):
    """Terminate any orphaned older WhatsApp node process holding port 3001."""
    global _service_process
    stop_whatsapp_service()
    if sys.platform != "win32":
        return
    try:
        creation_flags = 0x08000000
        out = subprocess.check_output(
            ["netstat", "-ano", "-p", "TCP"],
            text=True,
            stderr=subprocess.DEVNULL,
            creationflags=creation_flags,
        )
        pids = set()
        for line in out.splitlines():
            parts = line.split()
            if len(parts) >= 5 and f":{port}" in parts[1] and parts[3].upper() == "LISTENING":
                if parts[4].isdigit() and int(parts[4]) > 0:
                    pids.add(parts[4])
        for pid in pids:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", pid],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=creation_flags,
            )
            print(f"🧹 Stopped older WhatsApp service process (PID: {pid})")
        for _ in range(10):
            if not is_service_listening(port=port):
                break
            time.sleep(0.15)
    except Exception as e:
        print(f"⚠️ Could not clean up stale port {port} process: {e}")


def stop_whatsapp_service():
    global _service_process
    proc = _service_process
    _service_process = None
    if proc and proc.poll() is None:
        try:
            proc.terminate()
            proc.wait(timeout=2)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass


def find_node_binary(whatsapp_dir: Path = None) -> str:
    # 0. Check bundled portable node.exe in whatsapp_service
    if whatsapp_dir and (whatsapp_dir / "node.exe").is_file():
        return str(whatsapp_dir / "node.exe")

    # Also check next to executable or in sys._MEIPASS
    meipass = getattr(sys, "_MEIPASS", "")
    if meipass:
        p_node = Path(meipass) / "whatsapp_service" / "node.exe"
        if p_node.is_file():
            return str(p_node)

    exe_dir = Path(sys.executable).parent
    if (exe_dir / "node.exe").is_file():
        return str(exe_dir / "node.exe")
    if (exe_dir / "whatsapp_service" / "node.exe").is_file():
        return str(exe_dir / "whatsapp_service" / "node.exe")

    # 1. PATH search
    bin_path = shutil.which("node") or shutil.which("node.exe")
    if bin_path:
        return bin_path

    # 2. Well-known Windows paths
    candidates = [
        r"C:\Program Files\nodejs\node.exe",
        r"C:\Program Files (x86)\nodejs\node.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\node\node.exe"),
        os.path.expandvars(r"%APPDATA%\npm\node.exe"),
    ]
    for c in candidates:
        if os.path.isfile(c):
            return c
    return None


def find_whatsapp_dir() -> Path:
    candidates = [
        Path(__file__).resolve().parent.parent / "whatsapp_service",
        Path(getattr(sys, "_MEIPASS", "")) / "whatsapp_service",
        Path(sys.executable).parent / "whatsapp_service",
        Path(sys.executable).parent.parent / "whatsapp_service",
        Path(sys.executable).parent.parent / "backend" / "whatsapp_service",
        Path.cwd() / "backend" / "whatsapp_service",
        Path.cwd() / "whatsapp_service",
    ]
    for c in candidates:
        if (c / "server.js").is_file():
            return c
    return None


def start_whatsapp_service():
    global _service_process
    with _launch_lock:
        if is_service_listening(port=3001):
            if _is_expected_engine_running(port=3001):
                return True
            _stop_stale_port_listener(port=3001)

        js_dir = find_whatsapp_dir()
        if not js_dir:
            print("⚠️ whatsapp_service folder not found")
            return False

        node_bin = find_node_binary(js_dir)
        if not node_bin:
            err_msg = "Node.js runtime not found on this computer. Please install Node.js from https://nodejs.org"
            print(f"⚠️ {err_msg}")
            return False
        creation_flags = 0x08000000 if sys.platform == "win32" else 0  # CREATE_NO_WINDOW

        # Persist log in %APPDATA%\MoiraLuxe so diagnostics survive _MEI temp cleanup
        appdata = os.environ.get("APPDATA")
        if appdata:
            log_dir = Path(appdata) / "MoiraLuxe"
            log_dir.mkdir(parents=True, exist_ok=True)
            log_file_path = log_dir / "whatsapp_service.log"
        else:
            log_file_path = js_dir / "service.log"
        try:
            log_out = open(log_file_path, "a", encoding="utf-8")
        except Exception:
            log_out = subprocess.DEVNULL

        try:
            _service_process = subprocess.Popen(
                [node_bin, "server.js"],
                cwd=str(js_dir),
                stdout=log_out,
                stderr=log_out,
                creationflags=creation_flags
            )
            print(f"🚀 WhatsApp Baileys service launched (PID: {_service_process.pid})")
            return True
        except Exception as e:
            print(f"❌ Failed to start WhatsApp engine: {e}")
            return False


def ensure_whatsapp_running():
    # Also check once on first run (_service_process is None) in case an older node.exe is still holding port 3001
    if _service_process is None or not is_service_listening(port=3001):
        threading.Thread(target=start_whatsapp_service, daemon=True).start()
