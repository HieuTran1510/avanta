"""Lớp HTTP: routing, xác thực local, proxy Phòng CSS. Không chứa logic nghiệp vụ."""
import csv, hashlib, hmac, json, os, re, secrets, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
import io
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler
import vimda_scraper as v
import tra_kq_ai_local
import contract
from settings import (LOCAL_ADMIN, LOCAL_EMAIL, LOCAL_PASSWORD, LOCAL_SESSION, LOCAL_CONFIG, HERE, HOST,
                       CSS_ROOT, CSS_API_PORT, CSS_BACKEND_URL, CSS_API_PREFIXES, PAGE, DETAIL_PREFIX, SCRIPT_RE,
                       NHATKY_SCRIPT_URL, NHATKY_PROXY_SECRET, NHATKY_USER_MAP,
                       local_store, ticket_store, sales_work_store, crm_store, sales_work_lock, crm_lock,
                      CRM_BANGS, PAGE_FILE)
from local_data import (read_google_tab, local_user, build_local_sales_work, crm_thuc_hien, normalize_sales_key)
from vimda_service import (fetch, detail, search, latest, run_update, index_info)
import ework_service


def _local_users():
    """Bản local chỉ có danh sách người dùng trong .local_auth.json."""
    d = local_store.load()
    ds = d.get("tai_khoan_ds")
    if not isinstance(ds, list) or not ds:
        base = dict(local_user())
        base.update(d.get("tai_khoan", {}) or {})
        ds = [base]
    return [x for x in ds if isinstance(x, dict)]


def _save_local_users(ds):
    d = local_store.load()
    d["tai_khoan_ds"] = ds
    local_store.save(d)


PUBLIC_PREFIXES = ("/dang-nhap", "/api/auth", "/api/css-context", "/static/",
                   "/tai-khoan.js", "/tro-ly.js", "/manifest.webmanifest", "/sw.js",
                   "/favicon.ico", "/apps-script.gs")


def _signed_in(headers):
    """Cookie local là token tiến trình (admin) hoặc id người dùng đã được duyệt."""
    cookie = SimpleCookie(headers.get("Cookie", "")).get("mc_local")
    if not cookie:
        return False
    value = cookie.value
    if hmac.compare_digest(value, LOCAL_SESSION):
        return True
    return any(str(x.get("id")) == value and x.get("trang_thai") == "hoat_dong"
               for x in _local_users())


_KH_TAI_CACHE = {}
_KH_TAI_TTL = 120


def _kh_cache_get(ma):
    ent = _KH_TAI_CACHE.get(str(ma))
    if not ent:
        return None
    t, val = ent
    if time.time() - t > _KH_TAI_TTL:
        _KH_TAI_CACHE.pop(str(ma), None)
        return None
    return val


def _kh_cache_put(ma, val):
    _KH_TAI_CACHE[str(ma)] = (time.time(), val)


def _kh_cache_clear():
    _KH_TAI_CACHE.clear()


class Handler(BaseHTTPRequestHandler):
    def send(self, code, body, ctype="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        try:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass  # trình duyệt đã đóng/tải lại trang

    def nhatky_sheet_proxy(self):
        """Proxy chỉ chấp nhận function allowlist và phiên AVANTA; bí mật ở server."""
        if not NHATKY_SCRIPT_URL or not SCRIPT_RE.match(NHATKY_SCRIPT_URL):
            return self.send(503, {"ok": False, "error": "Chưa cấu hình kết nối Apps Script cho Nhật ký."})
        origin = self.headers.get("Origin")
        expected_origin = f"{'https' if self.headers.get('X-Forwarded-Proto', '').split(',', 1)[0].strip().lower() == 'https' else 'http'}://{self.headers.get('Host', '')}"
        if not origin or origin.rstrip('/') != expected_origin.rstrip('/'):
            return self.send(403, {"ok": False, "error": "Ngu?n y?u c?u kh?ng h?p l?."})
        cookie = SimpleCookie(self.headers.get("Cookie", "")).get("mc_local")
        value = cookie.value if cookie else ""
        if not value:
            return self.send(401, {"ok": False, "error": "Phiên AVANTA đã hết. Vui lòng đăng nhập lại."})
        if not LOCAL_ADMIN:
            return self.send(503, {"ok": False, "error": "SSO Nhật ký chưa hỗ trợ xác thực AVANTA trên môi trường deploy này."})
        forwarded_proto = self.headers.get("X-Forwarded-Proto", "").split(",", 1)[0].strip().lower()
        is_secure = self.headers.get("X-Forwarded-Proto", "").strip() and forwarded_proto == "https"
        if HOST != "127.0.0.1" and not is_secure:
            return self.send(503, {"ok": False, "error": "SSO Nhật ký chỉ khả dụng qua HTTPS hoặc localhost."})
        if LOCAL_ADMIN and HOST == "127.0.0.1" and hmac.compare_digest(value, LOCAL_SESSION):
            current = {**local_user(), "id": "local-admin", "ten": "Admin Local", "email": LOCAL_EMAIL,
                       "vai_tro": "admin", "trang_thai": "hoat_dong"}
        else:
            current = next((x for x in _local_users() if str(x.get("id")) == value and x.get("trang_thai") == "hoat_dong"), None)
        if not current:
            return self.send(401, {"ok": False, "error": "Phiên AVANTA không hợp lệ."})
        if str(current.get("vai_tro", "")) not in ("admin", "quan_ly", "nhan_vien") and not current.get("quan_tri"):
            return self.send(403, {"ok": False, "error": "Tài khoản AVANTA không có quyền sử dụng Nhật ký."})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            fn, args = body.get("fn"), body.get("args", [])
            allowed = {"taiDuLieu", "goiYMa", "luu", "capNhatTrangThai", "xoa", "khoiPhuc",
                       "ctTai", "ctLuu", "ctDuyet", "ctTraLai", "ctXoa", "ctBaoCao", "khTai", "khLuu",
                       "donTai", "donLuu", "donXoa"}
            if fn not in allowed or not isinstance(args, list) or len(args) > 10:
                return self.send(400, {"ok": False, "error": "Yêu cầu Apps Script không hợp lệ."})
            if fn == "ctLuu" and (not isinstance(args[0], dict) or not isinstance(args[1], bool)):
                return self.send(400, {"ok": False, "error": "Dữ liệu tờ trình không hợp lệ."})
            if fn in ("ctDuyet", "ctXoa") and not isinstance(args[0], str):
                return self.send(400, {"ok": False, "error": "Mã tờ trình không hợp lệ."})
            if fn == "ctTraLai" and any(not isinstance(x, str) for x in args):
                return self.send(400, {"ok": False, "error": "Thông tin trả lại không hợp lệ."})
            if fn == "ctBaoCao" and (not isinstance(args[0], str) or not isinstance(args[1], str) or not isinstance(args[2], dict)):
                return self.send(400, {"ok": False, "error": "Báo cáo công tác không hợp lệ."})
            if fn == "donTai" and (len(args) != 1 or args[0] not in ("bg", "ts", "hd")):
                return self.send(400, {"ok": False, "error": "Loại đơn không hợp lệ."})
            if fn == "donLuu" and (len(args) != 2 or args[0] not in ("bg", "ts", "hd") or not isinstance(args[1], dict)):
                return self.send(400, {"ok": False, "error": "Dữ liệu đơn không hợp lệ."})
            if fn == "donXoa" and (len(args) != 2 or args[0] not in ("bg", "ts", "hd") or not isinstance(args[1], str)):
                return self.send(400, {"ok": False, "error": "Xóa đơn không hợp lệ."})
            limits = {"taiDuLieu": 0, "goiYMa": 3, "luu": 1, "capNhatTrangThai": 3, "xoa": 1,
                      "khoiPhuc": 1, "ctTai": 0, "ctLuu": 2, "ctDuyet": 1, "ctTraLai": 2,
                      "ctXoa": 1, "ctBaoCao": 3, "khTai": 0, "khLuu": 5, "donTai": 1, "donLuu": 2, "donXoa": 2}
            if len(args) != limits[fn]:
                return self.send(400, {"ok": False, "error": "Số tham số yêu cầu không hợp lệ."})
            try:
                mapping = json.loads(NHATKY_USER_MAP or "{}")
            except ValueError:
                return self.send(503, {"ok": False, "error": "Cấu hình ánh xạ người dùng Nhật ký không hợp lệ."})
            if not isinstance(mapping, dict):
                return self.send(503, {"ok": False, "error": "Cấu hình ánh xạ người dùng Nhật ký không hợp lệ."})
            key = str(current.get("id", ""))
            email = str(current.get("email", "")).strip().lower()
            ma_nv = mapping.get(key) or mapping.get(email)
            if not ma_nv and LOCAL_ADMIN and HOST == "127.0.0.1" and value == "1":
                ma_nv = mapping.get("admin@local.test") or mapping.get("local-admin")
            if not ma_nv:
                return self.send(403, {"ok": False, "error": "Tài khoản AVANTA chưa được gán Mã nhân viên Nhật ký."})
            # Resolve AVANTA identity server-side; no browser-supplied Apps Script token is trusted.
            # Local testing may call the legacy Apps Script API directly through the
            # server-side proxy; production must use the authenticated SSO bridge.
            if LOCAL_ADMIN and HOST == "127.0.0.1" and not NHATKY_PROXY_SECRET:
                envelope = {"fn": fn, "args": args}
            else:
                if not NHATKY_PROXY_SECRET:
                    return self.send(503, {"ok": False, "error": "Chưa cấu hình secret kết nối Apps Script."})
                envelope = {"fn": "avantaCall", "args": [NHATKY_PROXY_SECRET, str(ma_nv), fn, args]}
            if fn == "khTai":
                cached = _kh_cache_get(ma_nv)
                if cached is not None:
                    return self.send(200, cached)
            req = urllib.request.Request(NHATKY_SCRIPT_URL, data=json.dumps(envelope, ensure_ascii=False).encode(),
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=60, context=v.SSL_CTX) as response:
                result = json.loads(response.read().decode("utf-8", "replace"))
            if result.get("ok"):
                if fn == "khTai":
                    _kh_cache_put(ma_nv, result)
                elif fn == "khLuu":
                    _kh_cache_clear()
            self.send(200 if result.get("ok") else 502, result)
        except urllib.error.HTTPError as error:
            detail = error.read(1000).decode("utf-8", "replace").strip()
            self.send(502, {"ok": False, "error": f"Apps Script trả HTTP {error.code}" + (f": {detail}" if detail else "")})
        except (ValueError, TypeError, urllib.error.URLError) as error:
            self.send(502, {"ok": False, "error": f"Không kết nối được Apps Script: {error}"})
        except Exception as error:
            self.send(502, {"ok": False, "error": f"Lỗi proxy Nhật ký: {error}"})

    def hide_sales_sidebar(self, page):
        # Remove page-local/previously injected sidebars before adding shared navigation.
        page = re.sub(rb'<aside\b(?=[^>]*class="[^"]*(?:side|dashboard-sidebar|avanta-dashboard-sidebar)[^"]*")[^>]*>.*?</aside>', b"", page, flags=re.S)
        page = re.sub(rb'html body\{padding-left:\d+px!important\}', b'html body{padding-left:280px!important}', page)
        page = page.replace(b"html body .app-sidebar{display:flex!important}", b"html body .app-sidebar{display:none!important}")
        dashboard = open(PAGE_FILE["dashboard_kinh_doanh.html"], "rb").read().decode("utf-8")
        sidebar = re.search(r'<aside class="side">.*?</aside>', dashboard, re.S)
        if not sidebar:
            return page
        markup = sidebar.group(0).replace('class="side"', 'class="avanta-dashboard-sidebar"')
        page_path = urllib.parse.urlparse(self.path).path
        if page_path != "/dashboard-kinh-doanh":
            markup = markup.replace('href="#overview"', 'href="/dashboard-kinh-doanh#overview"')
        if page_path == "/tong-quan":
            markup = markup.replace('href="/tong-quan"', 'class="active" href="/tong-quan"', 1)
        elif page_path in ("/index.html", "/tra-cuu"):
            markup = markup.replace('href="/index.html"', 'class="active" href="/index.html"', 1)
        group = "customer" if page_path == "/dashboard-khach-hang" else "contracts" if page_path.startswith("/hop-dong-app/") else "tender" if page_path in ("/goi-thau", "/bao-gia", "/co-so-y-te", "/trung-thau", "/duong-huyet", "/so-sanh", "/so-sanh-duong-huyet") else ""
        if group:
            markup = markup.replace(f'id="{group}-subnav" hidden', f'id="{group}-subnav"')
            markup = markup.replace(f'aria-controls="{group}-subnav">', f'aria-controls="{group}-subnav" aria-expanded="true">')
        markup = markup.replace('href="/goi-thau?from=dashboard"', 'href="/goi-thau?from=dashboard"')
        markup = markup.replace('href="/co-so-y-te?from=dashboard"', 'href="/co-so-y-te?from=dashboard"')
        markup = markup.replace('href="/bao-gia?from=dashboard"', 'href="/bao-gia?from=dashboard"')
        markup = markup.replace('href="/trung-thau?from=dashboard"', 'href="/trung-thau?from=dashboard"')
        if page_path == "/dashboard-khach-hang":
            markup = markup.replace('href="/dashboard-khach-hang#customer-info"', 'href="#customer-info"')
            markup = markup.replace('href="/dashboard-khach-hang#targets"', 'href="#targets"')
            markup = markup.replace('href="/dashboard-khach-hang#tenders"', 'href="#tenders"')
            markup = markup.replace('href="/dashboard-khach-hang#worklog"', 'href="#worklog"')
            markup = markup.replace('href="/dashboard-khach-hang#rating"', 'href="#rating"')
        style = (b'<style>.avanta-dashboard-sidebar{position:fixed;z-index:11000;inset:0 auto 0 0;width:280px;height:100vh;overflow:auto;box-sizing:border-box;background:#fff;color:#111827;padding:24px 12px;font:14px "Be Vietnam Pro",system-ui,sans-serif;border-right:1px solid #e5e7eb}.avanta-dashboard-sidebar .brand{font-size:22px;font-weight:700;padding:0 12px 18px;color:#111827}.avanta-dashboard-sidebar .brand img{display:block;width:200px;max-width:100%;height:58px;object-fit:contain;margin:0 auto}.avanta-dashboard-sidebar nav{display:grid;gap:3px}.avanta-dashboard-sidebar nav>a,.avanta-dashboard-sidebar .nav-parent{display:flex;align-items:center;gap:11px;height:42px;min-height:42px;box-sizing:border-box;padding:8px 12px;border:0;border-radius:9px;background:transparent;color:#111827;text-decoration:none;font:600 15px/1.35 "Be Vietnam Pro",system-ui,sans-serif;text-align:left;letter-spacing:normal;box-shadow:none!important;transform:none!important;appearance:none}.avanta-dashboard-sidebar nav>a:hover,.avanta-dashboard-sidebar .nav-parent:hover,.avanta-dashboard-sidebar .nav-parent[aria-expanded="true"]{background:#f1f5f9}.avanta-dashboard-sidebar svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.avanta-dashboard-sidebar .nav-parent{width:100%;cursor:pointer}.avanta-dashboard-sidebar .chevron{width:14px;height:14px;margin-left:auto}.avanta-dashboard-sidebar .subnav{display:grid;gap:3px;margin:2px 0 5px 22px;padding-left:11px;border-left:1px solid #d1d5db}.avanta-dashboard-sidebar .subnav[hidden]{display:none}.avanta-dashboard-sidebar .subnav a{display:block;height:36px;box-sizing:border-box;padding:8px 9px;color:#1f2937;text-decoration:none;font:500 13px/1.35 "Be Vietnam Pro",system-ui,sans-serif}.avanta-dashboard-sidebar .subnav a:hover{background:#f1f5f9}.avanta-dashboard-sidebar a.active{background:#e5e7eb;color:#111827;font-weight:500}.avanta-dashboard-sidebar nav>a,.avanta-dashboard-sidebar .nav-parent{font-family:"Be Vietnam Pro",system-ui,sans-serif!important;font-size:15px!important;font-weight:600!important;line-height:1.35!important;letter-spacing:normal!important}@media(max-width:700px){.avanta-dashboard-sidebar{width:220px}}body{padding-left:280px!important}.app{grid-template-columns:minmax(0,1fr)!important}@media(max-width:760px){html body{padding-left:220px!important}body{padding-left:220px!important}}.target-table{table-layout:fixed;width:100%}.target-table th:nth-child(1){width:6%}.target-table th:nth-child(2){width:16%}.target-table th:nth-child(3){width:22%}.target-table th:nth-child(4){width:18%}.target-table th:nth-child(5){width:19%}.target-table th:nth-child(6){width:19%}.target-table th:nth-child(5),.target-table th:nth-child(6){text-align:center!important;text-indent:0!important;padding-left:0!important;padding-right:0!important}.target-table td:nth-child(5),.target-table td:nth-child(6){text-align:center!important}.target-table td.center .actual-badge{display:flex;width:72px;min-width:72px;margin-inline:auto;justify-content:center;text-align:center}.target-table td.center .expectation{display:block;position:relative;width:176px;max-width:100%;height:23px;margin-inline:auto;overflow:hidden;border-radius:999px;background:#e8edf4;color:#16478f;font-size:10px;font-weight:600;line-height:23px;text-align:center;white-space:nowrap}.target-table td.center .expectation::before{content:"";position:absolute;inset:0 auto 0 0;width:var(--progress,0%);border-radius:inherit;background:#fecaca}.target-table td.center .expectation.progress::before{background:#bfdbfe}.target-table td.center .expectation.complete::before{background:#a7f3d0}.target-table td.center .expectation span{position:relative;z-index:1}.target-toggle{display:block;margin-left:auto;padding:5px 11px;border:1px solid #ffffff88;border-radius:7px;background:#fff;color:#1268bd;font:inherit;font-size:12px;font-weight:600;cursor:pointer}.target-toggle[hidden]{display:none}</style>')
        if page_path.startswith("/hop-dong-app/"):
            style = b'<link rel="stylesheet" href="/hop-dong-app/static/shared-sidebar.css">'
        if b"</head>" in page:
            page = page.replace(b"</head>", style + b"</head>", 1)
        else:
            page = style + page
        if page_path in ("/trung-thau", "/duong-huyet", "/so-sanh", "/so-sanh-duong-huyet"):
            page = page.replace(
                b"</head>",
                b"<style>@media(min-width:761px){html body{padding-left:280px!important}}.wrap{width:auto!important;max-width:none!important;margin:0!important;padding:24px 24px 64px!important;box-sizing:border-box}.layout{width:100%;max-width:none!important}.layout>main{min-width:0}</style></head>",
                1,
            )
        sidebar_script = (b'<script src="/hop-dong-app/static/shared-sidebar.js" defer></script>'
                         if page_path.startswith("/hop-dong-app/") else
                         b'<script>document.querySelectorAll(".avanta-dashboard-sidebar .nav-parent").forEach(b=>b.addEventListener("click",()=>{const m=document.getElementById(b.getAttribute("aria-controls")),o=b.getAttribute("aria-expanded")!=="true";b.setAttribute("aria-expanded",String(o));m.hidden=!o}));</script>')
        if b"<body>" in page:
            page = page.replace(b"<body>", b"<body>" + markup.encode("utf-8") + sidebar_script, 1)
        else:
            page = markup.encode("utf-8") + sidebar_script + page
        return page

    def _ework_user(self):
        """Người đang đăng nhập AVANTA (cookie mc_local) – None nếu chưa đăng nhập."""
        session = SimpleCookie(self.headers.get("Cookie", "")).get("mc_local")
        value = session.value if session else ""
        if not value:
            return None
        if LOCAL_ADMIN and HOST == "127.0.0.1" and hmac.compare_digest(value, LOCAL_SESSION):
            return {**local_user(), "vai_tro": "admin"}
        return next((x for x in _local_users() if str(x.get("id")) == value and x.get("trang_thai") == "hoat_dong"), None)

    def _ework_send(self, code, body, ctype, etag=None, cache_control=None):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        try:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", cache_control or "no-cache")
            if etag:
                self.send_header("ETag", etag)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Robots-Tag", "noindex, nofollow")
            self.send_header("Referrer-Policy", "same-origin")
            self.end_headers()
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def serve_ework(self, u, p):
        """ADC eWork: /ework/ (trang + file tĩnh), GET /api/ework/drive, POST /api/ework/ai. Bắt buộc đăng nhập."""
        user = self._ework_user()
        is_api = u.path.startswith("/api/ework/")
        if user is None:
            if is_api:
                return self._ework_send(401, {"loi": "Chưa đăng nhập."}, "application/json; charset=utf-8")
            self.send_response(302)
            self.send_header("Location", "/dang-nhap?tiep=" + urllib.parse.quote("/ework/"))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if not ework_service.allowed(user):
            if not is_api and self.command == "GET":
                # Vào thẳng bằng trình duyệt: đưa về giao diện đăng nhập kèm thông báo
                # (trang đăng nhập tự đăng xuất phiên cũ để khỏi lặp vòng), thay vì hiện JSON thô.
                self.send_response(302)
                self.send_header("Location", "/dang-nhap?chua-co-quyen-ework=1")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            return self._ework_send(403, {"loi": "Tài khoản chưa được cấp quyền ADC eWork trong Quản trị AVANTA."},
                                    "application/json; charset=utf-8")
        try:
            if u.path == "/api/ework/bh" and self.command == "GET":
                is_all = user.get("vai_tro") in ("admin", "quan_ly") or user.get("quan_tri")
                names = [] if is_all else [x for x in (user.get("kq_nv"), user.get("cv_nv")) if x]
                try:
                    st = os.stat(ework_service.BH_CSV)
                    bh_ver = f"{st.st_mtime_ns}:{st.st_size}"
                except OSError:
                    bh_ver = ""
                bh_etag = '"' + hashlib.sha256(f"{'all' if is_all else 'emp:' + ','.join(names)}|{bh_ver}".encode()).hexdigest()[:32] + '"'
                bh_cache_ctl = "private, max-age=0, must-revalidate"
                if bh_ver and bh_etag in (self.headers.get("If-None-Match", "") or ""):
                    return self._ework_send(304, b"", "application/json; charset=utf-8", etag=bh_etag, cache_control=bh_cache_ctl)
                kq = ework_service.bh_cache()
                if not kq:
                    try:
                        ework_service.bh_refresh(getattr(v, "SSL_CTX", None))
                        kq = ework_service.bh_cache()
                    except Exception:
                        kq = None
                if not kq:
                    return self._ework_send(503, {"loi": "Chưa lấy được dữ liệu bán hàng từ Sheet BÁN HÀNG."}, "application/json; charset=utf-8")
                if not is_all:
                    kq = {**kq, "csv": ework_service.bh_filter_csv(kq["csv"], names or ())}
                return self._ework_send(200, kq, "application/json; charset=utf-8", etag=bh_etag, cache_control=bh_cache_ctl)
            if u.path == "/api/ework/drive" and self.command == "GET":
                kq = ework_service.drive(p.get("id", ""), p.get("kieu", ""), getattr(v, "SSL_CTX", None))
                return self._ework_send(200, kq, "application/json; charset=utf-8")
            if u.path == "/api/ework/ai" and self.command == "POST":
                n = int(self.headers.get("Content-Length", "0") or 0)
                if n <= 0 or n > ework_service.AI_MAX_BODY:
                    return self._ework_send(413, {"loi": "Dữ liệu gửi AI trống hoặc quá lớn (tối đa 16 MB)."}, "application/json; charset=utf-8")
                try:
                    body = json.loads(self.rfile.read(n))
                except ValueError:
                    return self._ework_send(400, {"loi": "Dữ liệu gửi lên không hợp lệ."}, "application/json; charset=utf-8")
                return self._ework_send(200, {"ket_qua": ework_service.ai(body)}, "application/json; charset=utf-8")
            if is_api or self.command != "GET":
                return self._ework_send(404, {"loi": "Không tìm thấy."}, "application/json; charset=utf-8")
            if u.path == "/ework":
                self.send_response(301)
                self.send_header("Location", "/ework/")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            path = ework_service.resolve(u.path[len("/ework/"):])
            if not path:
                return self._ework_send(404, "Không tìm thấy".encode(), "text/plain; charset=utf-8")
            return self._ework_send(200, ework_service.page(path, user), ework_service.content_type(path))
        except ework_service.EworkError as e:
            return self._ework_send(e.code, {"loi": e.msg}, "application/json; charset=utf-8")

    def serve_sales_dashboard(self):
        cookies = SimpleCookie(self.headers.get("Cookie", ""))
        session = cookies.get("mc_local")
        user = None
        if session:
            value = session.value
            if LOCAL_ADMIN and HOST == "127.0.0.1" and hmac.compare_digest(value, LOCAL_SESSION):
                user = {**local_user(), "vai_tro": "admin"}
            else:
                user = next((x for x in _local_users() if str(x.get("id")) == value and x.get("trang_thai") == "hoat_dong"), None)
        if not user:
            self.send_response(302)
            self.send_header("Location", "/dang-nhap")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        page = open(PAGE_FILE["dashboard_kinh_doanh.html"], "rb").read()
        self.send(200, page, "text/html; charset=utf-8")

    def serve_css_frontend(self, path):
        # In local mode Vite serves the existing React module UI; the user still enters via TRA.
        # Keep the URL on the TRA origin so CSS API requests and session cookies stay same-origin.
        try:
            req = urllib.request.Request(f"{CSS_BACKEND_URL}{self.path}",
                                         headers={"Accept": self.headers.get("Accept", "text/html")})
            with urllib.request.urlopen(req, timeout=30) as response:
                payload = response.read()
                self.send(response.status, payload, response.headers.get("Content-Type", "text/html; charset=utf-8"))
        except urllib.error.HTTPError as error:
            self.send(error.code, error.read(), error.headers.get("Content-Type", "text/plain; charset=utf-8"))
        except Exception as error:
            self.send(503, f"Không mở được phân hệ CSS: {error}. Kiểm tra Node.js và thư mục CSS/node_modules.", "text/plain; charset=utf-8")

    def proxy_css_api(self):
        path = urllib.parse.urlparse(self.path).path
        if not any(path == prefix or path.startswith(prefix + "/") for prefix in CSS_API_PREFIXES):
            return False
        try:
            body = self.rfile.read(int(self.headers.get("Content-Length", "0"))) if self.command not in ("GET", "HEAD") else None
            req = urllib.request.Request(f"{CSS_BACKEND_URL}{self.path}", data=body,
                                         headers={"Content-Type": self.headers.get("Content-Type", "application/json")},
                                         method=self.command)
            with urllib.request.urlopen(req, timeout=180) as response:
                payload = response.read()
                self.send(response.status, payload, response.headers.get("Content-Type", "application/json; charset=utf-8"))
        except urllib.error.HTTPError as error:
            payload = error.read()
            self.send(error.code, payload, error.headers.get("Content-Type", "application/json; charset=utf-8"))
        except Exception as error:
            self.send(503, {"error": f"Dịch vụ Phòng CSS chưa sẵn sàng: {error}"})
        return True

    def _tra_contract_admin(self):
        cookies = SimpleCookie(self.headers.get("Cookie", ""))
        session = cookies.get("mc_local")
        if session and LOCAL_ADMIN and HOST == "127.0.0.1" and hmac.compare_digest(session.value, LOCAL_SESSION):
            return True
        return self._contract_identity() is not None

    def _contract_identity(self):
        """Map AVANTA login to contract module identity; never trust forwarded client headers."""
        cookies = SimpleCookie(self.headers.get("Cookie", ""))
        session = cookies.get("mc_local")
        value = session.value if session else ""
        if session and LOCAL_ADMIN and HOST == "127.0.0.1" and hmac.compare_digest(value, LOCAL_SESSION):
            user = {**local_user(), "id": "local-admin", "ten": "Admin Local", "vai_tro": "admin"}
        else:
            user = next((x for x in _local_users() if session and str(x.get("id")) == value and x.get("trang_thai") == "hoat_dong"), None)
            if user is None:
                token = SimpleCookie(self.headers.get("Cookie", "")).get("mc_phien")
                try:
                    import base64
                    raw = urllib.parse.unquote(token.value).split(".", 1)[0]
                    raw += "=" * (-len(raw) % 4)
                    data = json.loads(base64.urlsafe_b64decode(raw.encode()).decode())
                    store = local_store.load()
                    user = next((x for x in store.get("tai_khoan_ds", []) if str(x.get("id")) == str(data.get("i"))
                                 and x.get("trang_thai") == "hoat_dong"), None)
                except (ValueError, TypeError, KeyError, json.JSONDecodeError):
                    user = None
        if not user or not (user.get("vai_tro") == "admin" or "hop-dong" in user.get("tabs", [])
                            or user.get("module_roles", {}).get("hop-dong") in ("user", "admin")):
            return None
        return {"id": str(user.get("id", "")), "ten_dang_nhap": str(user.get("email", user.get("ten", "user"))),
                "email": str(user.get("email", "")), "ho_ten": str(user.get("ten", "Người dùng AVANTA")),
                "vai_tro": "quan_ly" if user.get("vai_tro") == "admin" else "nhan_vien",
                "hop_dong_role": "quan_ly" if user.get("vai_tro") == "admin" or user.get("module_roles", {}).get("hop-dong") == "admin" else "nhan_vien",
                "hoat_dong": 1}

    def serve_contract_app(self, request_url):
        identity = self._contract_identity()
        if not identity:
            return self.send(403, {"loi": "Tài khoản chưa được cấp quyền Quản lý hợp đồng trong Quản trị AVANTA."})
        if request_url.path == "/hop-dong-app/dashboard-kinh-doanh" or request_url.path == "/hop-dong-app/dashboard-kinh-doanh/":
            return self.send(200, open(PAGE_FILE["dashboard_kinh_doanh.html"], "rb").read(), "text/html; charset=utf-8")
        if request_url.path.startswith("/hop-dong-app/") and request_url.path.endswith("/"):
            request_url = request_url._replace(path=request_url.path.rstrip("/"))
        root = os.path.join(HERE, "modules", "hop-dong")
        app_file = os.path.join(root, "app.py")
        if not os.path.isfile(app_file):
            return self.send(503, {"loi": "Module quản lý hợp đồng chưa được cài."})
        import importlib.util
        name = "tra_hop_dong_app"
        spec = importlib.util.spec_from_file_location(name, app_file)
        module = importlib.util.module_from_spec(spec)
        sys.modules[name] = module
        old_path = sys.path[:]
        old_env = {key: os.environ.get(key) for key in ("HD_BASE_PATH", "HD_DB")}
        try:
            sys.path.insert(0, root)
            os.environ["HD_BASE_PATH"] = "/hop-dong-app"
            os.environ["HD_DB"] = os.path.join(HERE, "data", "hop_dong.db")
            spec.loader.exec_module(module)
            raw = self.rfile.read(int(self.headers.get("Content-Length", "0"))) if self.command == "POST" else b""
            local_path = request_url.path.removeprefix("/hop-dong-app") or "/"
            if local_path.startswith("/static/") and self.command == "GET":
                static_roots = (os.path.join(root, "public", "static"),
                                os.path.join(HERE, "hop-dong", "public", "static"),
                                os.path.join(HERE, "assets"))
                file_path = next((os.path.realpath(os.path.join(static_root, local_path[8:]))
                                  for static_root in static_roots
                                  if os.path.isfile(os.path.join(static_root, local_path[8:]))
                                  and os.path.realpath(os.path.join(static_root, local_path[8:])).startswith(os.path.realpath(static_root) + os.sep)), None)
                if not file_path:
                    return self.send(404, {"loi": "Không tìm thấy tài nguyên."})
                mime = __import__("mimetypes").guess_type(file_path)[0] or "application/octet-stream"
                return self.send(200, open(file_path, "rb").read(), mime)

            class ForwardHandler:
                def __init__(inner):
                    inner.headers = {key: value for key, value in self.headers.items()}
                    inner.headers["X-AVANTA-Identity"] = json.dumps(identity, ensure_ascii=False)
                    inner.rfile = io.BytesIO(raw)
                    inner.command = self.command
                    inner.path = local_path + (("?" + request_url.query) if request_url.query else "")
                    inner.sent_headers = []
                    inner.status = 200
                    inner.buffer_html = False
                    inner.wfile = None
                def send_response(inner, code, message=None): inner.status = code
                def send_header(inner, key, value): inner.sent_headers.append((key, value))
                def end_headers(inner):
                    content_type = next((v for k, v in inner.sent_headers if k.lower() == "content-type"), "")
                    inner.buffer_html = "text/html" in content_type.lower()
                    if inner.buffer_html:
                        inner.wfile = io.BytesIO()
                        return
                    self.send_response(inner.status)
                    for key, value in inner.sent_headers:
                        if key.lower() not in ("content-length", "server", "date", "connection", "set-cookie"):
                            self.send_header(key, value)
                    self.end_headers()
                    inner.wfile = self.wfile
            forward = ForwardHandler()
            parsed = urllib.parse.urlsplit(forward.path)
            ctx, status = None, 200
            try:
                ctx = module.Ctx(forward, self.command, parsed.path.rstrip("/") or "/", parsed.query)
                result = module.dieu_huong(ctx)
            except module.Loi as error:
                status = error.ma
                if ctx:
                    ctx.db.rollback()
                    result = module.trang(ctx, "Lỗi", f'<div class="the hep"><h1>Chưa thực hiện được</h1><p>{module.e(error.tb)}</p></div>')
                else:
                    return self.send(status, {"loi": error.tb})
            finally:
                if ctx: ctx.db.close()
            module.H.gui(forward, ctx, result, status)
            if forward.buffer_html:
                body = self.hide_sales_sidebar(forward.wfile.getvalue())
                self.send_response(forward.status)
                for key, value in forward.sent_headers:
                    if key.lower() not in ("content-length", "server", "date", "connection", "set-cookie"):
                        self.send_header(key, value)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        except Exception as error:
            return self.send(500, {"loi": f"Module hợp đồng lỗi: {error}"})
        finally:
            sys.path[:] = old_path
            for key, value in old_env.items():
                if value is None: os.environ.pop(key, None)
                else: os.environ[key] = value

    def css_context(self):
        cookies = SimpleCookie(self.headers.get("Cookie", ""))
        session = cookies.get("mc_local")
        current = None
        if session:
            value = session.value
            if LOCAL_ADMIN and HOST == "127.0.0.1" and hmac.compare_digest(value, LOCAL_SESSION):
                current = {**local_user(), "ten": "Admin Local", "vai_tro": "admin", "trang_thai": "hoat_dong"}
            else:
                current = next((x for x in _local_users() if str(x.get("id")) == value and x.get("trang_thai") == "hoat_dong"), None)
                if current is None and value.isdigit() and int(value) == int(local_user()["id"]):
                    current = {**local_user(), "trang_thai": "hoat_dong"}
        if not current: return self.send(401, {"loi": "Chưa đăng nhập TRA."})
        role = current.get("vai_tro", "nhan_vien")
        role_titles = {"admin": "Quản trị hệ thống TRA", "quan_ly": "Quản lý", "nhan_vien": "Nhân viên"}
        user = {
            "id": str(current.get("id", "")), "name": current.get("ten") or current.get("email", ""),
            "username": current.get("email", ""), "role": "director" if role == "admin" else role,
            "roleTitle": role_titles.get(role, role), "department": current.get("department", ""),
            "phone": current.get("sdt", ""), "email": current.get("email", ""),
            "avatar": current.get("avatar", ""), "area": current.get("area", ""),
            "loginTime": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "allowedTabs": ["create_ticket", "bulletins", "dispatch", "dossiers", "sop_mgmt", "records",
                            "staff", "analytics", "chatbot_analytics", "learning", "settings", "excel", "overview"]
        }
        return self.send(200, {"user": user})

    def local_auth(self, u, p):
        action = p.get("action", "")
        cookies = SimpleCookie(self.headers.get("Cookie", ""))
        session = cookies.get("mc_local")
        current = None
        if session:
            value = session.value
            if hmac.compare_digest(value, LOCAL_SESSION):
                current = {**local_user(), "ten": "Admin Local", "vai_tro": "admin", "trang_thai": "hoat_dong", "tabs": list(contract.TABS)}
            else:
                current = next((x for x in _local_users() if str(x.get("id")) == value and x.get("trang_thai") == "hoat_dong"), None)
        signed_in = current is not None
        if action == contract.ND_ACTIONS["tao"] and self.command == "POST":
            try: b = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError): b = {}
            ten = str(b.get("ten", "")).strip()[:contract.ND_LIMITS["ten"]]
            email = str(b.get("email", "")).strip().lower()[:contract.ND_LIMITS["email"]]
            pw = str(b.get("mat_khau", ""))
            if not ten or "@" not in email or len(pw) < 8:
                return self.send(400, {"loi": "Cần tên, email hợp lệ và mật khẩu tối thiểu 8 ký tự."})
            users = _local_users()
            if any(str(x.get("email", "")).lower() == email for x in users):
                return self.send(409, {"loi": "Email này đã tồn tại."})
            roles = {"admin", "quan_ly", "nhan_vien"}
            role = str(b.get("vai_tro", "nhan_vien"))
            if role not in roles or role == "admin": role = "nhan_vien"
            tabs = b.get("tabs", [])
            if not isinstance(tabs, list): tabs = []
            tabs = list(dict.fromkeys(t for t in tabs if t in contract.TABS))
            users.append({**local_user(), "id": secrets.token_hex(4), "ten": ten, "email": email,
                          "sdt": str(b.get("sdt", ""))[:40], "vai_tro": role, "tabs": tabs,
                          "cv_nv": str(b.get("cv_nv", "")).strip()[:100], "trang_thai": "cho_duyet",
                          "ngon_ngu": str(b.get("ngon_ngu", "vi")), "mat_khau_local": pw, "dang_nhap_cuoi": None})
            _save_local_users(users)
            return self.send(200, {"ok": True, "admin": False})
        if action == contract.ND_ACTIONS["luu"] and self.command == "POST":
            if not current:
                return self.send(401, {"loi": "Chưa đăng nhập."})
            if current.get("vai_tro") != "admin" and not current.get("quan_tri"):
                return self.send(403, {"loi": "Chỉ admin mới được thao tác."})
            try: body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError): body = {}
            if not isinstance(body, dict) or not body.get("id"):
                return self.send(400, {"loi": "Thiếu mã người dùng."})
            users = _local_users()
            found = next((x for x in users if str(x.get("id")) == str(body["id"])), None)
            if not found: return self.send(404, {"loi": "Không tìm thấy người dùng."})
            if body.get("vai_tro") in ("admin", "quan_ly", "nhan_vien"):
                found["vai_tro"] = body["vai_tro"]
            for field in ("ten", "email", "sdt", "ngon_ngu", "trang_thai", "tabs", "kq_nv", "cv_nv", "module_roles", "quan_tri"):
                if field in body: found[field] = body[field]
            _save_local_users(users)
            return self.send(200, {"ok": True})
        if action == "dang-nhap" and self.command == "POST":
            try: b = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            except (ValueError, TypeError): b = {}
            email = str(b.get("email", "")).strip().lower()
            found = next((x for x in _local_users() if str(x.get("email", "")).lower() == email), None)
            pw = str(b.get("mat_khau", ""))
            valid = found is not None and hmac.compare_digest(pw, str(found.get("mat_khau_local") or LOCAL_PASSWORD))
            if not valid: return self.send(401, {"loi": "Sai email hoặc mật khẩu."})
            if found.get("trang_thai") == "cho_duyet": return self.send(403, {"loi": "Tài khoản đang chờ admin duyệt."})
            if found.get("trang_thai") != "hoat_dong": return self.send(403, {"loi": "Tài khoản đã bị khóa."})
            self.send_response(200); self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Cache-Control", "no-store")
            self.send_header("Set-Cookie", f"mc_local={found['id']}; Path=/; HttpOnly; SameSite=Lax"); self.end_headers()
            self.wfile.write(json.dumps({"ok": True, "tai_khoan": found}, ensure_ascii=True).encode()); return
        if action == "dang-xuat" and self.command == "POST":
            self.send_response(200); self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Set-Cookie", "mc_local=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"); self.end_headers(); self.wfile.write(b'{"ok":true}'); return
        if action in ("link-doanh-so", "dashboard-sheet-link") and self.command == "POST":
            if not signed_in: return self.send(401, {"loi": "Chưa đăng nhập."})
            if current.get("vai_tro") != "admin" and not current.get("quan_tri"): return self.send(403, {"loi": "Chỉ admin mới được thao tác."})
            try: body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError): body = {}
            link = str(body.get("link", "")).strip()
            if link and not re.match(r"^https://docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]+", link):
                return self.send(400, {"loi": "Link phải là Google Sheets URL hợp lệ."})
            cfg = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: cfg = json.load(f)
            except (OSError, ValueError): pass
            if action == "dashboard-sheet-link" and str(body.get("type", "")) in ("muc-tieu", "doanh-so-thuong-hieu"):
                kind = str(body.get("type", "")); key = "dashboard_muc_tieu" if kind == "muc-tieu" else "doanh_so"
                if not key: return self.send(400, {"loi": "Loại Sheet không hợp lệ."})
                try:
                    parsed = []
                    if link:
                        sid = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)", link).group(1); gid = re.search(r"[?#&]gid=(\d+)", link)
                        source = read_google_tab(sid, "", gid.group(1) if gid else "")
                        fold = lambda x: "".join(c for c in unicodedata.normalize("NFD", str(x).casefold().replace("đ", "d")) if unicodedata.category(c) != "Mn").strip()
                        brand = kind == "doanh-so-thuong-hieu"
                        header = next(i for i, row in enumerate(source[:30]) if any("ma hang" in fold(c) or "ma sp" in fold(c) or "sku" in fold(c) for c in row) and (any("muc tieu" in fold(c) or "chi tieu" in fold(c) for c in row) if not brand else any("thang" in fold(c) for c in row) and any("nam" in fold(c) for c in row) and any("so luong ban" in fold(c) or "so luong" in fold(c) for c in row)))
                        heads = source[header]; col = lambda tests: next(i for i,c in enumerate(heads) if any(t in fold(c) for t in tests)); num = lambda x: re.sub(r"[^\d,.-]", "", str(x or "")).strip()
                        if brand:
                            a,b,c,d=col(("ma hang","ma sp","sku")),col(("thang",)),col(("nam",)),col(("so luong ban","so luong")); amount=next((i for i,v in enumerate(heads) if any(t in fold(v) for t in ("thanh tien","doanh so","gia tri"))),None); maker=next((i for i,v in enumerate(heads) if any(t in fold(v) for t in ("thuong hieu","brand"))),None); customer=next((i for i,v in enumerate(heads) if any(t in fold(v) for t in ("ten khach hang","khach hang"))),None); parsed=[{"ma_hang":str(r[a] if a<len(r) else "").strip(),"thang":num(r[b] if b<len(r) else ""),"nam":num(r[c] if c<len(r) else ""),"so_luong":num(r[d] if d<len(r) else ""),"gia_tri":num(r[amount] if amount is not None and amount<len(r) else ""),"thuong_hieu":str(r[maker] if maker is not None and maker<len(r) else "").strip(),"khach":str(r[customer] if customer is not None and customer<len(r) else "").strip()} for r in source[header+1:]]
                            parsed=[x for x in parsed if x["ma_hang"] and x["nam"]]
                        else:
                            a,b=col(("ma hang","ma sp","sku")),col(("muc tieu","chi tieu")); brand_col=next((i for i,c in enumerate(heads) if any(t in fold(c) for t in ("hang san xuat","nha san xuat","thuong hieu","brand","manufacturer"))),None); parsed=[{"ma":str(r[a] if a<len(r) else "").strip(),"muc_tieu":num(r[b] if b<len(r) else ""),"hang_san_xuat":str(r[brand_col] if brand_col is not None and brand_col<len(r) else "").strip()} for r in source[header+1:]]
                            parsed=[x for x in parsed if x["ma"]]
                        if not parsed: raise ValueError("Sheet chưa có dòng dữ liệu hợp lệ.")
                    if kind == "doanh-so-thuong-hieu":
                        cfg.update(doanh_so_link=link,doanh_so_rows=parsed,doanh_so_luc=time.strftime("%Y-%m-%dT%H:%M:%S") if link else "")
                    else:
                        cfg.update({f"{key}_link":link,f"{key}_rows":parsed,f"{key}_luc":time.strftime("%Y-%m-%dT%H:%M:%S") if link else ""})
                    for suffix in ("loi",): cfg.pop(f"{key}_{suffix}",None)
                except Exception as e: return self.send(400,{"loi":str(e)})
                tmp=LOCAL_CONFIG+".tmp"
                with open(tmp,"w",encoding="utf-8") as f: json.dump(cfg,f,ensure_ascii=False)
                os.replace(tmp,LOCAL_CONFIG)
                return self.send(200,{"ok":True,"so":len(parsed)})
            if not link:
                cfg.update(doanh_so_link="", doanh_so_rows=[], doanh_so_luc=""); cfg.pop("doanh_so_loi", None)
            else:
                try:
                    sid = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)", link).group(1)
                    gid = re.search(r"[?#&]gid=(\d+)", link)
                    source = read_google_tab(sid, "", gid.group(1) if gid else "")
                    fold = lambda x: "".join(c for c in unicodedata.normalize("NFD", str(x).casefold().replace("đ", "d")) if unicodedata.category(c) != "Mn").strip()
                    h = next(i for i, row in enumerate(source[:30]) if any("ma hang" in fold(c) or "ma sp" in fold(c) or "sku" in fold(c) for c in row) and any("thang" in fold(c) for c in row) and any("nam" in fold(c) for c in row) and any("so luong ban" in fold(c) or "so luong" in fold(c) for c in row))
                    heads = source[h]; col = lambda terms: next(i for i, c in enumerate(heads) if any(t in fold(c) for t in terms)); opt = lambda terms: next((i for i,c in enumerate(heads) if any(t in fold(c) for t in terms)), None)
                    code, month, year, qty, customer = col(("ma hang", "ma sp", "sku")), col(("thang",)), col(("nam",)), col(("so luong ban", "so luong")), opt(("ten khach hang", "khach hang")); amount, brand = opt(("thanh tien", "doanh so", "gia tri")), opt(("thuong hieu", "brand"))
                    num = lambda x: re.sub(r"[^\d,.-]", "", str(x or "")).strip()
                    rows = [{"ma_hang": str(r[code] if code < len(r) else "").strip(), "thang": num(r[month] if month < len(r) else ""), "nam": num(r[year] if year < len(r) else ""), "so_luong": num(r[qty] if qty < len(r) else ""), "gia_tri": num(r[amount] if amount is not None and amount < len(r) else ""), "thuong_hieu": str(r[brand] if brand is not None and brand < len(r) else "").strip(), "khach": str(r[customer] if customer is not None and customer < len(r) else "").strip()} for r in source[h+1:]]
                    rows = [r for r in rows if r["ma_hang"] and r["nam"] and not fold(r["ma_hang"]).startswith("tong")]
                    if not rows: raise ValueError('Sheet chưa có giao dịch hợp lệ gồm "Mã hàng", "Tháng", "Năm", "Số lượng bán".')
                    cfg.update(doanh_so_link=link, doanh_so_rows=rows, doanh_so_luc=time.strftime("%Y-%m-%dT%H:%M:%S")); cfg.pop("doanh_so_loi", None)
                except Exception as e: return self.send(400, {"loi": "Không đọc được Sheet doanh số: " + str(e)})
            tmp = LOCAL_CONFIG + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f: json.dump(cfg, f, ensure_ascii=False)
            os.replace(tmp, LOCAL_CONFIG)
            return self.send(200, {"ok": True, "so": len(cfg.get("doanh_so_rows", []))})
        if action == contract.ND_ACTIONS["dat_lai_mat_khau"] and self.command == "POST":
            try: b = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError): b = {}
            pw = str(b.get("mat_khau", ""))
            if len(pw) < 8: return self.send(400, {"loi": "Mật khẩu tối thiểu 8 ký tự."})
            users = _local_users()
            found = next((x for x in users if b.get("token") and x.get("reset_token") == b["token"]), None)
            if not found: return self.send(400, {"loi": "Link đặt lại không hợp lệ hoặc đã hết hạn."})
            found["mat_khau_local"] = pw
            found["reset_token"] = ""
            _save_local_users(users)
            return self.send(200, {"ok": True})
        if not signed_in: return self.send(401, {"loi": "Chưa đăng nhập."})
        if current.get("vai_tro") != "admin" and not current.get("quan_tri") and action in ("ds", "sua", "xoa", "dat-mat-khau", "gui-mat-khau", "khach-nv", "luu-khach-nv", "link-phan-cong", "doanh-so-sheet", "link-doanh-so", "dashboard-sheet", "dashboard-sheet-link"):
            return self.send(403, {"loi": "Chỉ admin mới được truy cập quản trị."})
        if action == "toi":
            current = {**current, "ten_vai_tro": {"admin":"Admin", "quan_ly":"Quản lý", "nhan_vien":"Nhân viên"}.get(current.get("vai_tro"), "Nhân viên"),
                       "tabs": current.get("tabs", []), "module_roles": current.get("module_roles", {})}
            return self.send(200, {"tai_khoan": current, "cho_duyet": 0})
        if action == "ban-hang-nhat-ky" and self.command == "GET":
            rows = local_store.load().get("ban_hang_nhat_ky", [])
            manager = current.get("vai_tro") in ("admin", "quan_ly") or current.get("quan_tri")
            visible = rows if manager else [row for row in rows if str(row.get("nvId")) == str(current.get("id"))]
            return self.send(200, {"nhat_ky": visible})
        if action == "ban-hang-nhat-ky-xoa" and self.command == "POST":
            try: body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError): body = {}
            rows = local_store.load().get("ban_hang_nhat_ky", [])
            target = next((row for row in rows if row.get("id") == str(body.get("id", ""))), None)
            if not target: return self.send(404, {"loi": "Không tìm thấy nhật ký."})
            if str(target.get("nvId")) != str(current.get("id")) and current.get("vai_tro") not in ("admin", "quan_ly"):
                return self.send(403, {"loi": "Không có quyền xóa nhật ký này."})
            data = local_store.load(); data["ban_hang_nhat_ky"] = [row for row in rows if row.get("id") != target.get("id")]; local_store.save(data)
            return self.send(200, {"ok": True})
        if action == "hoi-kq" and self.command == "POST":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length > 160000: return self.send(413, {"loi": "Lịch sử hỏi đáp quá dài. Bấm Mới để bắt đầu cuộc trò chuyện khác."})
                body = json.loads(self.rfile.read(length) or b"{}")
            except (ValueError, TypeError):
                return self.send(400, {"loi": "Yêu cầu hỏi AI không hợp lệ."})
            try:
                return self.send(200, tra_kq_ai_local.answer(HERE, body.get("messages") if isinstance(body, dict) else None))
            except tra_kq_ai_local.AIError as error:
                return self.send(error.status, {"loi": str(error)})
            except Exception:
                return self.send(502, {"loi": "Trợ lý AI local tạm thời gặp lỗi. Kiểm tra kết nối Internet hoặc cấu hình Gemini rồi thử lại."})
        if action == "cong-viec" and self.command == "GET":
            config = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: config = json.load(f)
            except (OSError, ValueError): pass
            with sales_work_lock:
                saved = sales_work_store.load()
                return self.send(200, build_local_sales_work(config, local_store.load(), saved))
        if action == "doanh-so" and self.command == "GET":
            if not signed_in: return self.send(401, {"loi": "Chưa đăng nhập."})
            cfg = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: cfg = json.load(f)
            except (OSError, ValueError): pass
            rows = cfg.get("doanh_so_rows", [])
            try: stale = not cfg.get("doanh_so_luc") or time.time() - time.mktime(time.strptime(cfg["doanh_so_luc"], "%Y-%m-%dT%H:%M:%S")) > 900
            except (KeyError, ValueError, OverflowError): stale = True
            if cfg.get("doanh_so_link") and stale:
                try:
                    sid = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)", cfg["doanh_so_link"]).group(1)
                    gid = re.search(r"[?#&]gid=(\d+)", cfg["doanh_so_link"])
                    source = read_google_tab(sid, "", gid.group(1) if gid else "")
                    fold = lambda x: "".join(c for c in unicodedata.normalize("NFD", str(x).casefold().replace("đ", "d")) if unicodedata.category(c) != "Mn").strip()
                    h = next((i for i,row in enumerate(source[:30]) if any("ma hang" in fold(c) or "ma sp" in fold(c) or "sku" in fold(c) for c in row) and any("thang" in fold(c) for c in row) and any("nam" in fold(c) for c in row) and any("so luong ban" in fold(c) or "so luong" in fold(c) for c in row)), -1)
                    if h >= 0:
                        heads=source[h]; col=lambda ts:next(i for i,c in enumerate(heads) if any(t in fold(c) for t in ts)); opt=lambda ts:next((i for i,c in enumerate(heads) if any(t in fold(c) for t in ts)),None); num=lambda x:re.sub(r"[^\d,.-]","",str(x or "")).strip()
                        code,month,year,qty=col(("ma hang","ma sp","sku")),col(("thang",)),col(("nam",)),col(("so luong ban","so luong")); customer=opt(("ten khach hang","khach hang")); amount=opt(("thanh tien","doanh so","gia tri")); brand=opt(("thuong hieu","brand"))
                        rows=[{"ma_hang":str(r[code] if code<len(r) else "").strip(),"thang":num(r[month] if month<len(r) else ""),"nam":num(r[year] if year<len(r) else ""),"so_luong":num(r[qty] if qty<len(r) else ""),"gia_tri":num(r[amount] if amount is not None and amount<len(r) else ""),"thuong_hieu":str(r[brand] if brand is not None and brand<len(r) else "").strip(),"khach":str(r[customer] if customer is not None and customer<len(r) else "").strip()} for r in source[h+1:]]
                        rows=[r for r in rows if r["ma_hang"] and r["nam"] and not fold(r["ma_hang"]).startswith("tong")]
                        if not rows: raise ValueError('Sheet chưa có giao dịch gồm "Mã hàng", "Tháng", "Năm", "Số lượng bán".')
                        cfg.update(doanh_so_link=link,doanh_so_rows=rows,doanh_so_luc=time.strftime("%Y-%m-%dT%H:%M:%S")); cfg.pop("doanh_so_loi",None)
                        tmp=LOCAL_CONFIG+".tmp"
                        with open(tmp,"w",encoding="utf-8") as f: json.dump(cfg,f,ensure_ascii=False)
                        os.replace(tmp,LOCAL_CONFIG)
                        return self.send(200,{"ok":True,"so":len(rows)})
                    h = next(i for i,row in enumerate(source[:30]) if any("khach hang" in fold(c) or "ten khach" in fold(c) for c in row) and any("doanh so" in fold(c) or "gia tri" in fold(c) for c in row) and any("muc tieu" in fold(c) for c in row))
                    h = next(i for i,row in enumerate(source[:30]) if any("khach hang" in fold(c) or "ten khach" in fold(c) for c in row) and any("doanh so" in fold(c) or "gia tri" in fold(c) for c in row) and any("muc tieu" in fold(c) for c in row))
                    h = next(i for i,row in enumerate(source[:30]) if any("khach hang" in fold(c) or "ten khach" in fold(c) for c in row) and any("doanh so" in fold(c) or "gia tri" in fold(c) for c in row) and any("muc tieu" in fold(c) for c in row))
                    heads = source[h]
                    col = lambda tests: next(i for i, c in enumerate(heads) if any(t in fold(c) for t in tests))
                    a, d, m = col(("khach hang", "ten khach")), col(("doanh so", "gia tri")), col(("muc tieu",))
                    num = lambda x: re.sub(r"[^\d,.-]", "", str(x or "")).strip()
                    rows = [{"khach": str(r[a] if a < len(r) else "").strip(), "doanh_so": num(r[d] if d < len(r) else ""), "muc_tieu": num(r[m] if m < len(r) else "")} for r in source[h+1:]]
                    rows = [r for r in rows if r["khach"] and not fold(r["khach"]).startswith("tong")]
                    cfg.update(doanh_so_rows=rows, doanh_so_luc=time.strftime("%Y-%m-%dT%H:%M:%S")); cfg.pop("doanh_so_loi", None)
                    tmp = LOCAL_CONFIG + ".tmp"
                    with open(tmp, "w", encoding="utf-8") as f: json.dump(cfg, f, ensure_ascii=False)
                    os.replace(tmp, LOCAL_CONFIG)
                except Exception as e:
                    cfg["doanh_so_loi"] = str(e)
            if current.get("vai_tro") not in ("admin", "quan_ly") and not current.get("quan_tri"):
                norm_k = lambda s: " ".join("".join(c for c in unicodedata.normalize("NFD", str(s or "").casefold().replace("đ", "d")) if unicodedata.category(c) != "Mn").split())
                me = norm_k(current.get("ten") or current.get("ho_ten") or "")
                employees = {me, *(norm_k(x) for x in str(current.get("kq_nv", "")).split(",") if norm_k(x))}
                assigned = [x for x in local_store.load().get("khach_nv", []) if isinstance(x, dict) and me and employees.intersection(norm_k(p) for p in str(x.get("nv", "")).split(","))]
                by_name = {norm_k(r.get("khach")): r for r in rows}
                rows = [by_name.get(norm_k(x.get("khach"))) or {"khach": x.get("khach", ""), "doanh_so": "0", "muc_tieu": "0"} for x in assigned]
            return self.send(200, {"rows": rows, "loi": cfg.get("doanh_so_loi", "")})
        if action == "cong-viec":
            if not signed_in: return self.send(401, {"loi": "Chưa đăng nhập."})
            store = local_store.load()
            items = list(store.get("cong_viec", []))
            if self.command == "GET":
                norm_k = lambda s: " ".join("".join(c for c in unicodedata.normalize("NFD", str(s or "").casefold().replace("đ", "d")) if unicodedata.category(c) != "Mn").split())
                me = norm_k(current.get("ten") or current.get("ho_ten") or "")
                is_mgr = current.get("vai_tro") in ("admin", "quan_ly") or current.get("quan_tri")
                khach_set = {str(x.get("khach", "")).strip() for x in store.get("khach_nv", []) if isinstance(x, dict) and str(x.get("khach", "")).strip() and (is_mgr or (me and me in [p.strip() for p in norm_k(x.get("nv")).split(",")]))}
                if is_mgr and not khach_set:
                    try:
                        with open(LOCAL_CONFIG, encoding="utf-8") as f:
                            khach_set = {str(r.get("khach", "")).strip() for r in json.load(f).get("doanh_so_rows", []) if isinstance(r, dict) and str(r.get("khach", "")).strip()}
                    except (OSError, ValueError): pass
                khach_list = sorted(khach_set)
                return self.send(200, {"rows": items, "khach_list": khach_list})
            b = self.read_json()
            if self.command == "POST":
                wid = str(b.get("id") or "").strip() or f"cv_{int(time.time()*1000)}"
                rec = {"id": wid, "ngay": str(b.get("ngay") or time.strftime("%Y-%m-%d")), "khach_hang": str(b.get("khach_hang") or "").strip(), "nguoi_lien_he": str(b.get("nguoi_lien_he") or "").strip(), "chuc_vu": str(b.get("chuc_vu") or "").strip(), "hinh_thuc": str(b.get("hinh_thuc") or "Trực tiếp"), "nhom": str(b.get("nhom") or "Sản phẩm"), "loai_ma": str(b.get("loai_ma") or "XLHTK"), "ma_cv": str(b.get("ma_cv") or "").strip(), "noi_dung": str(b.get("noi_dung") or "").strip(), "trang_thai": str(b.get("trang_thai") or "Chưa thực hiện"), "ket_qua": str(b.get("ket_qua") or "Chờ xác nhận"), "ghi_chu": str(b.get("ghi_chu") or "").strip(), "tai_lieu": str(b.get("tai_lieu") or "").strip(), "nguoi_tao": current.get("ten") or current.get("email") or ""}
                idx = next((i for i, x in enumerate(items) if x.get("id") == wid), -1)
                if idx >= 0: items[idx] = rec
                else: items.insert(0, rec)
                store["cong_viec"] = items; local_store.save(store)
                return self.send(200, {"ok": True, "row": rec})
            if self.command == "DELETE":
                wid = str(b.get("id") or "").strip()
                store["cong_viec"] = [x for x in items if x.get("id") != wid]
                local_store.save(store)
                return self.send(200, {"ok": True})
        if action in ("doanh-so-sheet", "doanh-so", "dashboard-sheet") and self.command == "GET":
            if not signed_in: return self.send(401, {"loi": "Chưa đăng nhập."})
            if action == "doanh-so-sheet" and current.get("vai_tro") != "admin" and not current.get("quan_tri"): return self.send(403, {"loi": "Chỉ admin được xem cấu hình Sheet doanh số."})
            cfg = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: cfg = json.load(f)
            except (OSError, ValueError): pass
            if action == "doanh-so-sheet":
                if current.get("vai_tro") != "admin" and not current.get("quan_tri"): return self.send(403, {"loi": "Chỉ admin được xem cấu hình Sheet doanh số."})
                return self.send(200, {"link": cfg.get("doanh_so_link", ""), "so": len(cfg.get("doanh_so_rows", [])), "luc": cfg.get("doanh_so_luc", ""), "loi": cfg.get("doanh_so_loi", "")})
            if action == "dashboard-sheet":
                if current.get("vai_tro") != "admin" and not current.get("quan_tri"): return self.send(403, {"loi": "Chỉ admin được xem cấu hình Sheet dashboard."})
                kind = urllib.parse.parse_qs(u.query).get("type", [""])[0]; key = {"muc-tieu": "dashboard_muc_tieu"}.get(kind)
                if not key: return self.send(400, {"loi": "Loại Sheet không hợp lệ."})
                values = cfg.get(f"{key}_rows", [])
                return self.send(200, {"link": cfg.get(f"{key}_link", ""), "so": len(values), "luc": cfg.get(f"{key}_luc", ""), "loi": cfg.get(f"{key}_loi", "")})
        if action == "dashboard-data" and self.command == "GET":
            cfg = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: cfg = json.load(f)
            except (OSError, ValueError): pass
            goals, sales = cfg.get("dashboard_muc_tieu_rows", []), cfg.get("doanh_so_rows", [])
            code_key = lambda value: re.sub(r"[^a-z0-9]", "", str(value or "").casefold())
            goal_by_code = {code_key(x.get("ma")): str(x.get("hang_san_xuat", "")).strip() for x in goals if code_key(x.get("ma")) and x.get("hang_san_xuat")}
            for sale in sales:
                if not str(sale.get("thuong_hieu", "")).strip():
                    sale["thuong_hieu"] = goal_by_code.get(code_key(sale.get("ma_hang")), "")
            try: stale = time.time() - os.path.getmtime(LOCAL_CONFIG) > 900
            except OSError: stale = True
            if stale:
                for kind, key in (("muc-tieu", "dashboard_muc_tieu"), ("doanh-so", "doanh_so")):
                    link = cfg.get(f"{key}_link", "")
                    if not link: continue
                    try:
                        sid=re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)",link).group(1); gid=re.search(r"[?#&]gid=(\d+)",link); source=read_google_tab(sid,"",gid.group(1) if gid else "")
                        fold=lambda x:"".join(c for c in unicodedata.normalize("NFD",str(x).casefold().replace("đ","d")) if unicodedata.category(c)!="Mn").strip(); brand=kind=="doanh-so"
                        h=next(i for i,row in enumerate(source[:30]) if any("ma hang" in fold(c) or "ma sp" in fold(c) or "sku" in fold(c) for c in row) and (any("muc tieu" in fold(c) or "chi tieu" in fold(c) for c in row) if not brand else any("thang" in fold(c) for c in row) and any("nam" in fold(c) for c in row) and any("so luong ban" in fold(c) or "so luong" in fold(c) for c in row)))
                        heads=source[h]; col=lambda terms:next(i for i,c in enumerate(heads) if any(t in fold(c) for t in terms)); num=lambda x:re.sub(r"[^\d,.-]","",str(x or "")).strip()
                        if brand:
                            a,b,c,d=col(("ma hang","ma sp","sku")),col(("thang",)),col(("nam",)),col(("so luong ban","so luong")); amount=next((i for i,v in enumerate(heads) if any(t in fold(v) for t in ("thanh tien","doanh so","gia tri"))),None); maker=next((i for i,v in enumerate(heads) if any(t in fold(v) for t in ("thuong hieu","brand"))),None); customer=next((i for i,v in enumerate(heads) if any(t in fold(v) for t in ("ten khach hang","khach hang"))),None); rows=[{"ma_hang":str(r[a] if a<len(r) else "").strip(),"thang":num(r[b] if b<len(r) else ""),"nam":num(r[c] if c<len(r) else ""),"so_luong":num(r[d] if d<len(r) else ""),"gia_tri":num(r[amount] if amount is not None and amount<len(r) else ""),"thuong_hieu":str(r[maker] if maker is not None and maker<len(r) else "").strip(),"khach":str(r[customer] if customer is not None and customer<len(r) else "").strip()} for r in source[h+1:]]; rows=[x for x in rows if x["ma_hang"] and x["nam"]]
                        else:
                            a,b=col(("ma hang","ma sp","sku")),col(("muc tieu","chi tieu")); brand_col=next((i for i,c in enumerate(heads) if any(t in fold(c) for t in ("hang san xuat","nha san xuat","thuong hieu","brand","manufacturer"))),None); rows=[{"ma":str(r[a] if a<len(r) else "").strip(),"muc_tieu":num(r[b] if b<len(r) else ""),"hang_san_xuat":str(r[brand_col] if brand_col is not None and brand_col<len(r) else "").strip()} for r in source[h+1:]]; rows=[x for x in rows if x["ma"]]
                        if brand:
                            goal_by_code = {code_key(x.get("ma")): str(x.get("hang_san_xuat", "")).strip() for x in goals if code_key(x.get("ma")) and x.get("hang_san_xuat")}
                            for sale in rows:
                                if not sale["thuong_hieu"]:
                                    sale["thuong_hieu"] = goal_by_code.get(code_key(sale["ma_hang"]), "")
                        cfg.update({f"{key}_rows":rows,f"{key}_luc":time.strftime("%Y-%m-%dT%H:%M:%S")}); cfg.pop(f"{key}_loi",None)
                    except Exception as e: cfg[f"{key}_loi"]=str(e)
                with open(LOCAL_CONFIG+".tmp","w",encoding="utf-8") as f: json.dump(cfg,f,ensure_ascii=False)
                os.replace(LOCAL_CONFIG+".tmp",LOCAL_CONFIG)
            return self.send(200, {"muc-tieu": cfg.get("dashboard_muc_tieu_rows", goals), "doanh-so-thuong-hieu": sales})
        if action == "doanh-so" and self.command == "GET":
            if not signed_in: return self.send(401, {"loi": "Chưa đăng nhập."})
            cfg = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: cfg = json.load(f)
            except (OSError, ValueError): pass
            try: stale = not cfg.get("doanh_so_luc") or time.time() - time.mktime(time.strptime(cfg["doanh_so_luc"], "%Y-%m-%dT%H:%M:%S")) > 900
            except (KeyError, ValueError, OverflowError): stale = True
            if cfg.get("doanh_so_link") and stale:
                try:
                    sid = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)", cfg["doanh_so_link"]).group(1)
                    gid = re.search(r"[?#&]gid=(\d+)", cfg["doanh_so_link"])
                    source = read_google_tab(sid, "", gid.group(1) if gid else "")
                    fold = lambda x: "".join(c for c in unicodedata.normalize("NFD", str(x).casefold().replace("đ", "d")) if unicodedata.category(c) != "Mn").strip()
                    h = next(i for i, row in enumerate(source[:30]) if any("khach hang" in fold(c) or "ten khach" in fold(c) for c in row) and any("doanh so" in fold(c) or "gia tri" in fold(c) for c in row) and any("muc tieu" in fold(c) for c in row))
                    heads = source[h]; col = lambda terms: next(i for i, c in enumerate(heads) if any(t in fold(c) for t in terms))
                    a, d, m = col(("khach hang", "ten khach")), col(("doanh so", "gia tri")), col(("muc tieu",)); num = lambda x: re.sub(r"[^\d,.-]", "", str(x or "")).strip()
                    rows = [{"khach": str(r[a] if a < len(r) else "").strip(), "doanh_so": num(r[d] if d < len(r) else ""), "muc_tieu": num(r[m] if m < len(r) else "")} for r in source[h+1:]]
                    rows = [r for r in rows if r["khach"] and not fold(r["khach"]).startswith("tong")]
                    cfg.update(doanh_so_rows=rows, doanh_so_luc=time.strftime("%Y-%m-%dT%H:%M:%S")); cfg.pop("doanh_so_loi", None)
                    with open(LOCAL_CONFIG + ".tmp", "w", encoding="utf-8") as f: json.dump(cfg, f, ensure_ascii=False)
                    os.replace(LOCAL_CONFIG + ".tmp", LOCAL_CONFIG)
                except Exception as e: cfg["doanh_so_loi"] = str(e)
            return self.send(200, {"rows": cfg.get("doanh_so_rows", []), "loi": cfg.get("doanh_so_loi", "")})
        if action == "cong-viec-luu" and self.command == "POST":
            try: body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            except (ValueError, TypeError): body = {}
            if not isinstance(body, dict): return self.send(400, {"loi": "Dữ liệu công việc không hợp lệ."})
            ma = str(body.get("ma", "")).strip()[:80]
            tham_gia = str(body.get("tham_gia", "")).strip()
            ket_qua = str(body.get("ket_qua", "")).strip()
            if not ma: return self.send(400, {"loi": "Thiếu mã gói thầu."})
            if tham_gia not in contract.CV_ENUMS["tham_gia"]: return self.send(400, {"loi": "Trạng thái tham gia không hợp lệ."})
            if ket_qua not in contract.CV_ENUMS["ket_qua"]: return self.send(400, {"loi": "Kết quả gói thầu không hợp lệ."})
            products = body.get("san_pham", [])
            if not isinstance(products, list): return self.send(400, {"loi": "Danh sách sản phẩm không hợp lệ."})
            selected_products = []
            for item in products[:500]:
                if not isinstance(item, dict) or not str(item.get("ten", "")).strip(): continue
                selected_products.append({"ten": str(item.get("ten", "")).strip()[:300], "chao": str(item.get("chao", "")).strip()[:300]})
            user = local_store.load().get("tai_khoan", {})
            record = {
                "nv": str(body.get("nv", "")).strip()[:160], "khach": str(body.get("khach", "")).strip()[:300],
                "tham_gia": tham_gia, "san_pham": selected_products, "ket_qua": ket_qua,
                "ghi_chu": str(body.get("ghi_chu", "")).strip()[:4000],
                "sua_luc": time.strftime("%Y-%m-%dT%H:%M:%S"), "sua_boi": str(user.get("ten", "Admin Local"))[:160]
            }
            try:
                with sales_work_lock:
                    saved = sales_work_store.load()
                    by_ma = saved.setdefault("by_ma", {})
                    if not isinstance(by_ma, dict): by_ma = saved["by_ma"] = {}
                    by_ma[ma] = record
                    sales_work_store.save(saved)
            except OSError:
                return self.send(500, {"loi": "Không lưu được công việc bán hàng."})
            return self.send(200, {"ok": True, "ma": ma})
        if action == contract.CRM_ACTIONS["doc"] and self.command == "GET":
            with crm_lock: d = crm_store.load()
            cfg = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: cfg = json.load(f)
            except (OSError, ValueError): pass
            assign = cfg.get("phan_cong_data", {}) if isinstance(cfg.get("phan_cong_data"), dict) else {}
            nvs = [str(x.get("ten", "")).strip() for x in assign.get("nv", []) if isinstance(x, dict) and str(x.get("ten", "")).strip()]
            nvs += [str(x.get("nv", "")).strip() for x in local_store.load().get("khach_nv", []) if isinstance(x, dict) and str(x.get("nv", "")).strip()]
            out = {b: d[b] for b in CRM_BANGS}
            out.update({"thuc_hien": crm_thuc_hien(), "nv": list(dict.fromkeys(nvs)),
                        "khach_nv": local_store.load().get("khach_nv", []), "toi": "Admin Local",
                        "la_ql": True, "cap_nhat": time.strftime("%Y-%m-%dT%H:%M:%S")})
            return self.send(200, out)
        if action in (contract.CRM_ACTIONS["luu"], contract.CRM_ACTIONS["xoa"], contract.CRM_ACTIONS["nhap"]) and self.command == "POST":
            try: body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError): body = {}
            if not isinstance(body, dict): return self.send(400, {"loi": "Dữ liệu CRM không hợp lệ."})
            limits = contract.CRM_LIMITS
            try:
                with crm_lock:
                    d = crm_store.load()
                    if action == contract.CRM_ACTIONS["xoa"]:
                        bang = str(body.get("bang", ""))
                        if bang not in CRM_BANGS: return self.send(400, {"loi": "Bảng không hợp lệ."})
                        d[bang] = [x for x in d[bang] if str(x.get("id", "")) != str(body.get("id", ""))]
                        crm_store.save(d)
                        return self.send(200, {"ok": True})
                    if action == contract.CRM_ACTIONS["nhap"]:
                        rows = body.get("rows", [])
                        if not isinstance(rows, list): return self.send(400, {"loi": "Danh sách nhập không hợp lệ."})
                        dem = 0
                        for item in rows[:2000]:
                            if not isinstance(item, dict): continue
                            ma = str(item.get("ma_hang", "")).strip()[:160]
                            if not ma: continue
                            key = (normalize_sales_key(ma), normalize_sales_key(item.get("khach", "")), normalize_sales_key(item.get("co_so", "")))
                            row = next((x for x in d["muc_tieu"] if (normalize_sales_key(x.get("ma_hang","")), normalize_sales_key(x.get("khach","")), normalize_sales_key(x.get("co_so",""))) == key), None)
                            try: sl = float(str(item.get("sl_muc_tieu", 0)).replace(",", "") or 0)
                            except (ValueError, TypeError): sl = 0
                            data = {"nam": str(item.get("nam", "") or "")[:8], "ma_hang": ma,
                                    "khach": str(item.get("khach", ""))[:300], "co_so": str(item.get("co_so", ""))[:300],
                                    "sl_muc_tieu": str(int(sl)) if sl == int(sl) else str(sl), "ghi_chu": str(item.get("ghi_chu", ""))[:1000]}
                            if row: row.update(data)
                            else: d["muc_tieu"].append(dict(data, id=secrets.token_hex(8)))
                            dem += 1
                        crm_store.save(d)
                        return self.send(200, {"ok": True, "so": dem})
                    bang = str(body.get("bang", ""))
                    row = body.get("row", {})
                    if bang not in CRM_BANGS or not isinstance(row, dict): return self.send(400, {"loi": "Bảng hoặc dòng không hợp lệ."})
                    clean = {k: str(row.get(k, "") or "")[:v] for k, v in limits[bang].items() if not (bang == "nhat_ky" and k == "san_pham")}
                    if bang == "nhat_ky":
                        products = row.get("san_pham", [])
                        if isinstance(products, str):
                            try: products = json.loads(products)
                            except ValueError: products = []
                        if not isinstance(products, list) or len(products) > 40: return self.send(400, {"loi": "Danh sách sản phẩm không hợp lệ."})
                        clean["san_pham"] = [{"name": str(x.get("name", "")).strip()[:300], "qty": str(x.get("qty", ""))[:40], "unit": str(x.get("unit", "")).strip()[:40], "price": str(x.get("price", ""))[:40]} for x in products if isinstance(x, dict) and str(x.get("name", "")).strip()]
                    rid = str(row.get("id", "")).strip()[:40] or secrets.token_hex(8)
                    existing = next((x for x in d[bang] if str(x.get("id", "")) == rid), None)
                    if existing: existing.update(clean)
                    else: d[bang].append(dict(clean, id=rid, tao_luc=time.strftime("%Y-%m-%dT%H:%M:%S")))
                    crm_store.save(d)
                    return self.send(200, {"ok": True, "id": rid})
            except OSError:
                return self.send(500, {"loi": "Không lưu được dữ liệu CRM."})
        if action == "vai-tro":
            roles = {k: {"ten": v["ten"], "tabs": v["tabs"]} for k, v in {
                "admin": {"ten": "Admin", "tabs": list(contract.TABS)},
                "quan_ly": {"ten": "Quản lý", "tabs": list(contract.TABS)},
                "nhan_vien": {"ten": "Nhân viên", "tabs": ["goi-thau", "bao-gia", "co-so-y-te"]},
            }.items()}
            return self.send(200, {"vai_tro": roles})
        if action == "ds":
            roles = {"admin": {"ten": "Admin", "tabs": list(contract.TABS)},
                     "quan_ly": {"ten": "Quản lý", "tabs": list(contract.TABS)},
                     "nhan_vien": {"ten": "Nhân viên", "tabs": ["goi-thau", "bao-gia", "co-so-y-te"]}}
            return self.send(200, {"ds": _local_users(), "vai_tro": roles})

        # Quản trị người dùng kiểu Odoo (bản local: lưu trong .local_auth.json)
        ND = contract.ND_ACTIONS
        if action == ND["luu"] and self.command == "POST":
            try: body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError): body = {}
            if not isinstance(body, dict) or not body.get("id"):
                return self.send(400, {"loi": "Thiếu mã người dùng."})
            users = _local_users()
            found = next((x for x in users if str(x.get("id")) == str(body["id"])), None)
            if not found: return self.send(404, {"loi": "Không tìm thấy người dùng."})
            for field in contract.ND_LIMITS:
                if field in body:
                    v0 = body[field]
                    found[field] = str(v0 or "")[:contract.ND_LIMITS[field]]
            if found.get("trang_thai") not in contract.ND_ENUMS["trang_thai"]:
                found["trang_thai"] = "hoat_dong"
            _save_local_users(users)
            return self.send(200, {"ok": True})
        if action == ND["xoa"] and self.command == "POST":
            try: body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError): body = {}
            users = _local_users()
            if len(users) <= 1: return self.send(400, {"loi": "Phải giữ lại một tài khoản."})
            users = [x for x in users if str(x.get("id")) != str(body.get("id"))]
            _save_local_users(users)
            return self.send(200, {"ok": True})
        if action in (ND["dat_mat_khau"], ND["gui_mat_khau"]) and self.command == "POST":
            try: body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError): body = {}
            users = _local_users()
            found = next((x for x in users if str(x.get("id")) == str(body.get("id")) or x.get("reset_token") == body.get("token")), None)
            if not found: return self.send(404, {"loi": "Không tìm thấy người dùng."})
            if action == ND["dat_mat_khau"]:
                pw = str(body.get("mat_khau", ""))
                if len(pw) < 8: return self.send(400, {"loi": "Mật khẩu tối thiểu 8 ký tự."})
                found["mat_khau_local"] = pw
                found["reset_token"] = ""
            elif action == ND["gui_mat_khau"]:
                found["reset_token"] = secrets.token_urlsafe(18)
                found["reset_exp"] = time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(time.time() + 86400))
                _save_local_users(users)
                return self.send(200, {"ok": True, "email": found.get("email", ""), "token": found["reset_token"],
                                       "link": "/dang-nhap?reset=" + found["reset_token"]})
            _save_local_users(users)
            return self.send(200, {"ok": True})
        if action == "khach-nv":
            cfg = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: cfg = json.load(f)
            except (OSError, ValueError): pass
            d = local_store.load(); return self.send(200, {"ds": d.get("khach_nv", []), "link": cfg.get("khach_nv_link", ""), "luc": cfg.get("khach_nv_luc"), "loi": cfg.get("khach_nv_loi")})
        if action == "phieu-ho-tro" and self.command == "GET":
            tickets = ticket_store.load()
            return self.send(200, {"phieu": tickets})
        if action in ("phieu-ho-tro-tao", "phieu-ho-tro-cap-nhat") and self.command == "POST":
            try: b = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            except (ValueError, TypeError): b = {}
            if not isinstance(b, dict): return self.send(400, {"loi": "Dữ liệu phiếu không hợp lệ."})
            fields = ("hospitalClinic", "department", "contactPerson", "phone", "equipmentModel", "serialNumber", "issueDescription", "errorCode", "priority", "status", "assignedEngineerName", "notes")
            limits = {"hospitalClinic": 240, "department": 120, "contactPerson": 120, "phone": 40, "equipmentModel": 64, "serialNumber": 80, "issueDescription": 4000, "errorCode": 40, "priority": 20, "status": 24, "assignedEngineerName": 120, "notes": 2000}
            row = {k: str(b.get(k, "")).strip()[:limits[k]] for k in fields}
            if not row["hospitalClinic"] or not row["issueDescription"] or not row["equipmentModel"]:
                return self.send(400, {"loi": "Cơ sở y tế, dòng máy và mô tả sự cố là bắt buộc."})
            if row["priority"] not in ("urgent", "normal", "scheduled"):
                return self.send(400, {"loi": "Mức ưu tiên không hợp lệ."})
            if action == "phieu-ho-tro-tao":
                now = time.strftime("%Y-%m-%dT%H:%M:%S")
                tickets = ticket_store.load()
                year = time.strftime("%Y")
                seq = max((int(m.group(1)) for t in tickets if (m := re.fullmatch(rf"TICK-{year}-(\d+)", t.get("ticketCode", "")))), default=0) + 1
                row.update({"id": secrets.token_urlsafe(12), "ticketCode": f"TICK-{year}-{seq:03d}", "createdAt": now, "status": "pending", "source": "internal_sales", "customerType": "Bệnh viện"})
                tickets.insert(0, row)
            else:
                ticket_id = str(b.get("id", ""))
                if not ticket_id: return self.send(400, {"loi": "Thi?u m? phi?u."})
                tickets = ticket_store.load()
                existing = next((t for t in tickets if t.get("id") == ticket_id), None)
                if not existing: return self.send(404, {"loi": "Không tìm thấy phiếu."})
                if row["status"] not in ("pending", "assigned", "in_progress", "completed"):
                    return self.send(400, {"loi": "Trạng thái phiếu không hợp lệ."})
                existing.update(row)
            try: ticket_store.save(tickets)
            except OSError: return self.send(500, {"loi": "Không lưu được dữ liệu phiếu."})
            return self.send(200, {"ok": True, "phieu": row if action == "phieu-ho-tro-tao" else existing})
        if action == "luu-khach-nv" and self.command == "POST":
            try: b = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            except (ValueError, TypeError): b = {}
            ds = [{"ten": str(x.get("ten", "")).strip(), "nv": str(x.get("nv", "")).strip()} for x in b.get("ds", []) if isinstance(x, dict) and str(x.get("ten", "")).strip() and str(x.get("nv", "")).strip()]
            if not ds: return self.send(400, {"loi": "Danh sách trống hoặc sai định dạng."})
            store = local_store.load(); store["khach_nv"] = ds; local_store.save(store)
            return self.send(200, {"ok": True, "so": len(ds)})
        if action in ("link-phan-cong", "link-khach-nv", "link-bang-gia", "link-doanh-so", "dashboard-sheet-link") and self.command == "POST":
            if not signed_in: return self.send(401, {"loi": "Chưa đăng nhập."})
            if current.get("vai_tro") != "admin" and not current.get("quan_tri"): return self.send(403, {"loi": "Chỉ admin mới được thao tác."})
            try: b = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            except (ValueError, TypeError): b = {}
            cfg = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: cfg = json.load(f)
            except (OSError, ValueError): pass
            if action == "dashboard-sheet-link" and str(b.get("type", "")) in ("muc-tieu", "doanh-so-thuong-hieu"):
                kind = str(b.get("type", "")); key = "dashboard_muc_tieu" if kind == "muc-tieu" else "doanh_so" if kind == "doanh-so-thuong-hieu" else None
                if not key: return self.send(400, {"loi": "Loại Sheet không hợp lệ."})
                link = str(b.get("link", "")).strip(); parsed = []
                if link and not re.match(r"^https://docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]+", link): return self.send(400, {"loi": "Link phải là Google Sheets URL hợp lệ."})
                try:
                    if link:
                        sid=re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)",link).group(1); gid=re.search(r"[?#&]gid=(\d+)",link); src=read_google_tab(sid,"",gid.group(1) if gid else "")
                        fold=lambda x:"".join(c for c in unicodedata.normalize("NFD",str(x).casefold().replace("đ","d")) if unicodedata.category(c)!="Mn").strip(); brand=kind=="doanh-so-thuong-hieu"
                        h=next(i for i,row in enumerate(src[:30]) if any("ma hang" in fold(c) or "ma sp" in fold(c) or "sku" in fold(c) for c in row) and (any("muc tieu" in fold(c) or "chi tieu" in fold(c) for c in row) if not brand else any("thang" in fold(c) for c in row) and any("nam" in fold(c) for c in row) and any("so luong ban" in fold(c) or "so luong" in fold(c) for c in row)))
                        heads=src[h]; col=lambda ts:next(i for i,c in enumerate(heads) if any(t in fold(c) for t in ts)); num=lambda x:re.sub(r"[^\d,.-]","",str(x or "")).strip()
                        if brand:
                            a,d,v,m,y,q=col(("ma hang","ma sp","sku")),next(i for i,c in enumerate(heads) if "thang" in fold(c)),next(i for i,c in enumerate(heads) if "nam" in fold(c)),col(("so luong ban","so luong")),next((i for i,c in enumerate(heads) if any(t in fold(c) for t in ("thanh tien","doanh so","gia tri"))),None),next((i for i,c in enumerate(heads) if any(t in fold(c) for t in ("thuong hieu","brand"))),None); customer=next((i for i,c in enumerate(heads) if any(t in fold(c) for t in ("ten khach hang","khach hang"))),None); parsed=[{"ma_hang":str(r[a] if a<len(r) else "").strip(),"thang":num(r[d] if d<len(r) else ""),"nam":num(r[v] if v<len(r) else ""),"so_luong":num(r[q] if q<len(r) else ""),"gia_tri":num(r[y] if y is not None and y<len(r) else ""),"thuong_hieu":str(r[m] if m is not None and m<len(r) else "").strip(),"khach":str(r[customer] if customer is not None and customer<len(r) else "").strip()} for r in src[h+1:]]; parsed=[x for x in parsed if x["ma_hang"] and x["nam"]]
                        else:
                            a,v=col(("ma hang","ma sp","sku")),col(("muc tieu","chi tieu")); parsed=[{"ma":str(r[a] if a<len(r) else "").strip(),"muc_tieu":num(r[v] if v<len(r) else "")} for r in src[h+1:]]; parsed=[x for x in parsed if x["ma"]]
                        if not parsed: raise ValueError("Sheet chưa có dòng dữ liệu hợp lệ.")
                except Exception as e: return self.send(400,{"loi":str(e)})
                if kind == "doanh-so-thuong-hieu":
                    cfg.update(doanh_so_link=link,doanh_so_rows=parsed,doanh_so_luc=time.strftime("%Y-%m-%dT%H:%M:%S") if link else ""); cfg.pop("doanh_so_loi",None)
                else:
                    cfg.update({f"{key}_link":link,f"{key}_rows":parsed,f"{key}_luc":time.strftime("%Y-%m-%dT%H:%M:%S") if link else ""}); cfg.pop(f"{key}_loi",None)
                with open(LOCAL_CONFIG+".tmp","w",encoding="utf-8") as f: json.dump(cfg,f,ensure_ascii=False)
                os.replace(LOCAL_CONFIG+".tmp",LOCAL_CONFIG)
                return self.send(200,{"ok":True,"so":len(parsed)})
            key = {"link-phan-cong": "phan_cong_link", "link-khach-nv": "khach_nv_link", "link-bang-gia": "bang_gia_link", "link-doanh-so": "doanh_so_link"}[action]
            link = str(b.get("link", "")).strip()
            if link and not re.match(r"^https://docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]+", link): return self.send(400, {"loi": "Link phải là Google Sheets URL hợp lệ."})
            if action == "link-doanh-so" and link:
                try:
                    sid = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)", link).group(1)
                    gid = re.search(r"[?#&]gid=(\d+)", link)
                    rows = read_google_tab(sid, "", gid.group(1) if gid else "")
                    fold = lambda x: "".join(c for c in unicodedata.normalize("NFD", str(x).casefold().replace("đ", "d")) if unicodedata.category(c) != "Mn").strip()
                    header = next((i for i,row in enumerate(rows[:30]) if any("ma hang" in fold(c) or "ma sp" in fold(c) or "sku" in fold(c) for c in row) and any("thang" in fold(c) for c in row) and any("nam" in fold(c) for c in row) and any("so luong ban" in fold(c) or "so luong" in fold(c) for c in row)), -1)
                    if header < 0: raise ValueError('Không tìm thấy tiêu đề giao dịch gồm "Mã hàng", "Tháng", "Năm", "Số lượng bán".')
                    cols = rows[header]
                    index=lambda ts:next(i for i,c in enumerate(cols) if any(t in fold(c) for t in ts)); opt=lambda ts:next((i for i,c in enumerate(cols) if any(t in fold(c) for t in ts)),None); clean_num=lambda x:re.sub(r"[^\d,.-]","",str(x or "")).strip()
                    ci,mi,yi,qi=index(("ma hang","ma sp","sku")),index(("thang",)),index(("nam",)),index(("so luong ban","so luong")); customer=opt(("ten khach hang","khach hang")); amount=opt(("thanh tien","doanh so","gia tri")); brand=opt(("thuong hieu","brand"))
                    parsed=[{"ma_hang":str(r[ci] if ci<len(r) else "").strip(),"thang":clean_num(r[mi] if mi<len(r) else ""),"nam":clean_num(r[yi] if yi<len(r) else ""),"so_luong":clean_num(r[qi] if qi<len(r) else ""),"gia_tri":clean_num(r[amount] if amount is not None and amount<len(r) else ""),"thuong_hieu":str(r[brand] if brand is not None and brand<len(r) else "").strip(),"khach":str(r[customer] if customer is not None and customer<len(r) else "").strip()} for r in rows[header+1:]]
                    parsed=[r for r in parsed if r["ma_hang"] and r["nam"] and not fold(r["ma_hang"]).startswith("tong")]
                    if not parsed: raise ValueError("Sheet chưa có dòng doanh số hợp lệ.")
                    cfg[key] = link; cfg["doanh_so_rows"] = parsed; cfg["doanh_so_luc"] = time.strftime("%Y-%m-%dT%H:%M:%S"); cfg.pop("doanh_so_loi", None); count = len(parsed)
                except Exception as e: return self.send(400, {"loi": "Không đọc được Sheet doanh số: " + str(e)})
            elif action == "link-doanh-so":
                cfg[key] = ""; cfg["doanh_so_rows"] = []; cfg.pop("doanh_so_luc", None); count = 0
            if action == "link-phan-cong" and link:
                try:
                    sid = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)", link).group(1)
                    nv_rows, cs_rows = read_google_tab(sid, "Nhân viên"), read_google_tab(sid, "Cơ sở y tế")
                    nv = [{"ten": r[0].strip(), "email": [e.strip().lower() for e in re.split(r"[,;\s]+", r[1] if len(r)>1 else "") if "@" in e]} for r in nv_rows[1:] if r and r[0].strip() and (len(r)<3 or str(r[2]).strip().casefold() != "không")]
                    cs = [[str(r[0]).strip(), str(r[1]).strip() if len(r)>1 else "", str(r[2]).strip()] for r in cs_rows[1:] if r and str(r[0]).strip() and len(r)>2 and str(r[2]).strip()]
                    if not cs: raise ValueError('Tab "Cơ sở y tế" chưa có cơ sở nào có nhân viên ở cột C.')
                    cfg[key] = link; cfg["phan_cong_data"] = {"nv": nv, "cs": cs}; cfg["phan_cong_luc"] = time.strftime("%Y-%m-%dT%H:%M:%S"); cfg.pop("phan_cong_loi", None); count = len(cs)
                except Exception as e: return self.send(400, {"loi": "Không đọc được Google Sheet phân công: " + str(e)})
            elif action == "link-khach-nv" and link:
                try:
                    sid = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)", link).group(1)
                    gid = re.search(r"[?#&]gid=(\d+)", link)
                    if not gid: raise ValueError("URL cần chứa gid của tab Google Sheet.")
                    url = f"https://docs.google.com/spreadsheets/d/{sid}/export?format=csv&gid={gid.group(1)}"
                    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                    with urllib.request.urlopen(req, timeout=25) as r: text = r.read().decode("utf-8-sig")
                    if text.lstrip().startswith("<"): raise ValueError("Google trả trang HTML; kiểm tra quyền xem bằng link.")
                    rows = list(csv.reader(text.splitlines()))
                    def norm(s):
                        s = unicodedata.normalize("NFD", str(s)).casefold().replace("đ", "d")
                        return "".join(c for c in s if unicodedata.category(c) != "Mn").strip()
                    h = next((i for i,r in enumerate(rows[:20]) if any("khach hang" in norm(c) or "ten khach" in norm(c) for c in r) and any("nhan vien" in norm(c) or "nvbh" in norm(c) for c in r)), -1)
                    if h < 0: raise ValueError('Không thấy tiêu đề cột "Tên khách hàng" và "Nhân viên BH" trong CSV của tab được link.')
                    hdr = rows[h]; ci = next(i for i,c in enumerate(hdr) if "khach hang" in norm(c) or "ten khach" in norm(c)); ni = next(i for i,c in enumerate(hdr) if "nhan vien" in norm(c) or "nvbh" in norm(c))
                    ds = [{"ten": str(r[ci] if ci < len(r) else "").strip(), "nv": str(r[ni] if ni < len(r) else "").strip()} for r in rows[h+1:]]
                    ds = [x for x in ds if x["ten"] and x["nv"] and not norm(x["ten"]).startswith("tong")]
                    if not ds: raise ValueError("Sheet chưa có khách hàng nào được gán nhân viên.")
                    store = local_store.load(); store["khach_nv"] = ds; local_store.save(store)
                    cfg[key] = link; cfg["khach_nv_luc"] = time.strftime("%Y-%m-%dT%H:%M:%S"); cfg.pop("khach_nv_loi", None); count = len(ds)
                except Exception as e: return self.send(400, {"loi": "Không đọc được sheet khách hàng: " + str(e)})
            elif action == "link-khach-nv":
                store = local_store.load(); store["khach_nv"] = []; local_store.save(store); cfg[key] = ""; cfg.pop("khach_nv_luc", None); count = 0
            elif action == "link-phan-cong":
                cfg[key] = ""; cfg.pop("phan_cong_luc", None); cfg.pop("phan_cong_data", None); count = 0
            else:
                cfg[key] = link; count = 0
            tmp = LOCAL_CONFIG + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f: json.dump(cfg, f, ensure_ascii=False)
            os.replace(tmp, LOCAL_CONFIG)
            return self.send(200, {"ok": True, "so": count})
        if action == "bang-gia":
            cfg = {}
            try:
                with open(LOCAL_CONFIG, encoding="utf-8") as f: cfg = json.load(f)
            except (OSError, ValueError): pass
            return self.send(200, {"co_link": bool(cfg.get("bang_gia_link")), "link": cfg.get("bang_gia_link", ""), "rows": [], "cot": [], "cot_gia": []})
        if action == "ban-hang-nhat-ky" and self.command == "GET":
            data = local_store.load()
            rows = data.get("ban_hang_nhat_ky", [])
            return self.send(200, {"nhat_ky": rows})
        if action == "ban-hang-nhat-ky-luu" and self.command == "POST":
            try:
                row = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError):
                return self.send(400, {"loi": "Dữ liệu nhật ký không hợp lệ."})
            if not isinstance(row, dict): return self.send(400, {"loi": "Dữ liệu nhật ký không hợp lệ."})
            required = ("when", "customer", "contact", "contactTitle", "grade", "method", "category", "content", "conclusion")
            if any(not str(row.get(key, "")).strip() for key in required):
                return self.send(400, {"loi": "Thiếu trường nhật ký bắt buộc."})
            if not re.match(r"^\d{4}-\d\d-\d\dT\d\d:\d\d", str(row["when"])) or row["grade"] not in ("A", "B", "C", "D"):
                return self.send(400, {"loi": "Dữ liệu nhật ký không hợp lệ."})
            if row["method"] not in ("Gọi điện", "Gặp trực tiếp") or row["category"] not in ("Xử lý đơn hàng", "Thông tin sản phẩm", "Thông tin đấu thầu", "Chăm sóc khách hàng", "Khác"):
                return self.send(400, {"loi": "Dữ liệu nhật ký không hợp lệ."})
            link = str(row.get("link", "")).strip()
            if link and not re.match(r"^https?://", link, re.I): return self.send(400, {"loi": "Link phải bắt đầu bằng http:// hoặc https://"})
            products = row.get("products", [])
            if not isinstance(products, list): return self.send(400, {"loi": "Danh sách sản phẩm không hợp lệ."})
            clean_products = []
            for item in products[:40]:
                if not isinstance(item, dict): return self.send(400, {"loi": "Sản phẩm không hợp lệ."})
                product = {key: str(item.get(key, "")).strip()[:limit] for key, limit in (("name", 300), ("qty", 40), ("unit", 40), ("price", 40))}
                for key in ("qty", "price"):
                    if product[key] and (not re.fullmatch(r"\d+(\.\d+)?", product[key]) or float(product[key]) < 0):
                        return self.send(400, {"loi": "Số lượng hoặc giá sản phẩm không hợp lệ."})
                if product["name"]: clean_products.append(product)
            data = local_store.load()
            rows = data.setdefault("ban_hang_nhat_ky", [])
            user_id = str(current.get("id", ""))
            entry_id = str(row.get("id") or secrets.token_urlsafe(18))[:40]
            old = next((item for item in rows if item.get("id") == entry_id), None)
            if old and str(old.get("nvId")) != user_id: return self.send(403, {"loi": "Chỉ người tạo mới được sửa nhật ký."})
            saved = {"id": entry_id, "nvId": user_id, "employee": current.get("ten", ""), "when": str(row["when"])[:40],
                     "customer": str(row["customer"]).strip()[:300], "contact": str(row["contact"]).strip()[:200],
                     "contactTitle": str(row["contactTitle"]).strip()[:200], "grade": row["grade"], "method": row["method"],
                     "category": row["category"], "content": str(row["content"]).strip()[:5000],
                     "conclusion": str(row["conclusion"]).strip()[:3000], "products": clean_products, "link": link[:2000]}
            if old: rows[rows.index(old)] = saved
            else: rows.append(saved)
            try: local_store.save(data)
            except OSError: return self.send(500, {"loi": "Không lưu được nhật ký local."})
            return self.send(200, {"ok": True, "id": entry_id})
        return self.send(404, {"loi": "Local test chưa hỗ trợ thao tác này."})

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        p = {k: x[0] for k, x in urllib.parse.parse_qs(u.query).items()}
        if u.path == "/dang-nhap":
            return self.send(200, open(PAGE_FILE["dang_nhap.html"], "rb").read(), "text/html; charset=utf-8")
        if u.path == "/api/css-context":
            return self.css_context()
        if u.path == "/api/nhat-ky-sheet":
            return self.send(405, {"ok": False, "error": "Phương thức không được hỗ trợ."})
        if u.path == "/api/auth" and p.get("action") == "dang-xuat":
            self.send_response(302)
            self.send_header("Set-Cookie", "mc_local=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0")
            self.send_header("Location", "/dang-nhap")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if u.path == "/api/auth" and LOCAL_ADMIN:
            return self.local_auth(u, p)
        if self.proxy_css_api():
            return
        if u.path == "/ework" or u.path.startswith(("/ework/", "/api/ework/")):
            return self.serve_ework(u, p)
        if LOCAL_ADMIN and not _signed_in(self.headers) and not u.path.startswith(PUBLIC_PREFIXES):
            self.send_response(302)
            self.send_header("Location", "/dang-nhap?tiep=" + urllib.parse.quote(self.path))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        try:
            if u.path in ("/", "/trang-chu"):
                cookies = SimpleCookie(self.headers.get("Cookie", ""))
                session = cookies.get("mc_local")
                value = session.value if session else ""
                user = ({**local_user(), "vai_tro": "admin"} if LOCAL_ADMIN and hmac.compare_digest(value, LOCAL_SESSION)
                        else next((x for x in _local_users() if str(x.get("id")) == value and x.get("trang_thai") == "hoat_dong"), None))
                if user and user.get("vai_tro") in ("admin", "nhan_vien", "quan_ly"):
                    self.send_response(302)
                    self.send_header("Location", "/ework/")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                self.send(200, open(os.path.join(HERE, "trang_chu.html"), "rb").read(), "text/html; charset=utf-8")

            elif u.path in ("/index.html", "/tra-cuu"):
                page = open(PAGE_FILE["index.html"], "rb").read()
                self.send(200, self.hide_sales_sidebar(page), "text/html; charset=utf-8")
            elif re.fullmatch(r"/static/[\w.-]+\.(png|json)", u.path) and os.path.isfile(os.path.join(HERE, u.path.lstrip("/"))):
                mime = "image/png" if u.path.endswith(".png") else "application/json; charset=utf-8"
                self.send(200, open(os.path.join(HERE, u.path.lstrip("/")), "rb").read(), mime)
            elif u.path in ("/tai-khoan.js", "/manifest.webmanifest"):
                asset = "tai-khoan.js" if u.path.endswith(".js") else "manifest.webmanifest"
                asset_path = os.path.join(HERE, "public", asset) if asset.endswith(".js") else os.path.join(HERE, "pwa", asset)
                if not os.path.isfile(asset_path):
                    return self.send(404, {"error": "Không tìm thấy tài nguyên"})
                mime = "text/javascript; charset=utf-8" if asset.endswith(".js") else "application/manifest+json; charset=utf-8"
                self.send(200, open(asset_path, "rb").read(), mime)
            elif u.path == "/goi-thau":
                page = open(PAGE_FILE["goi_thau.html"], "rb").read()
                page = self.hide_sales_sidebar(page)
                self.send(200, page, "text/html; charset=utf-8")
            elif u.path == "/tong-quan":
                page = open(PAGE_FILE["tong_quan.html"], "rb").read()
                self.send(200, self.hide_sales_sidebar(page), "text/html; charset=utf-8")
            elif u.path in ("/dashboard-kinh-doanh", "/dashboard-kinh-doanh/"):
                self.send_response(302)
                self.send_header("Location", "/ework/")
                self.send_header("Content-Length", "0")
                self.end_headers()
            elif u.path in ("/cong-viec", "/ban-hang/cong-viec"):
                page = open(os.path.join(HERE, "pages", "ban-hang", "cong_viec.html"), "rb").read()
                self.send(200, self.hide_sales_sidebar(page), "text/html; charset=utf-8")
            elif u.path == "/dashboard-khach-hang":
                page = open(PAGE_FILE["dashboard_khach_hang.html"], "rb").read()
                page = self.hide_sales_sidebar(page)
                self.send(200, page, "text/html; charset=utf-8")
            elif u.path == "/phong-css":
                # Open the requested default CSS landing view directly.
                self.send_response(302)
                self.send_header("Location", "/css/bao-cao-sla-kpi")
                self.send_header("Content-Length", "0")
                self.end_headers()
            elif u.path == "/phong-ky-thuat-ung-dung":
                self.send(200, open(PAGE_FILE["phong_ban.html"], "rb").read(), "text/html; charset=utf-8")
            elif u.path == "/crm":
                self.send(200, open(PAGE_FILE["crm.html"], "rb").read(), "text/html; charset=utf-8")
            elif u.path in ("/hop-dong-app", "/hop-dong-app/") or u.path.startswith("/hop-dong-app/"):
                self.serve_contract_app(u)
            elif u.path == "/nhat-ky":
                page = open(PAGE_FILE["nhat_ky.html"], "rb").read()
                self.send(200, self.hide_sales_sidebar(page), "text/html; charset=utf-8")
            elif u.path in ("/nhat-ky-sheet", "/nhat-ky-sheet/"):
                page = open(os.path.join(HERE, "modules", "ework", "lam-viec-apps", "nhat-ky.html"), "rb").read()
                page = page.replace(b'window.EWORK_SSO_PAGE=true', b'window.EWORK_SSO_PAGE=false')
                self.send(200, self.hide_sales_sidebar(page), "text/html; charset=utf-8")
            elif u.path == "/nhat-ky-sheet/cong-tac/":
                page = open(os.path.join(HERE, "modules", "nhat-ky-sheet", "cong-tac", "index.html"), "rb").read()
                self.send(200, page, "text/html; charset=utf-8")
            elif u.path == "/nhat-ky-sheet/khach-hang/":
                page = open(os.path.join(HERE, "modules", "nhat-ky-sheet", "khach-hang", "index.html"), "rb").read()
                self.send(200, self.hide_sales_sidebar(page), "text/html; charset=utf-8")
            elif u.path.startswith("/nhat-ky-sheet/lam-viec-apps/"):
                rel = u.path.rsplit("/", 1)[-1]
                if rel != "kh-ds.js":
                    return self.send(404, {"error": "Không tìm thấy tài nguyên"})
                asset_path = os.path.join(HERE, "modules", "ework", "lam-viec-apps", rel)
                asset = open(asset_path, "rb").read()
                self.send(200, asset, "text/javascript; charset=utf-8")
            elif u.path.startswith("/static/nhat-ky-sheet/"):
                asset = os.path.basename(u.path)
                if asset not in ("manifest.webmanifest", "icon-192.png", "icon-512.png"):
                    return self.send(404, {"error": "Không tìm thấy tài nguyên"})
                asset_path = os.path.join(HERE, "modules", "nhat-ky-sheet", "assets", asset)
                mime = "application/manifest+json; charset=utf-8" if asset.endswith("webmanifest") else "image/png"
                self.send(200, open(asset_path, "rb").read(), mime)
            elif u.path in ("/phieu-ho-tro", "/css/cong-viec"):
                self.send(200, open(PAGE_FILE["phieu_ho_tro.html"], "rb").read(), "text/html; charset=utf-8")
            elif u.path == "/css" or u.path.startswith("/css/"):
                self.serve_css_frontend(u.path)
            elif u.path == "/quan-tri":
                # Quản trị cũ không còn dùng: chỉ còn Quản trị hệ thống trong eWork (nối dữ liệu thật AVANTA).
                self.send_response(302)
                self.send_header("Location", "/ework/#tai-khoan")
                self.send_header("Content-Length", "0")
                self.end_headers()
            elif u.path == "/api/goi-thau":
                path = os.path.join(HERE, "data", "goi_thau.json")
                if not os.path.exists(path):
                    return self.send(404, {"error": "Chưa có dữ liệu gói thầu"})
                self.send(200, open(path, "rb").read())
            elif u.path == "/bao-gia":
                page = open(PAGE_FILE["bao_gia.html"], "rb").read()
                page = self.hide_sales_sidebar(page)
                self.send(200, page, "text/html; charset=utf-8")
            elif u.path == "/api/bao-gia":
                path = os.path.join(HERE, "data", "bao_gia.json")
                if not os.path.exists(path):
                    return self.send(404, {"error": "Chưa có dữ liệu báo giá"})
                self.send(200, open(path, "rb").read())
            elif u.path == "/co-so-y-te":
                page = open(PAGE_FILE["co_so_y_te.html"], "rb").read()
                page = self.hide_sales_sidebar(page)
                self.send(200, page, "text/html; charset=utf-8")
            elif u.path == "/api/co-so-y-te":
                path = os.path.join(HERE, "data", "co_so_y_te.json")
                if not os.path.exists(path):
                    return self.send(404, {"error": "Chưa có dữ liệu cơ sở y tế"})
                self.send(200, open(path, "rb").read())
            elif u.path == "/trung-thau":
                page = open(PAGE_FILE["trung_thau.html"], "rb").read()
                page = self.hide_sales_sidebar(page)
                self.send(200, page, "text/html; charset=utf-8")
            elif u.path in ("/so-sanh", "/so-sanh-duong-huyet"):
                page = open(PAGE_FILE["trung_thau.html"], "rb").read()
                page = self.hide_sales_sidebar(page)
                self.send(200, page, "text/html; charset=utf-8")
            elif u.path == "/api/trung-thau":
                path = os.path.join(HERE, "data", "trung_thau.json")
                if not os.path.exists(path):
                    return self.send(404, {"error": "Chưa có dữ liệu trúng thầu"})
                self.send(200, open(path, "rb").read())
            elif u.path == "/duong-huyet":
                page = open(PAGE_FILE["trung_thau.html"], "rb").read()
                page = self.hide_sales_sidebar(page)
                self.send(200, page, "text/html; charset=utf-8")
            elif u.path == "/api/duong-huyet":
                path = os.path.join(HERE, "data", "duong_huyet.json")
                if not os.path.exists(path):
                    return self.send(404, {"error": "Chưa có dữ liệu đường huyết"})
                self.send(200, open(path, "rb").read())
            elif u.path == "/api/info":
                self.send(200, index_info)
            elif u.path == "/api/latest":
                size = min(200, max(10, int(p.get("size", PAGE))))
                self.send(200, latest(max(1, int(p.get("page", 1))), size))
            elif u.path == "/api/search":
                q = p.get("q", "").strip()
                if not q:
                    return self.send(400, {"error": "Chưa nhập từ khóa"})
                size = min(200, max(10, int(p.get("size", PAGE))))
                self.send(200, search(q, p.get("mode", "tat_ca"), max(1, int(p.get("page", 1))), size))
            elif u.path == "/apps-script.gs":
                self.send(200, open(os.path.join(HERE, "google_apps_script.gs"), "rb").read(), "text/plain; charset=utf-8")
            elif u.path == "/api/detail":
                url = p.get("url", "")
                if not url.startswith(DETAIL_PREFIX):  # chỉ cho phép link chi tiết của vimda
                    return self.send(400, {"error": "Link không hợp lệ"})
                self.send(200, detail(url))
            else:
                self.send(404, {"error": "Không tìm thấy"})
        except Exception as e:
            self.send(502, {"error": f"vimda không phản hồi ({e}). Thử lại sau ít giây."})

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path in ("/hop-dong-app", "/hop-dong-app/") or u.path.startswith("/hop-dong-app/"):
            return self.serve_contract_app(u)
        if u.path == "/api/nhat-ky-sheet":
            return self.nhatky_sheet_proxy()
        if u.path == "/ework" or u.path.startswith(("/ework/", "/api/ework/")):
            return self.serve_ework(u, {})
        if u.path == "/api/auth" and LOCAL_ADMIN:
            p = {k: x[0] for k, x in urllib.parse.parse_qs(u.query).items()}
            return self.local_auth(u, p)
        if LOCAL_ADMIN and not _signed_in(self.headers) and not u.path.startswith(PUBLIC_PREFIXES):
            return self.send(401, {"loi": "Chưa đăng nhập."})
        if u.path == "/api/nhat-ky-ai":
            if not LOCAL_ADMIN:
                return self.send(503, {"error": "AI nhật ký hiện khả dụng trên môi trường deploy."})
            try:
                body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            except (ValueError, TypeError):
                return self.send(400, {"error": "Dữ liệu gửi lên không hợp lệ."})
            key = os.environ.get("GEMINI_API_KEY", "").strip()
            if not key:
                return self.send(503, {"error": "Chưa cấu hình GEMINI_API_KEY cho local server."})
            if body.get("type") not in ("content", "conclusion") or not isinstance(body.get("text"), str) or not body["text"].strip() or len(body["text"]) > 12000:
                return self.send(400, {"error": "Nội dung cần tóm tắt không hợp lệ hoặc quá dài."})
            try:
                model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
                prompt = ("Tóm tắt nội dung làm việc" if body["type"] == "content" else "Rút ra kết luận và việc tiếp theo") + ":\n" + body["text"]
                payload = json.dumps({"system_instruction": {"parts": [{"text": "Viết lại nhật ký bán hàng bằng tiếng Việt theo hướng tóm tắt, trau chuốt. Chắt lọc ý chính, diễn đạt lại bằng câu chữ mới, không bê nguyên văn; bỏ lặp và chi tiết rườm rà. Trả về đoạn văn xuôi tối đa 2 câu, tuyệt đối không dùng gạch đầu dòng, danh sách, tiêu đề hay đánh số. Giữ chính xác tên sản phẩm, số lượng, giá, thời gian, kết quả và việc tiếp theo. Không suy đoán hoặc thêm dữ kiện."}]}, "contents": [{"role": "user", "parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.35, "maxOutputTokens": 300}}).encode()
                request = urllib.request.Request(f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model, safe='')}:generateContent", data=payload, headers={"Content-Type": "application/json", "x-goog-api-key": key})
                with urllib.request.urlopen(request, timeout=30) as response:
                    result = json.loads(response.read())
                summary = "".join(part.get("text", "") for part in result.get("candidates", [{}])[0].get("content", {}).get("parts", [])).strip()
                if not summary: return self.send(502, {"error": "AI không trả về bản tóm tắt."})
                return self.send(200, {"summary": summary})
            except urllib.error.HTTPError as error:
                detail = error.read().decode("utf-8", "replace")[:1200]
                try: detail = json.loads(detail).get("error", {}).get("message", detail)
                except ValueError: pass
                return self.send(502, {"error": f"Gemini từ chối yêu cầu ({error.code}): {detail}"})
            except Exception as error:
                return self.send(502, {"error": f"Không gọi được Gemini: {error}"})
        if self.proxy_css_api():
            return
        # Chuyển dữ liệu sang Apps Script của người dùng (trình duyệt gọi thẳng sẽ bị chặn CORS)
        if self.path == "/api/update":
            started = run_update()
            return self.send(200, {"started": started, "updating": True})
        if self.path != "/api/sheets":
            return self.send(404, {"error": "Không tìm thấy"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            url = body.get("url", "").strip()
            if not SCRIPT_RE.match(url):
                return self.send(400, {"error": "URL Apps Script phải có dạng https://script.google.com/macros/s/…/exec"})
            req = urllib.request.Request(url, data=json.dumps(body["payload"], ensure_ascii=False).encode(),
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=120, context=v.SSL_CTX) as r:
                text = r.read().decode("utf-8", "replace")
            try:
                res = json.loads(text)
            except ValueError:
                return self.send(502, {"error": "Apps Script không trả về JSON — kiểm tra lại đã triển khai dạng Ứng dụng web, quyền truy cập 'Bất kỳ ai'."})
            self.send(200 if res.get("ok") else 502, res)
        except Exception as e:
            self.send(502, {"error": f"Không gửi được tới Google Sheets ({e})"})

    def do_PUT(self):
        if not self.proxy_css_api():
            self.send(404, {"error": "Không tìm thấy"})

    def do_DELETE(self):
        if not self.proxy_css_api():
            self.send(404, {"error": "Không tìm thấy"})

    def log_message(self, fmt, *args):
        if "/api/detail" not in self.path:  # bỏ log từng hồ sơ chi tiết cho đỡ rối
            sys.stderr.write("%s\n" % (fmt % args))
