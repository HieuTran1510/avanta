"""Local Gemini assistant for TRA tender-results data. API keys come only from env."""
import datetime
import json
import os
import urllib.error
import urllib.parse
import urllib.request
import unicodedata
from collections import defaultdict

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
DEFAULT_MODEL = "gemini-3.5-flash-lite"


class AIError(RuntimeError):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


FIELD_MAP = {
    "cdt": "cdt", "tinh": "tinh", "nhom": "nhom", "hang": "hang_chuan",
    "nha_thau": "nha_thau", "xuat_xu": "xuat_xu", "ten": "ten", "thang": "_thang", "nam": "_nam",
}
FILTER_FIELDS = ("cdt", "tinh", "nhom", "hang", "nha_thau", "xuat_xu", "ten", "ma")


def _fold(value):
    value = unicodedata.normalize("NFD", str(value or "").casefold().replace("đ", "d"))
    return "".join(ch for ch in value if unicodedata.category(ch) != "Mn").strip()


def _num(value):
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _read_doc(root, filename, kind):
    try:
        with open(os.path.join(root, "data", filename), encoding="utf-8") as f:
            doc = json.load(f)
        if not isinstance(doc, dict) or not isinstance(doc.get("cot"), list) or not isinstance(doc.get("rows"), list):
            return None
        return {"loai": kind, "nam": str(doc.get("nam", "")), "cot": doc["cot"], "rows": doc["rows"], "nhom": doc.get("nhom", [])}
    except (OSError, ValueError):
        return None


def _load_rows(root):
    year = datetime.datetime.now().year
    docs, seen = [], set()
    for kind, stem in (("test", "trung_thau"), ("duong_huyet", "duong_huyet")):
        for suffix in ("", f"_{year}", f"_{year - 1}", f"_{year - 2}"):
            doc = _read_doc(root, stem + suffix + ".json", kind)
            if not doc:
                continue
            key = (kind, doc["nam"])
            if key not in seen:
                docs.append(doc)
                seen.add(key)
    rows, groups = [], []
    for doc in docs:
        columns = doc["cot"]
        indexes = {name: i for i, name in enumerate(columns)}
        if doc["loai"] == "test" and doc.get("nam") == str(year):
            groups = doc.get("nhom", []) or []
        for row in doc["rows"]:
            if not isinstance(row, list):
                continue
            item = {col: row[i] if i < len(row) else "" for col, i in indexes.items()}
            item["loai"] = doc["loai"]
            item["_nam"] = str(item.get("ngay", ""))[:4] or doc["nam"]
            item["_thang"] = str(item.get("ngay", ""))[:7]
            item["_gt"] = _num(item.get("sl")) * _num(item.get("don_gia"))
            item["_hang"] = " ".join(str(item.get(k, "")) for k in ("hang", "hang_chuan", "nhan"))
            rows.append(item)
    return rows, groups


def _matches(rows, args):
    args = args if isinstance(args, dict) else {}
    out = []
    for row in rows:
        if args.get("loai") and row.get("loai") != args["loai"]:
            continue
        if args.get("nam") and row.get("_nam") != str(args["nam"]):
            continue
        if args.get("tu_ngay") and str(row.get("ngay", "")) < str(args["tu_ngay"]):
            continue
        if args.get("den_ngay") and str(row.get("ngay", "")) > str(args["den_ngay"]):
            continue
        ok = True
        for key in FILTER_FIELDS:
            val = str(args.get(key, "") or "").strip()
            if not val:
                continue
            field = "_hang" if key == "hang" else key
            if _fold(val) not in _fold(row.get(field, "")):
                ok = False
                break
        if ok:
            out.append(row)
    return out


def _stats(rows, args):
    selected = _matches(rows, args)
    result = {"bo_loc": {k: args[k] for k in FILTER_FIELDS if args.get(k)},
              "tong": {"so_dong": len(selected), "so_goi": len({r.get("ma") for r in selected}),
                       "gia_tri_vnd": round(sum(r.get("_gt", 0) for r in selected)),
                       "so_luong": round(sum(_num(r.get("sl")) for r in selected)),
                       "so_test": round(sum(_num(r.get("sl_test")) for r in selected))}}
    by = args.get("nhom_theo")
    if by not in FIELD_MAP:
        return result
    groups = defaultdict(lambda: {"so_dong": 0, "goi": set(), "gia_tri_vnd": 0, "so_luong": 0, "so_test": 0, "gia": []})
    for row in selected:
        values = str(row.get("nha_thau", "")).split("; ") if by == "nha_thau" else [row.get(FIELD_MAP[by], "")]
        for value in values:
            name = str(value or "(trống)")
            g = groups[name]
            g["so_dong"] += 1
            g["goi"].add(row.get("ma"))
            g["gia_tri_vnd"] += row.get("_gt", 0)
            g["so_luong"] += _num(row.get("sl"))
            g["so_test"] += _num(row.get("sl_test"))
            if _num(row.get("don_gia")):
                g["gia"].append(_num(row["don_gia"] ))
    sort_by = args.get("sap_xep") if args.get("sap_xep") in ("so_dong", "so_test") else "gia_tri_vnd"
    results = []
    for name, g in groups.items():
        results.append({"ten": name, "so_dong": g["so_dong"], "so_goi": len(g["goi"]),
                        "gia_tri_vnd": round(g["gia_tri_vnd"]), "so_luong": round(g["so_luong"]),
                        "so_test": round(g["so_test"]), "don_gia_min": min(g["gia"]) if g["gia"] else None,
                        "don_gia_max": max(g["gia"]) if g["gia"] else None})
    results.sort(key=lambda x: x[sort_by], reverse=True)
    result.update({"nhom_theo": by, "so_nhom": len(results), "nhom": results[:min(max(int(args.get("so_nhom") or 15), 1), 50)]})
    return result


def _find_rows(rows, args):
    selected = _matches(rows, args)
    sort = args.get("sap_xep", "moi_nhat")
    key = {"don_gia_tang": lambda r: _num(r.get("don_gia")),
           "don_gia_giam": lambda r: -_num(r.get("don_gia")),
           "gia_tri_giam": lambda r: -_num(r.get("_gt"))}.get(sort, lambda r: str(r.get("ngay", "")))
    selected.sort(key=key, reverse=sort == "moi_nhat")
    fields = ("ma", "ngay", "cdt", "tinh", "nhom", "ten", "hang_chuan", "nhan", "xuat_xu", "dvt", "sl", "don_gia", "nha_thau", "hinh_thuc")
    return {"bo_loc": {k: args[k] for k in FILTER_FIELDS if args.get(k)}, "tong_so_dong": len(selected),
            "dong": [{"hang": r.get("hang_chuan") or r.get("hang"), "gia_tri_vnd": round(r.get("_gt", 0)), **{k: r.get(k) for k in fields if k != "hang_chuan"}} for r in selected[:min(max(int(args.get("so_dong") or 20), 1), 40)]]}


def _tool_declarations():
    filters = {k: {"type": "STRING"} for k in FILTER_FIELDS + ("loai", "nam", "tu_ngay", "den_ngay")}
    return [
        {"name": "thong_ke", "description": "Tổng hợp số dòng, số gói, giá trị và nhóm thống kê kết quả trúng thầu.",
         "parameters": {"type": "OBJECT", "properties": {**filters,
             "nhom_theo": {"type": "STRING", "enum": list(FIELD_MAP)},
             "sap_xep": {"type": "STRING", "enum": ["gia_tri_vnd", "so_dong", "so_test"]},
             "so_nhom": {"type": "INTEGER"}}}},
        {"name": "tim_dong", "description": "Tra cứu từng dòng kết quả trúng thầu, giá và nhà thầu.",
         "parameters": {"type": "OBJECT", "properties": {**filters,
             "sap_xep": {"type": "STRING", "enum": ["moi_nhat", "don_gia_tang", "don_gia_giam", "gia_tri_giam"]},
             "so_dong": {"type": "INTEGER"}}}},
    ]


def answer(root, messages):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise AIError(503, "Chưa có GEMINI_API_KEY trong môi trường chạy local. Hãy đặt biến môi trường rồi khởi động lại py app.py.")
    if not isinstance(messages, list):
        raise AIError(400, "Danh sách câu hỏi không hợp lệ.")
    rows, groups = _load_rows(root)
    years = sorted({r.get("_nam", "") for r in rows})
    today = datetime.date.today().isoformat()
    system = ("Bạn là trợ lý phân tích kết quả trúng thầu test nhanh và đường huyết cho công ty kinh doanh thiết bị y tế. "
              "Luôn trả lời tiếng Việt, ngắn gọn, đúng trọng tâm; số liệu phải lấy từ công cụ, không bịa. "
              "Câu hỏi có số liệu phải gọi thong_ke hoặc tim_dong trước khi trả lời. Tiền viết dạng 1.234.567 đ. "
              "Khi liệt kê nhiều mục dùng bảng Markdown ngắn. Nếu 0 dòng, nới bộ lọc trước khi kết luận. "
              f"Các năm có dữ liệu: {', '.join(years)}. Hôm nay: {today}. Nhóm hàng Test: {'; '.join(map(str, groups))}. "
              "Người dùng local là quản trị viên có quyền xem toàn bộ dữ liệu. Chỉ trả lời các câu hỏi thuộc dữ liệu kết quả trúng thầu.")
    contents = []
    for m in messages[-12:]:
        if not isinstance(m, dict) or m.get("role") not in ("user", "assistant") or not isinstance(m.get("content"), str):
            continue
        text = m["content"].strip()[:4000]
        if text:
            contents.append({"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": text}]})
    while contents and contents[0]["role"] != "user":
        contents.pop(0)
    if not contents or contents[-1]["role"] != "user":
        raise AIError(400, "Thiếu câu hỏi mới.")
    model = os.environ.get("GEMINI_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL
    url = API_URL.format(model=urllib.parse.quote(model, safe=""))
    for _ in range(8):
        payload = {"systemInstruction": {"parts": [{"text": system}]}, "contents": contents,
                   "tools": [{"functionDeclarations": _tool_declarations()}],
                   "generationConfig": {"maxOutputTokens": 4000}}
        req = urllib.request.Request(url, data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                                     headers={"Content-Type": "application/json", "x-goog-api-key": api_key}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                data = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            message = exc.read().decode("utf-8", "replace")
            if exc.code == 429:
                raise AIError(429, "Đã hết lượt AI miễn phí trong lúc này. Thử lại sau ít phút.") from exc
            if exc.code in (400, 401, 403):
                raise AIError(503, f"Gemini từ chối yêu cầu ({exc.code}). Kiểm tra GEMINI_API_KEY và quyền truy cập model.") from exc
            raise AIError(502, f"Gemini tạm thời không phản hồi ({exc.code}).") from exc
        candidate = (data.get("candidates") or [{}])[0].get("content") or {}
        parts = candidate.get("parts") or []
        if not parts:
            return {"tra_loi": "Xin lỗi, tôi chưa tạo được câu trả lời. Hãy thử hỏi lại."}
        contents.append({"role": "model", "parts": parts})
        calls = [p["functionCall"] for p in parts if isinstance(p, dict) and isinstance(p.get("functionCall"), dict)]
        if not calls:
            text = "".join(p.get("text", "") for p in parts if isinstance(p, dict) and p.get("text") and not p.get("thought")).strip()
            return {"tra_loi": text or "Chưa có câu trả lời, anh/chị hỏi lại giúp tôi."}
        responses = []
        for call in calls:
            name, args = call.get("name", ""), call.get("args", {})
            result = _stats(rows, args) if name == "thong_ke" else _find_rows(rows, args) if name == "tim_dong" else {"loi": "Không có công cụ " + name}
            response = {"name": name, "response": result}
            if call.get("id"):
                response["id"] = call["id"]
            responses.append({"functionResponse": response})
        contents.append({"role": "user", "parts": responses})
    return {"tra_loi": "Câu hỏi cần tra quá nhiều bước, anh/chị hỏi cụ thể hơn giúp tôi."}
