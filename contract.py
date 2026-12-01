"""Bản Python của hợp đồng dữ liệu dùng chung với api/*.js.

Không import app.py ở đây: contract phải nạp được trong test mà không kích hoạt
cache 9 MB, index 48k dòng hay bất kỳ request mạng nào.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))

with open(os.path.join(HERE, "contract.json"), encoding="utf-8") as _f:
    DATA = json.load(_f)

VERSION = DATA["version"]
TABS = tuple(DATA["tabs"])
MIDDLEWARE_THEM = tuple(DATA["middleware_them"])

CRM = DATA["crm"]
CRM_ACTIONS = CRM["action"]
CRM_KEYS = tuple(CRM["khoa_du_lieu"])
CRM_BANGS = tuple(CRM["bang"])

# app.py chỉ cần giới hạn độ dài; kieu/bat_buoc dùng ở lớp API và test.
CRM_LIMITS = {bang: {field: spec["toi_da"] for field, spec in cfg["truong"].items()}
              for bang, cfg in CRM["bang"].items()}
CRM_REQUIRED = {bang: tuple(field for field, spec in cfg["truong"].items() if spec.get("bat_buoc"))
                for bang, cfg in CRM["bang"].items()}

CONG_VIEC = DATA["cong_viec"]
CV_ACTIONS = CONG_VIEC["action"]
CV_LUU_TRUONG = tuple(CONG_VIEC["luu_truong"])
CV_ENUMS = {k: tuple(v) for k, v in CONG_VIEC["gia_tri_hop_le"].items()}

NGUOI_DUNG = DATA["nguoi_dung"]
ND_ACTIONS = NGUOI_DUNG["action"]
ND_KEYS = tuple(NGUOI_DUNG["khoa_du_lieu"])
ND_LIMITS = {field: spec["toi_da"] for field, spec in NGUOI_DUNG["truong"].items()}
ND_REQUIRED = tuple(f for f, s in NGUOI_DUNG["truong"].items() if s.get("bat_buoc"))
ND_ENUMS = {k: tuple(v) for k, v in NGUOI_DUNG["gia_tri_hop_le"].items()}
