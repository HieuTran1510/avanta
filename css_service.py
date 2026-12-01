"""Khởi động API Phòng CSS nội bộ (chỉ chạy trên máy/Render)."""
import os, shutil, subprocess, sys, time, urllib.request
from settings import CSS_ROOT, CSS_API_PORT, CSS_BACKEND_URL, CSS_EXTERNAL

css_backend_process = None
def start_css_backend():
    """Run the CSS API service privately so CSS workflows work through the TRA origin."""
    global css_backend_process
    if CSS_EXTERNAL:
        # The CSS service is managed by Compose; do not start a second local process.
        return
    node = shutil.which("node")
    tsx_cli = os.path.join(CSS_ROOT, "node_modules", "tsx", "dist", "cli.mjs")
    if not node or not os.path.isfile(tsx_cli):
        print("Phân hệ CSS chưa cài đủ phụ thuộc. Cài Node.js và chạy 'npm install' một lần trong modules/css; sau đó chỉ cần chạy 'py app.py' (không cần chạy 'npm run dev').", file=sys.stderr)
        return
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{CSS_API_PORT}/api/health", timeout=1):
            return  # một dịch vụ CSS đã chạy sẵn
    except Exception:
        pass
    env = os.environ.copy()
    env.update({"PORT": str(CSS_API_PORT), "DISABLE_HMR": "true", "NODE_ENV": "development"})
    try:
        css_backend_process = subprocess.Popen([node, tsx_cli, "server.ts", "--port", str(CSS_API_PORT)],
                                               cwd=CSS_ROOT, env=env,
                                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(40):
            if css_backend_process.poll() is not None:
                break
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{CSS_API_PORT}/api/health", timeout=1):
                    print("Phân hệ CSS đã sẵn sàng.", file=sys.stderr)
                    return
            except Exception:
                time.sleep(0.25)
        print("Phân hệ CSS API chưa sẵn sàng; các trang vẫn mở nhưng API chưa dùng được.", file=sys.stderr)
    except Exception as error:
        print(f"Không khởi động được API Phòng CSS: {error}", file=sys.stderr)

