"""Bộ đệm chi tiết: ảnh nền + nhật ký append-only.

Mỗi chi tiết mới chỉ thêm một dòng vào .jsonl nên không bao giờ phải ghi lại
toàn bộ app_cache.json (9 MB) trên đường request. Ảnh nền được gom lại (compact)
ở nền hoặc lúc tắt server; khi khởi động replay nhật ký lên ảnh nền.
"""
import json
import os


def read_base(path):
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def replay(base, journal_path):
    """Trả về dict mới = ảnh nền + các cặp key/value trong journal."""
    out = dict(base)
    try:
        with open(journal_path, encoding="utf-8") as f:
            for line in f:
                try:
                    item = json.loads(line)
                except ValueError:
                    continue  # dòng hỏng -> bỏ qua, không làm hỏng cả bộ đệm
                if not isinstance(item, dict):
                    continue
                for key, value in item.items():
                    out[key] = value
    except OSError:
        pass
    return out


def append(journal_path, key, value):
    folder = os.path.dirname(journal_path)
    if folder:
        os.makedirs(folder, exist_ok=True)
    with open(journal_path, "a", encoding="utf-8") as f:
        f.write(json.dumps({key: value}, ensure_ascii=False) + "\n")


def line_count(journal_path):
    try:
        with open(journal_path, "rb") as f:
            return sum(1 for _ in f)
    except OSError:
        return 0


def should_compact(journal_path, limit):
    return line_count(journal_path) >= limit


def compact(base_path, journal_path, data):
    """Ghi ảnh nền mới rồi mới cắt journal — thứ tự này tránh mất dữ liệu."""
    folder = os.path.dirname(base_path)
    if folder:
        os.makedirs(folder, exist_ok=True)
    tmp = base_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, base_path)
    with open(journal_path, "w", encoding="utf-8"):
        pass
