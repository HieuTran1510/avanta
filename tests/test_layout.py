"""Cây thư mục sau khi gom: core ở gốc, trang trong pages/, tiện ích trong assets/js và scripts/."""
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CORE = ("app.py", "settings.py", "contract.py", "contract.json", "stores.py",
        "cache_journal.py", "local_data.py", "vimda_service.py", "http_app.py",
        "css_service.py", "build_check.py")
PAGES = {
    "ban-hang": ("goi_thau.html", "bao_gia.html", "co_so_y_te.html", "trung_thau.html",
                 "tong_quan.html", "index.html", "cong_viec.html"),
    "quan-tri": ("quan_tri.html", "crm.html"),
    "css": ("phong_ban.html", "phieu_ho_tro.html"),
    "auth": ("dang_nhap.html",),
}
TOOLS_JS = ("tai_khoan.js", "tro_ly.js", "vercel_csv.js")
TOOLS_PY = ("bao_gia.py", "build_index.py", "co_so_y_te.py", "goi_thau.py",
            "goi_thau_moi.py", "imda_weekly.py", "persist_goi_moi.py",
            "tg_hd.py", "thong_bao_mail.py")


class Layout(unittest.TestCase):
    def test_core_stays_at_root(self):
        for name in CORE:
            self.assertTrue(os.path.isfile(os.path.join(ROOT, name)), name)

    def test_pages_grouped(self):
        for folder, names in PAGES.items():
            for name in names:
                self.assertTrue(os.path.isfile(os.path.join(ROOT, "pages", folder, name)),
                                folder + "/" + name)
                self.assertFalse(os.path.exists(os.path.join(ROOT, name)),
                                 name + " vẫn nằm rời ở gốc")

    def test_tools_grouped(self):
        for name in TOOLS_JS:
            self.assertTrue(os.path.isfile(os.path.join(ROOT, "assets", "js", name)), name)
            self.assertFalse(os.path.exists(os.path.join(ROOT, name)), name + " vẫn ở gốc")
        for name in TOOLS_PY:
            self.assertTrue(os.path.isfile(os.path.join(ROOT, "scripts", name)), name)
            self.assertFalse(os.path.exists(os.path.join(ROOT, name)), name + " vẫn ở gốc")

    def test_build_script_points_to_new_locations(self):
        with open(os.path.join(ROOT, "vercel_build.sh"), encoding="utf-8") as f:
            s = f.read()
        for needle in ("pages/ban-hang/goi_thau.html", "pages/quan-tri/quan_tri.html",
                       "pages/quan-tri/crm.html", "pages/auth/dang_nhap.html",
                       "assets/js/tai_khoan.js", "assets/js/tro_ly.js", "assets/js/vercel_csv.js"):
            self.assertIn(needle, s, needle)

    def test_build_index_writes_to_project_root(self):
        with open(os.path.join(ROOT, "scripts", "build_index.py"), encoding="utf-8") as f:
            s = f.read()
        self.assertIn("HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))", s)
        self.assertIn('OUT_FILE = os.path.join(HERE, "data", "tbyt_index.json.gz")', s)
        self.assertIn("STATE_DIR = os.environ.get", s)

    def test_muasamcong_scripts_write_to_project_root(self):
        for name in ("goi_thau.py", "thong_bao_mail.py"):
            with open(os.path.join(ROOT, "scripts", name), encoding="utf-8") as f:
                s = f.read()
            self.assertIn("HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))", s, name)

    def test_env_example_documents_auto_update(self):
        with open(os.path.join(ROOT, ".env.example"), encoding="utf-8") as f:
            s = f.read()
        self.assertIn("UPDATE_EVERY", s)
        self.assertIn("GEMINI_API_KEY", s)

    def test_workflows_use_scripts_folder(self):
        for name in ("cap-nhat-bao-gia.yml", "goi-thau-moi.yml", "thong-bao-mail.yml"):
            with open(os.path.join(ROOT, ".github", "workflows", name), encoding="utf-8") as f:
                s = f.read()
            self.assertIn("scripts/", s, name)


if __name__ == "__main__":
    unittest.main()
