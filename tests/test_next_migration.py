import os
import json
import unittest

class TestNextMigration(unittest.TestCase):
    def test_kandas_meta(self):
        meta_path = "content/ramayana/kandas_meta.json"
        self.assertTrue(os.path.exists(meta_path))
        with open(meta_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        self.assertEqual(len(data), 7)
        total_sargas = sum(k["totalSargas"] for k in data)
        self.assertEqual(total_sargas, 645)

    def test_all_sarga_files_exist(self):
        kandas = {
            "balakanda": 77,
            "ayodhyakanda": 119,
            "aranyakanda": 75,
            "kishkindhakanda": 67,
            "sundarakanda": 68,
            "yuddhakanda": 128,
            "uttarakanda": 111
        }
        for kanda, count in kandas.items():
            for s in range(1, count + 1):
                p = f"content/ramayana/{kanda}/sarga_{s}.json"
                self.assertTrue(os.path.exists(p), f"Missing {p}")
                with open(p, "r", encoding="utf-8") as f:
                    sarga_data = json.load(f)
                self.assertGreater(len(sarga_data["verses"]), 0, f"Empty verses in {p}")

    def test_mangala_shloka(self):
        p = "content/ramayana/mangala_shloka.json"
        self.assertTrue(os.path.exists(p))
        with open(p, "r", encoding="utf-8") as f:
            data = json.load(f)
        self.assertEqual(data["totalVerses"], 17)

    def test_shlok_mala(self):
        expected = [
            ("content/shlok_mala/shlok_mala_1.json", 120),
            ("content/shlok_mala/shlok_mala_2.json", 229),
            ("content/shlok_mala/shlok_mala_3.json", 182),
            ("content/shlok_mala/shlok_mala_4.json", 85),
        ]
        for path, total in expected:
            self.assertTrue(os.path.exists(path), f"Missing {path}")
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            self.assertEqual(data["totalShlokas"], total)
            self.assertEqual(len(data["shlokas"]), total)

    def test_static_build_output(self):
        expected_routes = [
            "out/index.html",
            "out/about/index.html",
            "out/vision-mission/index.html",
            "out/sanatan-dharma/index.html",
            "out/team/index.html",
            "out/campus/index.html",
            "out/gallery/index.html",
            "out/programs/index.html",
            "out/contact/index.html",
            "out/books/index.html",
            "out/library/index.html",
            "out/books/ramayana/index.html",
            "out/books/ramayana/balakanda/sarga-1/index.html",
            "out/books/shlok-mala/1/index.html",
            "out/books/shlok-mala/2/index.html",
            "out/books/shlok-mala/3/index.html",
            "out/books/shlok-mala/4/index.html",
            "out/keyboard/index.html",
        ]
        for route in expected_routes:
            self.assertTrue(os.path.exists(route), f"Missing exported page: {route}")

if __name__ == "__main__":
    unittest.main()
