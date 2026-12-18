import json
import os
import subprocess
import unittest


MANIFEST_PATH = os.path.join("artifacts", "panini-audit", "dhatu_manifest.json")


class TestPadaAndPratyayaGuard(unittest.TestCase):
    def test_dhatu_manifest_exists_and_deterministically_sorted(self):
        self.assertTrue(os.path.exists(MANIFEST_PATH), f"Missing {MANIFEST_PATH}")
        with open(MANIFEST_PATH, "r", encoding="utf-8") as fh:
            data = json.load(fh)

        self.assertGreater(data["raw_files_scanned"], 80)
        self.assertGreater(data["stats"]["total_dhatu_entries"], 2000)
        self.assertGreater(data["stats"]["unique_root_nfc_count"], 1000)
        self.assertGreater(data["stats"]["nominal_pratipadika_count"], 5000)

        codes = [r["code"] for r in data["roots"]]
        self.assertEqual(codes, sorted(codes))

        for entry in data["roots"]:
            root = entry["root_nfc"]
            self.assertNotIn("\u200c", root)
            self.assertNotIn("\u200d", root)
            self.assertIn(entry["baseKind"], ("DHATU", "SANADYANTA_DHATU"))
            self.assertIn("vidyut_dhatupatha_5.tsv", entry["provenance"])

    def test_disjoint_boundaries_via_vitest_guard_suite(self):
        res = subprocess.run(
            ["npx", "vitest", "run", "src/panini/__tests__/padaAndPratyayaGuard.test.ts"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(
            res.returncode,
            0,
            f"Vitest guard failed:\n{res.stdout}\n{res.stderr}",
        )


if __name__ == "__main__":
    unittest.main()
