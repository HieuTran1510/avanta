"""Dữ liệu local: Google Sheet phân công, khách-NV, tiến độ CRM, công việc bán hàng."""
import csv, json, os, unicodedata, urllib.error, urllib.parse, urllib.request
import vimda_scraper as v
import contract
from settings import HERE, LOCAL_EMAIL
def read_google_tab(sid, name, gid=""):
    suffix = f"&gid={urllib.parse.quote(str(gid))}" if gid else f"&sheet={urllib.parse.quote(name)}"
    url = f"https://docs.google.com/spreadsheets/d/{sid}/gviz/tq?tqx=out:csv{suffix}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=25, context=v.SSL_CTX) as r:
            text = r.read().decode("utf-8-sig")
    except urllib.error.HTTPError as e:
        raise ValueError(f"Google Sheets trả HTTP {e.code}; kiểm tra chia sẻ link và tab đang mở.") from e
    if text.lstrip().startswith("<"):
        raise ValueError(f'Tab "{name}" không công khai hoặc không tồn tại.')
    return list(csv.reader(text.splitlines()))


def local_user():
    return {"id": 1, "ten": "Admin Local", "email": LOCAL_EMAIL, "sdt": "", "vai_tro": "admin",
            "ten_vai_tro": "Admin", "trang_thai": "hoat_dong",
            "tabs": list(contract.TABS),
            "kq_nv": "", "cv_nv": "", "ngon_ngu": "vi",
            "reset_token": "", "reset_exp": "",
            "tao_luc": None, "duyet_luc": None, "dang_nhap_cuoi": None}

def crm_thuc_hien():
    """Tổng số lượng trúng thầu theo (mã hàng, khách hàng) để so với mục tiêu CRM."""
    out = {}
    for name in ("trung_thau.json", "duong_huyet.json"):
        try:
            with open(os.path.join(HERE, "data", name), encoding="utf-8") as f:
                d = json.load(f)
        except (OSError, ValueError):
            continue
        cols = [normalize_sales_key(c) for c in d.get("cot", [])] if isinstance(d, dict) else []
        try: i_ma, i_sl, i_kh = cols.index("ma"), cols.index("sl"), cols.index("nha_thau")
        except ValueError: continue
        i_cdt = cols.index("cdt") if "cdt" in cols else -1
        for row in d.get("rows", []) if isinstance(d, dict) else []:
            if not isinstance(row, list) or max(i_ma, i_sl, i_kh) >= len(row): continue
            ma = normalize_sales_key(row[i_ma])
            try: sl = float(str(row[i_sl]).replace(",", "") or 0)
            except (ValueError, TypeError): continue
            if not ma or sl <= 0: continue
            for khach in str(row[i_kh] or "").split(";"):
                khach = khach.strip()
                if not khach: continue
                key = ma + "|" + normalize_sales_key(khach)
                out[key] = out.get(key, 0) + sl
                if i_cdt >= 0 and i_cdt < len(row):
                    ck = ma + "|" + normalize_sales_key(row[i_cdt])
                    out[ck] = out.get(ck, 0) + sl
    return out


def normalize_sales_key(value):
    value = unicodedata.normalize("NFD", str(value or "").casefold().replace("đ", "d"))
    return "".join(c for c in value if unicodedata.category(c) != "Mn").strip()


def build_local_sales_work(config, store, saved):
    offers = []
    try:
        with open(os.path.join(HERE, "data", "goi_thau.json"), encoding="utf-8") as f:
            raw = json.load(f)
            offers = raw.get("goi", []) if isinstance(raw, dict) else []
            update_time = raw.get("cap_nhat", "") if isinstance(raw, dict) else ""
    except (OSError, ValueError):
        update_time = ""

    assignment = config.get("phan_cong_data", {}) if isinstance(config.get("phan_cong_data"), dict) else {}
    employees = assignment.get("nv", []) if isinstance(assignment.get("nv"), list) else []
    hospitals = assignment.get("cs", []) if isinstance(assignment.get("cs"), list) else []
    customers = store.get("khach_nv", []) if isinstance(store.get("khach_nv"), list) else []
    employee_names = list(dict.fromkeys(
        [str(x.get("ten", "")).strip() for x in employees if isinstance(x, dict) and str(x.get("ten", "")).strip()]
        + [str(x.get("nv", "")).strip() for x in customers if isinstance(x, dict) and str(x.get("nv", "")).strip()]
    ))
    saved_by_id = saved.get("by_ma", {}) if isinstance(saved.get("by_ma"), dict) else {}
    jobs = []
    for offer in offers if isinstance(offers, list) else []:
        if not isinstance(offer, dict) or not str(offer.get("ma", "")).strip():
            continue
        buyer = str(offer.get("cdt", ""))
        buyer_key = normalize_sales_key(buyer)
        auto_employee = ""
        for row in hospitals:
            if not isinstance(row, (list, tuple)) or len(row) < 3:
                continue
            hospital_key = normalize_sales_key(row[0])
            employee = str(row[2] or "").strip()
            if hospital_key and employee and (hospital_key == buyer_key or (len(hospital_key) >= 8 and (hospital_key in buyer_key or buyer_key in hospital_key))):
                auto_employee = employee
                break
        updates = saved_by_id.get(str(offer["ma"]), {})
        updates = updates if isinstance(updates, dict) else {}
        products = offer.get("hang_hoa", [])
        jobs.append({
            "ma": str(offer.get("ma", "")), "ten": str(offer.get("ten", "")), "cdt": buyer,
            "tinh": str(offer.get("tinh", "")), "han": str(offer.get("han", "")),
            "gia_goi": offer.get("gia_goi"), "link": str(offer.get("link", "")),
            "hang": [{"ten": str(x.get("ten", "")), "nhom": str(x.get("nhom", "")), "sl": x.get("sl"), "dvt": str(x.get("dvt", ""))}
                     for x in products if isinstance(x, dict)] if isinstance(products, list) else [],
            "nv": updates.get("nv", auto_employee), "tu_dong": bool(auto_employee), "con_tren_web": True,
            "khach": updates.get("khach", ""), "tham_gia": updates.get("tham_gia", ""),
            "san_pham": updates.get("san_pham", []), "ket_qua": updates.get("ket_qua", ""),
            "ghi_chu": updates.get("ghi_chu", ""), "sua_luc": updates.get("sua_luc", ""),
            "sua_boi": updates.get("sua_boi", "")
        })
    return {
        "viec": jobs, "nv": employee_names, "khach": customers,
        "toi": str((store.get("tai_khoan") or {}).get("cv_nv", "")),
        "la_ql": True, "cap_nhat": update_time,
        "phan_cong": {"co_link": bool(config.get("phan_cong_data")), "loi": config.get("phan_cong_loi", "")}
    }

