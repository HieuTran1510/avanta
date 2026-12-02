"""Dịch vụ VIMDA: giới hạn tải, cache, kho index, tìm kiếm, cập nhật nền."""
import argparse, gzip, json, os, sys, threading, time, unicodedata, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import vimda_scraper as v
import cache_journal
from settings import HERE, STATE_DIR, PAGE, DETAIL_PREFIX, UPDATE_EVERY, VN_TZ
# vimda giới hạn theo IP (đo thực tế): cho gửi dồn ~12-15 request, sau đó ~1 request / 2-3 giây;
# vượt mức thì trả 503 vài giây. Dùng "xô token" mô phỏng đúng giới hạn đó để không bị chặn:
#  - xô chứa tối đa BURST lượt, tự đầy lại REFILL lượt/giây
#  - tìm kiếm (danh sách) được ưu tiên: request chi tiết phải chừa lại RESERVE lượt cho tìm kiếm
#  - vẫn gặp 503 thì xả xô và cả app nghỉ một lúc
BURST, REFILL, RESERVE = 10.0, 0.4, 2.0
search_slots = threading.BoundedSemaphore(2)
detail_slots = threading.BoundedSemaphore(3)
bucket_lock = threading.Lock()
tokens, last_refill = BURST, time.time()
pause_until = 0.0


def take_token(kind):
    global tokens, last_refill
    need = 1.0 if kind == "search" else 1.0 + RESERVE
    while True:
        with bucket_lock:
            now = time.time()
            if now >= pause_until:
                tokens = min(BURST, tokens + (now - last_refill) * REFILL)
                last_refill = now
                if tokens >= need:
                    tokens -= 1.0
                    return
            wait = max(pause_until - now, (need - tokens) / REFILL, 0.05)
        time.sleep(min(wait, 1.0))


def exclusive(url):
    # p_p_state=exclusive: vimda chỉ trả phần dữ liệu, bỏ khung giao diện -> nhẹ & nhanh hơn
    return url.replace("p_p_state=normal", "p_p_state=exclusive", 1)


def fetch(url, kind="detail"):
    global pause_until, tokens, last_refill
    slots = search_slots if kind == "search" else detail_slots
    with slots:
        for attempt in range(6):
            take_token(kind)
            try:
                req = urllib.request.Request(url, headers={"User-Agent": v.UA, "Accept-Encoding": "gzip"})
                with urllib.request.urlopen(req, timeout=90, context=v.SSL_CTX) as r:
                    data = r.read()
                    if r.headers.get("Content-Encoding") == "gzip":
                        data = gzip.decompress(data)
                return data.decode("utf-8", "replace")
            except urllib.error.HTTPError as e:
                if e.code not in (429, 500, 502, 503, 504) or attempt == 5:
                    raise
                with bucket_lock:
                    tokens, last_refill = 0.0, time.time() + 5 * (attempt + 1)
                    pause_until = max(pause_until, time.time() + 5 * (attempt + 1))
                print(f"vimda bận ({e.code}) — tạm nghỉ {5 * (attempt + 1)} giây", file=sys.stderr)
            except (urllib.error.URLError, TimeoutError):
                if attempt == 5:
                    raise
                time.sleep(3)


def detail_key(url):
    """Khoá bộ nhớ đệm theo mã hồ sơ + mã văn bản (link chi tiết có nhiều tham số thay đổi theo lần tìm)."""
    q = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
    ho_so, van_ban = q.get(v.NS + "hoSoId", [""])[0], q.get(v.NS + "vanBanId", [""])[0]
    return f"{ho_so}|{van_ban}" if ho_so and van_ban else url


def detail_url(url):
    """Link chi tiết gọn: chỉ giữ các tham số cần thiết, dạng exclusive."""
    q = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
    keep = {k: q[k][0] for k in ("hoSoId", "vanBanId", "doanhNghiepId", "jspPage")
            for k in [v.NS + k] if k in q}
    if len(keep) < 4:
        return exclusive(url)
    return DETAIL_PREFIX + urllib.parse.urlencode({
        "p_p_id": "vanbancongbo_WAR_trangthietbiyteportlet", "p_p_lifecycle": "0",
        "p_p_state": "exclusive", "p_p_mode": "view", **keep})


CACHE_PATH = os.path.join(STATE_DIR, "app_cache.json")
JOURNAL_PATH = CACHE_PATH + "l"          # app_cache.jsonl
JOURNAL_LIMIT = 400                      # dòng trước khi gom ảnh nền ở nền

_detail_base = {}
for path in (os.path.join(HERE, v.CACHE_FILE), CACHE_PATH):  # nạp cả bộ đệm của script tải hàng loạt
    for k, d in cache_journal.read_base(path).items():
        _detail_base[detail_key(k) if k.startswith("http") else k] = d
detail_cache = cache_journal.replay(_detail_base, JOURNAL_PATH)


# ---------- Kho dữ liệu dựng sẵn (build_index.py) -> tìm theo hãng / chủ sở hữu ----------
INDEX_FILE = os.path.join(HERE, "data", "tbyt_index.json.gz")
if not os.path.exists(INDEX_FILE):  # cho phép đặt file ngay thư mục gốc (khi tải lên GitHub bằng kéo thả)
    INDEX_FILE = os.path.join(HERE, "tbyt_index.json.gz")
DETAIL_FIELDS = ("Tên thương mại", "Hãng / cơ sở sản xuất", "Nước sản xuất", "Chủ sở hữu")
INDEX_COLS = ["Số công bố / số lưu hành", "Mã hồ sơ", "Thủ tục", "Ngày công bố", "Công ty công bố",
              "Tên sản phẩm (TBYT)", *DETAIL_FIELDS[:2], "Chủ sở hữu", "Trạng thái", "File công bố", "Link chi tiết"]


def norm(s):
    s = unicodedata.normalize("NFD", s or "").replace("đ", "d").replace("Đ", "D")
    return "".join(c for c in s if unicodedata.category(c) != "Mn").lower()


def date_key(d):
    """'07/10/2026' -> '2026-10-07' để so sánh/sắp xếp."""
    p = (d or "").split("/")
    return f"{p[2]}-{p[1]}-{p[0]}" if len(p) == 3 else ""


index_rows, index_maker, index_info = [], [], {"count": 0, "built": None}
if os.path.exists(INDEX_FILE):
    try:
        data = json.load(gzip.open(INDEX_FILE, "rt", encoding="utf-8"))
        cols = data["cols"]
        for a in data["rows"]:
            r = dict(zip(cols, a))
            index_rows.append(r)
            index_maker.append(norm(r["Hãng / cơ sở sản xuất"] + " | " + r["Chủ sở hữu"]))
            detail_cache.setdefault(detail_key(r["Link chi tiết"]), {k: r.get(k, "") for k in DETAIL_FIELDS})
        index_rows.sort(key=lambda r: date_key(r["Ngày công bố"]), reverse=True)
        index_maker = [norm(r["Hãng / cơ sở sản xuất"] + " | " + r["Chủ sở hữu"]) for r in index_rows]
        index_info = {"count": len(index_rows), "built": data.get("built"), "complete_from": data.get("complete_from")}
        newest = index_rows[0].get("Ngày công bố") if index_rows else None
        print(f"Đã nạp kho dữ liệu: {len(index_rows):,} hồ sơ (đóng gói {data.get('built')}; mới nhất {newest})", file=sys.stderr)
    except Exception as e:
        print(f"Không nạp được kho dữ liệu: {e}", file=sys.stderr)


# ---------- Tự cập nhật hồ sơ mới công bố trên vimda ----------
UPDATE_EVERY = int(os.environ.get("UPDATE_EVERY", 0))   # giây; 0 = tắt, chỉ cập nhật khi bấm nút (POST /api/update)
VN_TZ = 7 * 3600
update_lock = threading.Lock()


def today_vn():
    return time.strftime("%d/%m/%Y", time.gmtime(time.time() + VN_TZ))


def refresh_info(checked=None):
    today = today_vn()
    index_info.update(count=len(index_rows),
                      today=sum(1 for r in index_rows if r["Ngày công bố"] == today),
                      newest=index_rows[0]["Ngày công bố"] if index_rows else None)
    if checked:
        index_info["checked"] = checked


def save_index():
    """Persist latest index atomically so startup updates survive restarts."""
    os.makedirs(os.path.dirname(INDEX_FILE), exist_ok=True)
    tmp = INDEX_FILE + ".tmp"
    payload = {"cols": INDEX_COLS, "built": time.strftime("%d/%m/%Y %H:%M", time.gmtime(time.time() + VN_TZ)),
               "complete_from": index_info.get("complete_from"),
               "rows": [[r.get(col, "") for col in INDEX_COLS] for r in index_rows]}
    with gzip.open(tmp, "wt", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, INDEX_FILE)


def update_once():
    """Đọc các trang mới nhất của vimda, thêm hồ sơ có sản phẩm chưa có trong kho (kèm hãng / chủ sở hữu).
    Dừng khi gặp hồ sơ cũ hơn ngày mới nhất trong kho 3 ngày (phần cũ do build_index.py lo)."""
    global index_rows, index_maker
    known = {detail_key(r["Link chi tiết"]) for r in index_rows}
    newest = max((date_key(r["Ngày công bố"]) for r in index_rows), default="")
    stop_before = ""
    if newest:
        t = time.mktime(time.strptime(newest, "%Y-%m-%d")) - 3 * 86400
        stop_before = time.strftime("%Y-%m-%d", time.localtime(t))
    a = argparse.Namespace(keyword=None, cong_ty=None, ten_tbyt=None, tu=None, den=None)
    fresh = []
    for page in range(1, 11):  # tối đa 2.000 hồ sơ mới mỗi lần
        _, rows = v.parse_live_list(fetch(exclusive(v.list_url(page, a, delta=200)), "search"))
        if not rows:
            break
        old = 0
        for r in rows:
            if stop_before and date_key(r["Ngày công bố"]) < stop_before:
                old += 1
                continue
            if r["Tên sản phẩm (TBYT)"] and r["Link chi tiết"] and detail_key(r["Link chi tiết"]) not in known:
                fresh.append(r)
        if old or not stop_before:
            break
    added = []
    for r in fresh:
        try:
            d = detail(r["Link chi tiết"])
        except Exception as e:
            print(f"Cập nhật: bỏ qua {r['Mã hồ sơ']} ({e})", file=sys.stderr)
            continue
        x = {k: r.get(k, "") for k in ("Số công bố / số lưu hành", "Mã hồ sơ", "Thủ tục", "Ngày công bố",
                                      "Công ty công bố", "Tên sản phẩm (TBYT)", "Trạng thái", "File công bố", "Link chi tiết")}
        x.update({k: d.get(k, "") for k in DETAIL_FIELDS})
        added.append(x)
    if added:
        rows = sorted(added + index_rows, key=lambda r: date_key(r["Ngày công bố"]), reverse=True)
        maker = [norm(r["Hãng / cơ sở sản xuất"] + " | " + r["Chủ sở hữu"]) for r in rows]
        index_rows, index_maker = rows, maker   # đổi cả khối một lần, người đang tìm không bị lỗi
        save_index()
    refresh_info(time.strftime("%d/%m/%Y %H:%M", time.gmtime(time.time() + VN_TZ)))
    print(f"Cập nhật vimda: +{len(added)} hồ sơ mới (kho {len(index_rows):,}; mới nhất {index_info.get('newest')})", file=sys.stderr, flush=True)
    return len(added)


def run_update():
    """Cập nhật theo lệnh (nút "Cập nhật ngay"): chạy nền, trạng thái báo qua /api/info."""
    if not update_lock.acquire(blocking=False):
        return False
    index_info["updating"] = True

    def job():
        try:
            n = update_once()
            index_info["last_added"] = n
            index_info.pop("update_error", None)
        except Exception as e:
            index_info["update_error"] = str(e)
            print(f"Cập nhật vimda lỗi: {e}", file=sys.stderr, flush=True)
        finally:
            index_info["updating"] = False
            update_lock.release()
    threading.Thread(target=job, daemon=True).start()
    return True


def updater():
    # Check source once at startup; then honor configured interval (0 disables repeats).
    try:
        if update_lock.acquire(blocking=False):
            try:
                n = update_once()
                index_info["last_added"] = n
                index_info.pop("update_error", None)
            finally:
                update_lock.release()
    except Exception as e:
        index_info["update_error"] = str(e)
        print(f"Cập nhật vimda lúc khởi động lỗi: {e}", file=sys.stderr, flush=True)
    while UPDATE_EVERY:
        try:
            with update_lock:
                update_once()
        except Exception as e:
            print(f"Cập nhật vimda lỗi: {e}", file=sys.stderr, flush=True)
        time.sleep(UPDATE_EVERY)


def latest(page, size):
    a = argparse.Namespace(keyword=None, cong_ty=None, ten_tbyt=None, tu=None, den=None)
    total, rows = v.parse_live_list(fetch(exclusive(v.list_url(page, a, delta=size)), "search"))
    for row in rows:
        key = detail_key(row["Link chi tiết"])
        if key in detail_cache:
            row["_d"] = detail_cache[key]
    exact = total is not None
    total = total if exact else len(rows) + (page - 1) * size
    return {"total": total, "more": len(rows) == size and (not exact or total > page * size), "rows": rows, "exact": exact}


def search_maker(q, page, size):
    """Tìm trong kho dựng sẵn theo hãng sản xuất / chủ sở hữu (không cần gọi vimda)."""
    nq = norm(q.strip())
    hits = [i for i, m in enumerate(index_maker) if nq in m]
    part = hits[(page - 1) * size: page * size]
    rows = []
    for i in part:
        r = dict(index_rows[i])
        r["_d"] = {k: r.pop(k, "") for k in DETAIL_FIELDS}
        rows.append(r)
    return {"total": len(hits), "more": len(hits) > page * size, "rows": rows, "exact": True}


search_cache = {}  # (field, q, page, size) -> (thời điểm, kết quả); giữ 30 phút để không gọi lại vimda


def search_one(field, q, page, size=PAGE):
    a = argparse.Namespace(keyword=None, cong_ty=None, ten_tbyt=None, tu=None, den=None)
    setattr(a, field, q)
    total, rows = v.parse_live_list(fetch(exclusive(v.list_url(page, a, delta=size)), "search"))
    for r in rows:
        r["_khop"] = field
    if total is None:  # vimda không in tổng khi chỉ có 1 trang
        total = len(rows) + (page - 1) * size
    return total, rows


def search(q, mode, page, size=PAGE):
    if mode == "hang":
        return search_maker(q, page, size)
    fields = {"san_pham": ["ten_tbyt"], "cong_ty": ["cong_ty"], "so": ["keyword"]}.get(
        mode, ["ten_tbyt", "cong_ty"])
    results = [search_one(fields[0], q, page, size)] if len(fields) == 1 else []
    if len(fields) > 1:
        results = [search_one(field, q, page, size) for field in fields]
    seen, rows, total, more = set(), [], 0, False
    for t, rs in results:
        total += t
        more = more or t > page * size
        for r in rs:
            key = (r["Mã hồ sơ"], r["Số công bố / số lưu hành"])
            if key not in seen:
                seen.add(key)
                rows.append(r)
    rows.sort(key=lambda r: "/".join(reversed(r["Ngày công bố"].split("/"))), reverse=True)
    # gắn sẵn hãng sản xuất nếu đã có trong bộ nhớ đệm / kho -> trang hiện ngay, khỏi gọi vimda
    rows = [dict(r, _d=detail_cache[k]) if (k := detail_key(r["Link chi tiết"])) in detail_cache else r for r in rows]
    return {"total": total, "more": more or any(len(rs) == size for _, rs in results), "rows": rows}


cache_lock = threading.Lock()


def save_cache():
    """Tương thích lời gọi cũ — mỗi chi tiết đã được append ngay khi phát hiện."""
    return None


def compact_cache():
    """Gom ảnh nền + cắt journal. Chỉ gọi lúc tắt server hoặc khi journal đầy."""
    with cache_lock:
        cache_journal.compact(CACHE_PATH, JOURNAL_PATH, detail_cache)


def _compact_in_background():
    def job():
        try:
            compact_cache()
        except Exception as e:
            print(f"Gom cache lỗi: {e}", file=sys.stderr, flush=True)
    threading.Thread(target=job, daemon=True).start()


def detail(url):
    key = detail_key(url)
    if key not in detail_cache:
        d = v.parse_detail(fetch(detail_url(url)))
        with cache_lock:
            detail_cache[key] = d
            cache_journal.append(JOURNAL_PATH, key, d)
            if cache_journal.should_compact(JOURNAL_PATH, JOURNAL_LIMIT):
                _compact_in_background()
    return detail_cache[key]
