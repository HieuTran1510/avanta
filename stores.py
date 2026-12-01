"""Một helper lưu/nạp JSON duy nhất cho các kho dữ liệu local.

Mỗi kho là atomic (ghi .tmp rồi os.replace) và fail-closed: file mất, hỏng,
hoặc sai kiểu thì trả về bản sạch thay vì đẩy dữ liệu rác vào API.
Khóa đồng thời vẫn do caller giữ (sales_work_lock / crm_lock).
"""
import json
import os
from copy import deepcopy


class JsonStore:
    def __init__(self, path, default, normalize=None):
        self.path = path
        self.default = deepcopy(default)
        self.normalize = normalize

    def load(self):
        try:
            with open(self.path, encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, ValueError):
            return deepcopy(self.default)
        if not isinstance(data, type(self.default)):
            return deepcopy(self.default)
        return self.normalize(data) if self.normalize else data

    def save(self, data):
        folder = os.path.dirname(self.path)
        if folder:
            os.makedirs(folder, exist_ok=True)
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
        os.replace(tmp, self.path)
