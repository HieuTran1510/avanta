"""Kho JSON dùng chung: fail-closed, ghi atomic, không rác trên đĩa."""
import json
import os
import tempfile
import unittest

import stores


class JsonStoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = os.path.join(self.tmp.name, "sub", "data.json")
        self.store = stores.JsonStore(self.path, {"khach": [], "nhat_ky": []})

    def tearDown(self):
        self.tmp.cleanup()

    def test_missing_file_returns_default(self):
        self.assertEqual(self.store.load(), {"khach": [], "nhat_ky": []})

    def test_corrupt_file_returns_default(self):
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        with open(self.path, "w", encoding="utf-8") as f:
            f.write("{not json")
        self.assertEqual(self.store.load(), {"khach": [], "nhat_ky": []})

    def test_wrong_type_returns_default(self):
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        with open(self.path, "w", encoding="utf-8") as f:
            json.dump(["sai", "kiểu"], f)
        self.assertEqual(self.store.load(), {"khach": [], "nhat_ky": []})

    def test_round_trip_and_unicode(self):
        data = {"khach": [{"ten": "CÔNG TY TNHH BẢO PHÚC"}], "nhat_ky": []}
        self.store.save(data)
        self.assertEqual(self.store.load(), data)

    def test_atomic_write_leaves_no_tmp(self):
        self.store.save({"khach": [{"ten": "A"}], "nhat_ky": []})
        self.assertFalse(os.path.exists(self.path + ".tmp"))
        self.assertTrue(os.path.exists(self.path))
        self.store.save({"khach": [], "nhat_ky": [{"id": "x"}]})
        self.assertEqual(self.store.load()["nhat_ky"], [{"id": "x"}])

    def test_default_is_not_shared_between_loads(self):
        first = self.store.load()
        first["khach"].append({"ten": "rác"})
        self.assertEqual(self.store.load()["khach"], [])

    def test_normalize_applied(self):
        def shape(d):
            d.setdefault("ke_hoach", [])
            return d
        store = stores.JsonStore(self.path, {"khach": [], "nhat_ky": []}, normalize=shape)
        self.store.save({"khach": [], "nhat_ky": []})
        self.assertEqual(store.load()["ke_hoach"], [])

    def test_list_store_accepts_list_only(self):
        store = stores.JsonStore(self.path, [])
        self.assertEqual(store.load(), [])
        self.store.save([{"id": "1"}])
        self.assertEqual(store.load(), [{"id": "1"}])


class AppUsesSharedStore(unittest.TestCase):
    def test_app_has_no_duplicate_store_helpers(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        names = ("app.py", "settings.py", "local_data.py", "vimda_service.py", "http_app.py", "css_service.py")
        parts = {}
        for name in names:
            with open(os.path.join(root, name), encoding="utf-8") as f:
                parts[name] = f.read()
        all_src = "\n".join(parts.values())
        cfg = parts["settings.py"]
        self.assertIn("import stores", cfg)
        self.assertEqual(cfg.count("stores.JsonStore("), 4)
        for old in ("def load_local_store", "def save_local_store", "def load_ticket_store",
                    "def save_ticket_store", "def load_sales_work_store", "def save_sales_work_store",
                    "def load_crm_store", "def save_crm_store"):
            self.assertNotIn(old, all_src, old)
        for getter in ("local_store.load()", "ticket_store.load()",
                       "sales_work_store.load()", "crm_store.load()"):
            self.assertIn(getter, all_src, getter)


if __name__ == "__main__":
    unittest.main()
