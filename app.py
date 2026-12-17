#!/usr/bin/env python3
"""Trang tra cứu thiết bị y tế trên vimda.moh.gov.vn — chạy trên máy:

    python3 app.py

rồi mở http://localhost:8765

Điểm vào duy nhất. Logic nằm ở settings.py (cấu hình/kho), local_data.py
(sheet phân công + CRM + công việc), vimda_service.py (fetch/cache/index/search),
http_app.py (HTTP/auth/routing) và css_service.py (API Phòng CSS).
"""
import subprocess
import sys
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

def load_local_env():
    env_file = Path(__file__).with_name(".env")
    try:
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key, value = key.strip(), value.strip().strip('"\'')
            if key and value:
                import os
                os.environ.setdefault(key, value)
    except OSError:
        pass

load_local_env()

import css_service
import settings
from http_app import Handler
from vimda_service import compact_cache, refresh_info, updater
import ework_service


def main():
    refresh_info()
    css_service.start_css_backend()
    threading.Thread(target=updater, daemon=True).start()
    threading.Thread(target=ework_service.bh_updater, daemon=True).start()
    url = (f"http://localhost:{settings.PORT}/dang-nhap"
           if settings.LOCAL_ADMIN else f"http://localhost:{settings.PORT}/")
    print(f"Mở trình duyệt: {url}  (Ctrl+C để dừng)", file=sys.stderr, flush=True)
    import os
    if os.environ.get("OPEN_BROWSER", "1") == "1":
        threading.Timer(1.0, lambda: __import__("webbrowser").open(url)).start()
    try:
        ThreadingHTTPServer((settings.HOST, settings.PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        proc = css_service.css_backend_process
        if proc and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        compact_cache()


if __name__ == "__main__":
    main()
