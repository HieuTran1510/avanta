"""Bộ đệm append-only: không ghi lại 9 MB trên đường request."""
import json
import os
import tempfile
import unittest

import cache_journal


class JournalTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = os.path.join(self.tmp.name, "app_cache.json")
        self.log = self.base + "l"

    def tearDown(self):
        self.tmp.cleanup()

    def test_read_base_fail_closed(self):
        self.assertEqual(cache_journal.read_base(self.base), {})
        with open(self.base, "w", encoding="utf-8") as f:
            f.write("hỏng")
        self.assertEqual(cache_journal.read_base(self.base), {})
        with open(self.base, "w", encoding="utf-8") as f:
            json.dump(["sai", "kiểu"], f)
        self.assertEqual(cache_journal.read_base(self.base), {})

    def test_replay_overlays_base(self):
        with open(self.base, "w", encoding="utf-8") as f:
            json.dump({"a": 1, "b": 2}, f)
        with open(self.log, "w", encoding="utf-8") as f:
            f.write(json.dumps({"b": 9}) + "\n")
            f.write("dòng hỏng\n")
            f.write(json.dumps({"c": 3}) + "\n")
        self.assertEqual(cache_journal.replay(cache_journal.read_base(self.base), self.log),
                         {"a": 1, "b": 9, "c": 3})

    def test_append_one_line_per_item(self):
        for i in range(3):
            cache_journal.append(self.log, "key" + str(i), {"v": i})
        with open(self.log, encoding="utf-8") as f:
            lines = f.read().splitlines()
        self.assertEqual(len(lines), 3)
        self.assertEqual(json.loads(lines[-1]), {"key2": {"v": 2}})

    def test_compact_threshold_and_reset(self):
        self.assertFalse(cache_journal.should_compact(self.log, 2))
        cache_journal.append(self.log, "x", {"v": 1})
        cache_journal.append(self.log, "y", {"v": 2})
        self.assertTrue(cache_journal.should_compact(self.log, 2))
        cache_journal.compact(self.base, self.log, {"x": {"v": 1}, "y": {"v": 2}})
        self.assertEqual(cache_journal.read_base(self.base), {"x": {"v": 1}, "y": {"v": 2}})
        self.assertEqual(cache_journal.line_count(self.log), 0)
        self.assertFalse(os.path.exists(self.base + ".tmp"))

    def test_survives_restart(self):
        cache_journal.append(self.log, "hot", {"v": "mới"})
        data = cache_journal.replay({"cold": {"v": "cũ"}}, self.log)
        self.assertEqual(data["hot"], {"v": "mới"})
        self.assertEqual(data["cold"], {"v": "cũ"})


if __name__ == "__main__":
    unittest.main()
