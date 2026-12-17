"""ADC eWork (app làm việc phòng kinh doanh) chạy dưới /ework/ của máy chủ AVANTA.

Mã giao diện nằm ở modules/ework/ (đóng gói từ kho eWork bằng ework-vps/build.sh, không sửa tay).
File này chỉ: chọn file tĩnh an toàn, chèn người đăng nhập vào trang, đọc Google Sheet/Drive công khai
theo link và gọi Gemini cho các nút AI. Không lưu dữ liệu.
"""
import base64
import json
import mimetypes
import os
import re
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
EWORK_DIR = os.path.join(HERE, "modules", "ework")
TAB = "ework"

MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8",
        ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}

DRIVE_ID = re.compile(r"[\w-]{15,100}")
DRIVE_MAX = 20 * 1024 * 1024
AI_MAX_BODY = 16 * 1024 * 1024
AI_MAX_PROMPT = 30000
AI_MAX_IMAGES = 4
DATA_URL = re.compile(r"data:(image/(?:png|jpeg|webp|gif)|application/pdf);base64,([A-Za-z0-9+/=]+)")
ANCHOR = '<script src="lam-viec-apps/tai-khoan.js"></script>'


def allowed(user):
    """Admin, hoặc được tick module ADC eWork trong Quản trị AVANTA."""
    if not user:
        return False
    return (user.get("vai_tro") == "admin" or TAB in (user.get("tabs") or [])
            or (user.get("module_roles") or {}).get(TAB) in ("user", "admin"))


def sso(user):
    """Người dùng AVANTA → tài khoản eWork. Tên lấy theo tên NV bán hàng (kq_nv / cv_nv) để lọc
    'khách của tôi' khớp với sheet BÁN HÀNG; quản lý xem cả phòng, admin toàn quyền."""
    vai_tro = user.get("vai_tro")
    vt = "admin" if vai_tro == "admin" else "tp" if vai_tro == "quan_ly" else "nv"
    if (user.get("module_roles") or {}).get(TAB) == "admin" and vt == "nv":
        vt = "tp"
    if user.get("quan_tri"):
        vt = "admin"
    ten = str(user.get("kq_nv") or user.get("cv_nv") or user.get("ten") or "Người dùng AVANTA").strip()[:100]
    so = int(re.sub(r"\D", "", str(user.get("id", "")))[:6] or 0)
    return {"so": so, "ten": ten, "email": str(user.get("email", ""))[:200], "vt": vt}


def resolve(rel):
    """Đường dẫn sau /ework/ → file thật trong EWORK_DIR, hoặc None (chặn ../, file ẩn, thư mục)."""
    rel = urllib.parse.unquote(rel or "") or "index.html"
    if "\x00" in rel or rel.startswith(("/", "\\")):
        return None
    if any(part.startswith(".") for part in re.split(r"[\\/]", rel) if part):
        return None
    base = os.path.realpath(EWORK_DIR)
    path = os.path.realpath(os.path.join(base, rel))
    if not path.startswith(base + os.sep) or not os.path.isfile(path):
        return None
    return path


def content_type(path):
    ext = os.path.splitext(path)[1].lower()
    return MIME.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"


def page(path, user):
    """Đọc file; riêng index.html: chèn thông tin đăng nhập + lớp nối ngay sau tai-khoan.js."""
    with open(path, "rb") as f:
        data = f.read()
    if os.path.basename(path) != "index.html":
        return data
    info = json.dumps(sso(user), ensure_ascii=False).replace("<", "\\u003c")
    html = data.decode("utf-8")
    if ANCHOR not in html:
        raise ValueError("modules/ework/index.html không đúng bản đóng gói (thiếu tai-khoan.js)")
    # Bỏ luôn badge trạng thái "Sẵn sàng/Khung" ở menu trái: gỡ ở máy chủ mỗi khi phục vụ trang,
    # nên kể cả khi đóng gói lại modules/ework từ repo eWork gốc (badge quay lại) vẫn không hiển thị.
    html = re.sub(r"const ready=\[[^\]]*\];\s*", "", html)
    html = re.sub(r"\$\{ready\.includes\(m\.id\)\?'[^']*':'[^']*'\}", "", html)
    html = re.sub(r'<span class="stt b-(?:ok|warn)">[^<]*</span>', "", html)
    html = html.replace(ANCHOR, ANCHOR + f"\n<script>window.EWORK_SSO={info};</script>"
                        + '\n<script src="ework-vps.js"></script>', 1)
    return html.encode("utf-8")


class EworkError(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code = code
        self.msg = msg


def _tai(url, ssl_ctx=None):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=40, context=ssl_ctx) as r:
            data = r.read(DRIVE_MAX + 1)
            ctype = r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        raise EworkError(502 if e.code >= 500 else 404,
                         f"Google trả HTTP {e.code}: file chưa chia sẻ 'Bất kỳ ai có đường liên kết' hoặc không tồn tại.")
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise EworkError(502, f"Không kết nối được Google: {e}")
    if len(data) > DRIVE_MAX:
        raise EworkError(413, "File lớn hơn 20 MB.")
    if "text/html" in ctype:
        raise EworkError(403, "File chưa chia sẻ 'Bất kỳ ai có đường liên kết' (Google trả trang đăng nhập).")
    return data


def drive(file_id, kieu, ssl_ctx=None):
    """Đọc file Google công khai theo link. Trả cấu trúc giống công cụ Drive mà app đang đọc."""
    if not DRIVE_ID.fullmatch(file_id or ""):
        raise EworkError(400, "Mã file Google Drive không hợp lệ.")
    fid = urllib.parse.quote(file_id)
    if kieu == "csv":
        text = _tai(f"https://docs.google.com/spreadsheets/d/{fid}/export?format=csv", ssl_ctx).decode("utf-8-sig")
        return {"resource": {"text": text}}
    if kieu == "docx":
        data = _tai(f"https://docs.google.com/document/d/{fid}/export?format=docx", ssl_ctx)
    elif kieu == "file":
        try:
            data = _tai(f"https://drive.google.com/uc?export=download&id={fid}", ssl_ctx)
        except EworkError:
            data = _tai(f"https://docs.google.com/document/d/{fid}/export?format=docx", ssl_ctx)
    else:
        raise EworkError(400, "Kiểu tải không hợp lệ.")
    return {"resource": {"blob": base64.b64encode(data).decode()}}


def _json_tu_chu(text):
    text = text.strip()
    m = re.search(r"```(?:json)?\s*(.*?)```", text, re.S)
    if m:
        text = m.group(1).strip()
    try:
        return json.loads(text)
    except ValueError:
        m = re.search(r"\{.*\}|\[.*\]", text, re.S)
        if m:
            return json.loads(m.group(0))
        raise


def ai(body):
    """{prompt, images:[dataURL]} → JSON do Gemini trả về (các nút AI lọc hợp đồng / đọc giấy tờ SP)."""
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key or key.startswith("REPLACE_"):
        raise EworkError(503, "Máy chủ chưa cấu hình GEMINI_API_KEY – nút AI tạm dùng bộ tách tự động.")
    prompt = body.get("prompt") if isinstance(body, dict) else None
    images = body.get("images") if isinstance(body, dict) else None
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > AI_MAX_PROMPT:
        raise EworkError(400, "Nội dung gửi AI trống hoặc quá dài.")
    if images is None:
        images = []
    if not isinstance(images, list) or len(images) > AI_MAX_IMAGES:
        raise EworkError(400, f"Tối đa {AI_MAX_IMAGES} ảnh.")
    parts = [{"text": prompt}]
    for img in images:
        m = DATA_URL.fullmatch(img) if isinstance(img, str) else None
        if not m:
            raise EworkError(400, "Ảnh phải là PNG, JPEG, WEBP, GIF hoặc PDF.")
        parts.append({"inline_data": {"mime_type": m.group(1), "data": m.group(2)}})
    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    payload = json.dumps({"contents": [{"role": "user", "parts": parts}],
                          "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"}}).encode()
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model, safe='')}:generateContent",
        data=payload, headers={"Content-Type": "application/json", "x-goog-api-key": key})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            result = json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise EworkError(429 if e.code == 429 else 502, f"Gemini từ chối yêu cầu ({e.code}).")
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
        raise EworkError(502, f"Không gọi được Gemini: {e}")
    text = "".join(p.get("text", "") for p in ((result.get("candidates") or [{}])[0].get("content") or {}).get("parts", []))
    try:
        return _json_tu_chu(text)
    except ValueError:
        raise EworkError(502, "AI không trả về JSON hợp lệ.")
