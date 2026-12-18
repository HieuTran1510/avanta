"""ADC eWork (app làm việc phòng kinh doanh) chạy dưới /ework/ của máy chủ AVANTA.

Mã giao diện nằm ở modules/ework/ (đóng gói từ kho eWork bằng ework-vps/build.sh, không sửa tay).
File này chỉ: chọn file tĩnh an toàn, chèn người đăng nhập vào trang, đọc Google Sheet/Drive công khai
theo link và gọi Gemini cho các nút AI; tự đồng bộ dữ liệu bán hàng (sheet BÁN HÀNG) vào cache
data/ework_bh.csv để mọi người cùng dùng số mới nhất mà không phải bấm lấy lại từ Sheet bằng tay.
"""
import base64
import json
import mimetypes
import os
import re
import sys
import time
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
    """Mọi tài khoản AVANTA đã đăng nhập (đã duyệt, đang hoạt động) đều vào được eWork mặc định.
    Phạm vi dữ liệu tính theo vai trò ở sso(); Quản trị hệ thống thật vẫn chỉ Admin (API /api/auth)."""
    return bool(user)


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
    if os.path.basename(path) == "mock.js":  # bản demo đã bỏ: eWork chỉ dùng dữ liệu thật
        return None
    return path


def content_type(path):
    ext = os.path.splitext(path)[1].lower()
    return MIME.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"


def page(path, user):
    """Đọc file; riêng index.html: chèn thông tin đăng nhập + lớp nối ngay sau tai-khoan.js."""
    with open(path, "rb") as f:
        data = f.read()
    if os.path.basename(path) in ("nhat-ky.html", "khach-hang.html"):
        # Hai trang nhúng này tự theo chế độ tối của trình duyệt (light-dark) — ép giao diện sáng
        # cho khớp eWork, kể cả khi đóng gói lại từ repo gốc.
        html = data.decode("utf-8")
        if 'data-theme="light"' not in html:
            html = re.sub(r"<html(?=[\s>])", '<html data-theme="light"', html, count=1)
        html = html.replace("@media(prefers-color-scheme:dark){tr.grp td{color:#b9c4e4}}", "")
        html = html.replace("@media(prefers-color-scheme:dark){.gh{color:#b9c4e4}}", "")
        if os.path.basename(path) == "khach-hang.html":
            # Chèn SSO ngay vào tài liệu khung (trước mọi script khác) để khung tự biết
            # vai trò/tên NV đăng nhập AVANTA, không phụ thuộc property của cửa sổ cha.
            info = sso(user)
            js = json.dumps(info, ensure_ascii=False).replace("<", "\\u003c")
            cls = "document.documentElement.classList.add('sso-nv');" if info.get("vt") == "nv" else ""
            script = f"<script>window.EWORK_SSO={js};{cls}</script>"
            html = re.sub(r"<head[^>]*>", lambda m: m.group(0) + script, html, count=1)
        return html.encode("utf-8")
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


BH_CSV = os.path.join(HERE, "data", "ework_bh.csv")
BH_META = os.path.join(HERE, "data", "ework_bh.meta.json")
BH_FALLBACK_ID = "1nU2pKC4wl86IbQYB8YD4t6jYu5mKKoKRVQaWBIL5BGo"


def bh_link_id():
    """Mã sheet BÁN HÀNG: cấu hình ework_bh_link trong .local_config.json nếu có,
    ngược lại link BH_SHEET đóng gói trong ban-hang.js, cuối cùng mã mặc định."""
    link = ""
    try:
        with open(os.path.join(HERE, ".local_config.json"), encoding="utf-8") as f:
            link = str((json.load(f) or {}).get("ework_bh_link") or "")
    except (OSError, ValueError):
        pass
    if not link:
        try:
            with open(os.path.join(EWORK_DIR, "lam-viec-apps", "ban-hang.js"), encoding="utf-8") as f:
                m = re.search(r"BH_SHEET='([^']+)'", f.read(4096))
            link = m.group(1) if m else ""
        except OSError:
            pass
    m = re.search(r"/spreadsheets/d/([\w-]+)", link or "")
    return m.group(1) if m else BH_FALLBACK_ID


def bh_refresh(ssl_ctx=None):
    """Tải lại sheet BÁN HÀNG (CSV) vào cache data/ework_bh.csv + meta ngày lấy."""
    fid = bh_link_id()
    text = drive(fid, "csv", ssl_ctx)["resource"]["text"]
    if not text or "\n" not in text:
        raise EworkError(502, "Sheet BÁN HÀNG trống hoặc không phải bảng tính.")
    meta = {"link": f"https://docs.google.com/spreadsheets/d/{fid}/edit",
            "ngay": time.strftime("%Y-%m-%d"), "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "dong": max(0, len(text.splitlines()) - 1)}
    os.makedirs(os.path.dirname(BH_CSV), exist_ok=True)
    tmp = BH_CSV + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, BH_CSV)
    tmp = BH_META + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False)
    os.replace(tmp, BH_META)
    return meta


_BH_MEM = {}


def bh_cache():
    """Cache bán hàng gần nhất {csv, ngay, fetched_at, dong, link} hoặc None.

    Đọc file CSV ~7 MB mỗi request rất tốn; giữ bản trong RAM theo
    (đường dẫn, mtime_ns, size) của cả CSV lẫn meta, chỉ đọc lại khi file đổi
    (bh_refresh ghi file mới sẽ làm mtime/size thay đổi)."""
    try:
        st_csv = os.stat(BH_CSV)
        st_meta = os.stat(BH_META)
    except OSError:
        return None
    key = (os.path.abspath(BH_CSV), st_csv.st_mtime_ns, st_csv.st_size,
           os.path.abspath(BH_META), st_meta.st_mtime_ns, st_meta.st_size)
    hit = _BH_MEM.get("kq")
    if hit is not None and _BH_MEM.get("key") == key:
        return hit
    try:
        with open(BH_META, encoding="utf-8") as f:
            meta = json.load(f)
        with open(BH_CSV, encoding="utf-8-sig") as f:
            text = f.read()
    except (OSError, ValueError):
        return None
    if not text:
        return None
    kq = {**meta, "csv": text}
    _BH_MEM.update(key=key, kq=kq)
    return kq


def bh_filter_csv(text, employees):
    """Return sales CSV rows assigned to employee names; preserve header and other rows."""
    rows = []
    row, cell, quoted = [], "", False
    for i, ch in enumerate(text):
        if quoted:
            if ch == '"':
                if i + 1 < len(text) and text[i + 1] == '"':
                    cell += '"'
                else:
                    quoted = False
            else:
                cell += ch
        elif ch == '"':
            quoted = True
        elif ch == ',':
            row.append(cell); cell = ""
        elif ch in "\r\n":
            row.append(cell); rows.append(row); row, cell = [], ""
        else:
            cell += ch
    if cell or row:
        row.append(cell); rows.append(row)
    fold = lambda s: " ".join(str(s or "").casefold().split())
    import unicodedata
    def norm(value):
        return "".join(c for c in unicodedata.normalize("NFD", fold(value)) if not unicodedata.combining(c)).replace("đ", "d")
    def header_name(value):
        value = norm(value)
        return "ten khach hang" in value or "khach hang" in value
    header = next((i for i, r in enumerate(rows) if any(header_name(x) for x in r)
                   and any("nhân viên" in fold(x) for x in r)), -1)
    if header < 0:
        raise EworkError(503, "Sheet bán hàng thiếu cột Tên khách hàng hoặc Nhân viên.")
    nv_col = next(i for i, x in enumerate(rows[header]) if "nhan vien" in norm(x))
    allowed = {fold(n) for n in employees if fold(n)}
    kept = rows[:header + 1] + [r for r in rows[header + 1:]
                                 if nv_col < len(r) and fold(r[nv_col]) in allowed]
    import csv
    from io import StringIO
    out = StringIO(newline="")
    csv.writer(out, lineterminator="\n").writerows(kept)
    return out.getvalue()


def bh_updater(ssl_ctx=None):
    """Luồng nền: đồng bộ sheet BÁN HÀNG vào cache mỗi EWORK_BH_INTERVAL phút (mặc định 30)."""
    if ssl_ctx is None:
        try:
            import vimda_scraper as _v
            ssl_ctx = getattr(_v, "SSL_CTX", None)
        except Exception:
            ssl_ctx = None
    try:
        chu_ky = max(1, int(os.environ.get("EWORK_BH_INTERVAL", "30")))
    except ValueError:
        chu_ky = 30
    while True:
        try:
            bh_refresh(ssl_ctx)
        except Exception as e:
            print(f"Đồng bộ dữ liệu bán hàng eWork lỗi: {e}", file=sys.stderr, flush=True)
        time.sleep(chu_ky * 60)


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
