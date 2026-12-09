"""Cấu hình dùng chung và bốn kho dữ liệu local.

Module thuần: chỉ đọc env, tạo kho JSON và khóa. Không nạp cache/index,
không gọi mạng — nên import được trong test mà không có tác dụng phụ.
"""
import os
import re
import secrets
import threading

import contract
import stores

HERE = os.path.dirname(os.path.abspath(__file__))

STATE_DIR = os.path.abspath(os.environ.get("STATE_DIR", HERE))
os.makedirs(STATE_DIR, exist_ok=True)
LOCAL_ADMIN = os.environ.get("LOCAL_ADMIN", "1") == "1"
LOCAL_EMAIL = "admin@local.test"
LOCAL_PASSWORD = "123"
LOCAL_STORE = os.path.join(STATE_DIR, ".local_auth.json")
LOCAL_CONFIG = os.path.join(STATE_DIR, ".local_config.json")
NHATKY_SCRIPT_URL = os.environ.get("NHATKY_SCRIPT_URL", "").strip()
NHATKY_PROXY_SECRET = os.environ.get("NHATKY_PROXY_SECRET", "").strip()
NHATKY_USER_MAP = os.environ.get("NHATKY_USER_MAP", "").strip()
LOCAL_SESSION = secrets.token_urlsafe(32)
TICKET_STORE = os.path.join(STATE_DIR, "phieu_ho_tro.json")
SALES_WORK_STORE = os.path.join(STATE_DIR, "cong_viec_ban_hang.json")
CRM_STORE = os.path.join(STATE_DIR, "crm.json")
CRM_BANGS = contract.CRM_BANGS

sales_work_lock = threading.RLock()
crm_lock = threading.RLock()


def _crm_shape(data):
    """Fail-closed: CRM luôn có đủ 4 bảng dạng list cho API đọc."""
    for bang in CRM_BANGS:
        if not isinstance(data.get(bang), list):
            data[bang] = []
    return data


local_store = stores.JsonStore(LOCAL_STORE, {})
ticket_store = stores.JsonStore(TICKET_STORE, [])
sales_work_store = stores.JsonStore(SALES_WORK_STORE, {})
crm_store = stores.JsonStore(CRM_STORE, {b: [] for b in CRM_BANGS}, normalize=_crm_shape)

# Trên máy chủ (Render…) đặt HOST=0.0.0.0 để nhận kết nối từ bên ngoài
PORT = int(os.environ.get("PORT", 8765))
HOST = os.environ.get("HOST", "127.0.0.1")
PAGE_ROOT = os.path.join(HERE, "pages")
PAGE_FILE = {}
for _folder, _names in {
    "ban-hang": ("goi_thau.html", "bao_gia.html", "co_so_y_te.html", "trung_thau.html", "dashboard_kinh_doanh.html", "dashboard_khach_hang.html",
                 "tong_quan.html", "index.html", "cong_viec.html", "nhat_ky.html"),
    "quan-tri": ("quan_tri.html", "crm.html"),
    "css": ("phong_ban.html", "phieu_ho_tro.html"),
    "auth": ("dang_nhap.html",),
}.items():
    for _name in _names:
        PAGE_FILE[_name] = os.path.join(PAGE_ROOT, _folder, _name)
CSS_ROOT = os.path.join(HERE, "modules", "css")
CSS_API_PORT = int(os.environ.get("CSS_API_PORT", "8766"))
# Production may run CSS as a separate Docker service; local development keeps loopback.
CSS_BACKEND_URL = os.environ.get("CSS_BACKEND_URL", f"http://127.0.0.1:{CSS_API_PORT}").rstrip("/")
CSS_EXTERNAL = os.environ.get("CSS_EXTERNAL", "0") == "1"
CSS_API_PREFIXES = ("/api/chat", "/api/analyze-pdf-sop", "/api/auto-analyze-sop", "/api/scan-serial",
                    "/api/plan-content", "/api/classify-message", "/api/chatbot-learn",
                    "/api/sops", "/api/sop-pdfs", "/api/dossiers")
PAGE = 50
DETAIL_PREFIX = "https://vimda.moh.gov.vn/web/guest/van-ban-cong-bo?"
SCRIPT_RE = re.compile(r"^https://script\.google\.com/macros/s/[\w-]+/exec$")
UPDATE_EVERY = int(os.environ.get("UPDATE_EVERY", 0))   # giây; 0 = tắt, chỉ cập nhật khi bấm nút
VN_TZ = 7 * 3600
