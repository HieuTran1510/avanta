"""Kiểm tra app.py là điểm vào mỏng, logic nằm đúng module."""
import os
import unittest


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return f.read()


class ModuleSplit(unittest.TestCase):
    def test_entry_point_is_thin(self):
        app = read("app.py")
        self.assertLess(len(app.splitlines()), 80)
        for gone in ("class Handler", "def local_auth", "def do_GET", "def do_POST",
                     "def search(", "def start_css_backend"):
            self.assertNotIn(gone, app, gone)
        for need in ("from http_app import Handler", "def main()", 'if __name__ == "__main__"'):
            self.assertIn(need, app, need)

    def test_each_concern_has_a_home(self):
        checks = {
            "settings.py": ["stores.JsonStore(", "PORT =", "SCRIPT_RE ="],
            "local_data.py": ["def read_google_tab(", "def local_user(", "def build_local_sales_work(",
                              "def crm_thuc_hien("],
            "vimda_service.py": ["def fetch(", "def search(", "def detail(", "def updater(",
                                 "detail_cache", "cache_journal.append", "def compact_cache("],
            "cache_journal.py": ["def replay(", "def append(", "def compact("],
            "http_app.py": ["class Handler", "def local_auth(", "def do_GET(", "def do_POST("],
            "css_service.py": ["def start_css_backend(", "css_backend_process"],
        }
        for name, needles in checks.items():
            s = read(name)
            for needle in needles:
                self.assertIn(needle, s, name + " → " + needle)

    def test_entry_point_wires_all_modules(self):
        app = read("app.py")
        for name in ("settings", "http_app", "vimda_service", "css_service"):
            self.assertIn(name, app, name)


if __name__ == "__main__":
    unittest.main()
