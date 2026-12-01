"""Hợp đồng dữ liệu giữa app.py (local/Render) và api/*.js (Vercel).

Chạy: python3 -m unittest discover -s tests -v
Không import app.py: việc đó nạp 9 MB cache + 48k dòng index và gọi mạng.
"""
import json
import os
import re
import unittest

import contract
import settings

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def src(name):
    with open(settings.PAGE_FILE.get(name, os.path.join(HERE, name)), encoding="utf-8") as f:
        return f.read()


def py_all():
    return "\n".join(src(n) for n in ("app.py", "settings.py", "local_data.py",
                                      "vimda_service.py", "http_app.py", "css_service.py"))


class ContractShape(unittest.TestCase):
    def test_version_and_tabs(self):
        self.assertEqual(contract.VERSION, 1)
        self.assertIn("crm", contract.TABS)
        self.assertIn("trung-thau", contract.TABS)
        self.assertEqual(len(contract.TABS), len(set(contract.TABS)))

    def test_bangs(self):
        self.assertEqual(set(contract.CRM_BANGS), {"khach", "nhat_ky", "muc_tieu", "ke_hoach"})
        with open(os.path.join(HERE, "contract.json"), encoding="utf-8") as f:
            raw = json.load(f)
        self.assertEqual(set(contract.CRM_BANGS), set(raw["crm"]["bang"]))

    def test_required_fields(self):
        self.assertEqual(contract.CRM_REQUIRED["khach"], ("ten",))
        self.assertEqual(set(contract.CRM_REQUIRED["nhat_ky"]), {"ngay", "khach"})
        self.assertEqual(contract.CRM_REQUIRED["muc_tieu"], ("ma_hang",))
        self.assertEqual(contract.CRM_REQUIRED["ke_hoach"], ("khach",))

    def test_python_limits_follow_json(self):
        with open(os.path.join(HERE, "contract.json"), encoding="utf-8") as f:
            raw = json.load(f)
        for bang, cfg in raw["crm"]["bang"].items():
            self.assertEqual(contract.CRM_LIMITS[bang],
                             {k: v["toi_da"] for k, v in cfg["truong"].items()})
            self.assertTrue(all("cot" in v for v in cfg["truong"].values()))

    def test_cong_viec_enums(self):
        self.assertEqual(contract.CV_ENUMS["tham_gia"], ("", "co", "khong"))
        self.assertEqual(contract.CV_ENUMS["ket_qua"], ("", "cho", "trung", "truot", "huy"))

    def test_nguoi_dung_shape(self):
        self.assertEqual(contract.ND_ENUMS["trang_thai"], ("cho_duyet", "hoat_dong", "khoa"))
        self.assertEqual(contract.ND_ENUMS["ngon_ngu"], ("vi", "en"))
        self.assertEqual(set(contract.ND_REQUIRED), {"ten", "email"})
        for key in ("ngon_ngu", "tabs", "kq_nv", "cv_nv"):
            self.assertIn(key, contract.ND_LIMITS)
        self.assertNotIn("cong_ty", contract.ND_LIMITS)
        self.assertNotIn("cong_ty_cho_phep", contract.ND_LIMITS)
        for key in ("tao", "luu", "xoa", "gui_mat_khau", "dat_lai_mat_khau"):
            self.assertIn(key, contract.ND_ACTIONS)


class BothSidesUseContract(unittest.TestCase):
    def test_python_side_uses_contract(self):
        s = py_all()
        for needle in ("import contract", "CRM_BANGS = contract.CRM_BANGS",
                       "list(contract.TABS)", "limits = contract.CRM_LIMITS",
                       "contract.CRM_ACTIONS[",
                       'contract.CV_ENUMS["tham_gia"]', 'contract.CV_ENUMS["ket_qua"]'):
            self.assertIn(needle, s, needle)
        self.assertNotIn('CRM_BANGS = ("khach"', s)

    def test_prod_crm_reads_contract(self):
        s = src(os.path.join("api", "_crm.js"))
        self.assertIn("require('../contract.json')", s)
        self.assertNotIn("const TABLE = { khach:", s)
        self.assertNotIn("const LIMIT = {\n", s)
        self.assertIn("s.toi_da", s)
        self.assertIn("s.bat_buoc", s)

    def test_prod_auth_tabs_from_contract(self):
        s = src(os.path.join("api", "auth.js"))
        self.assertIn('require("../contract.json")', s)
        self.assertIn("tabs: [...HOP_DONG.tabs]", s)

    def test_middleware_covers_all_tabs(self):
        s = src("middleware.js")
        for tab in list(contract.TABS) + list(contract.MIDDLEWARE_THEM):
            self.assertIn('"' + tab + '": [', s, tab)

    def test_actions_agree_everywhere(self):
        app = py_all()
        gui = src("crm.html")
        prod = src(os.path.join("api", "auth.js"))
        for role, action in contract.CRM_ACTIONS.items():
            self.assertIn('contract.CRM_ACTIONS["' + role + '"]', app, role)
            self.assertIn(action, gui, action)
        for action in contract.CRM_ACTIONS.values():
            self.assertIn('action === "' + action + '"', prod, action)
        self.assertIn('action.startsWith("crm")', src("middleware.js"))
        for action in contract.CV_ACTIONS.values():
            self.assertIn('"' + action + '"', app, action)

    def test_response_keys_present_on_both_backends(self):
        app = py_all()
        start = app.index('if action == contract.CRM_ACTIONS["doc"]')
        end = app.index("if action in (contract.CRM_ACTIONS", start)
        local = app[start:end]
        prod_block = src(os.path.join("api", "_crm.js"))
        a = prod_block.index("async function ds()")
        b = prod_block.index("async function luu(b)")
        remote = prod_block[a:b]
        self.assertIn("out = {b: d[b] for b in CRM_BANGS}", local)
        for key in contract.CRM_KEYS:
            if key in contract.CRM_BANGS:
                continue  # local trả 4 bảng qua comprehension, không viết tên từng bảng
            self.assertIn(key, local, "local thiếu " + key)
            self.assertIn(key, remote, "prod thiếu " + key)
        self.assertIn("for (const bang of Object.keys(TABLE))", remote)

    def test_user_management_wired_both_sides(self):
        prod = src(os.path.join("api", "auth.js"))
        local = src("http_app.py")
        gui = src("quan_tri.html")
        login = src("dang_nhap.html")
        self.assertIn('require("../contract.json")', prod)
        self.assertIn("const ND = HOP_DONG.nguoi_dung", prod)
        self.assertIn("ngon_ngu: u.ngon_ngu", prod)
        self.assertNotIn("cong_ty: u.cong_ty", prod)
        self.assertIn('action === "gui-mat-khau"', prod)
        self.assertIn('action === "dat-lai-mat-khau"', prod)
        self.assertIn("contract.ND_ACTIONS", local)
        self.assertIn("ngon_ngu", local)
        for col in ("Ngôn ngữ", "Chứng thực gần nhất", "Trạng thái"):
            self.assertIn(col, gui, col)
        self.assertNotIn("<th>Công ty</th>", gui)
        for tab in ("Quyền truy cập", "Tùy chỉnh cá nhân", "Bảo mật tài khoản", "Product Access"):
            self.assertIn(tab, gui, tab)
        self.assertIn('id="rs"', login)
        self.assertIn("dat-lai-mat-khau", login)

    def test_local_pages_require_login(self):
        s = src("http_app.py")
        self.assertIn("PUBLIC_PREFIXES", s)
        self.assertIn("not _signed_in(self.headers)", s)
        self.assertIn('"/dang-nhap?tiep="', s)
        self.assertIn("if u.path == \"/api/auth\" and LOCAL_ADMIN:", s)
        self.assertNotIn('u.path == "/api/auth" and LOCAL_ADMIN and HOST == "127.0.0.1"', s)
        self.assertIn("if settings.LOCAL_ADMIN else", src("app.py"))

    def test_local_phieu_uses_shared_session_gate(self):
        s = src("http_app.py")
        i = s.index('if action == "phieu-ho-tro" and self.command == "GET"')
        self.assertNotIn("LOCAL_SESSION", s[i:i + 160],
                         "phiếu hỗ trợ lại tự kiểm tra token tiến trình, login đã phát cookie theo user id")

    def test_gui_fields_match_contract(self):
        gui = src("crm.html")
        block = re.search(r"const FIELDS = \{(.*?)\n\};", gui, re.S)
        self.assertIsNotNone(block)
        for bang, cfg in re.findall(r"^  (\w+):\s*\[(.*?)\],?$", block.group(1), re.M | re.S):
            if bang not in contract.CRM_BANGS:
                continue
            gui_fields = set(re.findall(r"\['([^']+)'", cfg))
            self.assertEqual(gui_fields, set(contract.CRM_LIMITS[bang]), bang)


if __name__ == "__main__":
    unittest.main()
