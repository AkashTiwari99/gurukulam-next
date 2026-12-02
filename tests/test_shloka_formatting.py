#!/usr/bin/env python3
"""
tests/test_shloka_formatting.py

Verifies metrical break rules and container-aware shloka formatting:
1. Mangala Shloka 1-16 remain strictly 2 hemistich lines (and #17 prose).
2. Shlok Mala 1-4 follow Sanskrit chandas line rules:
   - 2 lines for 4-pada Anustubh (L1 ends ।, L2 ends ॥ <num> ॥)
   - 3 lines for 6-pada Anustubh (L1 & L2 end ।, L3 ends ॥ <num> ॥)
   - 4 lines for longer meters (L1 & L3 have no danda, L2 ends ।, L4 ends ॥ <num> ॥)
   - Clean punctuation, unique IDs, no stray hyphens/joiners/colons/spaces.
3. Node-compiled unit tests for src/lib/formatShloka.ts.
4. Static export contains shloka-container and shloka-line elements for Ramayana and Shlok Mala 1-4.
"""

import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from collections import Counter


class TestShlokaFormatting(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.mkdtemp(prefix="gurukulam_format_")
        subprocess.run(
            [
                "npx",
                "tsc",
                "src/lib/formatShloka.ts",
                "src/lib/chandasDetector.ts",
                "--target",
                "es2020",
                "--module",
                "commonjs",
                "--skipLibCheck",
                "--strict",
                "--outDir",
                cls.temp_dir,
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        cls.compiled_js = os.path.join(cls.temp_dir, "formatShloka.js")
        cls.compiled_chandas_js = os.path.join(cls.temp_dir, "chandasDetector.js")

    @classmethod
    def tearDownClass(cls):
        if os.path.exists(cls.temp_dir):
            shutil.rmtree(cls.temp_dir)

    def run_format_node(self, code):
        cmd = (
            f"const {{ formatShlokaLines, normalizeShloka, getShlokaMeterClass }} = "
            f"require({json.dumps(self.compiled_js)});\n{code}"
        )
        result = subprocess.run(
            ["node", "-e", cmd],
            capture_output=True,
            text=True,
            check=True,
        )
        return result.stdout.strip()

    def run_chandas_node(self, code):
        cmd = (
            f"const {{ scanSyllableSpans, detectChandas, analyzeShloka }} = "
            f"require({json.dumps(self.compiled_chandas_js)});\n"
            f"const {{ formatShlokaLines, normalizeShloka, getShlokaMeterClass, formatShlokaWithMeter }} = "
            f"require({json.dumps(self.compiled_js)});\n{code}"
        )
        result = subprocess.run(
            ["node", "-e", cmd],
            capture_output=True,
            text=True,
            check=True,
        )
        return result.stdout.strip()

    def test_mangala_shloka_one(self):
        with open("content/ramayana/mangala_shloka.json", "r", encoding="utf-8") as f:
            data = json.load(f)
        
        v1 = data["verses"][0]
        self.assertEqual(v1["number"], 1)
        lines = [l.strip() for l in v1["text"].split("\n") if l.strip()]
        
        self.assertEqual(len(lines), 2, f"Verse 1 must have exactly 2 lines, got {len(lines)}")
        
        expected_line1 = "श्रीमद्राघवपादपद्मयुगलं पद्मार्चितं पद्मया पद्मस्थेन तु पद्मजेन विनुतं पद्माश्रयस्याप्तये ।"
        expected_line2 = "यद्वेदैश्च नुतं सुखैकनिलयं सर्वाश्रयं निष्क्रियं शश्वच्छङ्करशङ्करं मुहुरहो सन्नौमि तल्लब्धये ॥ 1 ॥"
        
        self.assertEqual(lines[0], expected_line1)
        self.assertEqual(lines[1], expected_line2)
        self.assertTrue(lines[0].endswith("।"))
        self.assertTrue(lines[1].endswith("॥ 1 ॥"))

    def test_all_mangala_verses(self):
        with open("content/ramayana/mangala_shloka.json", "r", encoding="utf-8") as f:
            data = json.load(f)
        
        # Verses 1 to 16 are metrical shlokas
        for v in data["verses"][:16]:
            lines = [l.strip() for l in v["text"].split("\n") if l.strip()]
            self.assertEqual(len(lines), 2, f"Verse {v['number']} must be 2 lines, got {len(lines)}")
            self.assertTrue(lines[0].endswith("।"), f"Verse {v['number']} line 1 must end with ।")
            self.assertTrue("॥" in lines[1], f"Verse {v['number']} line 2 must end with ॥")

    def test_shlok_mala_cleanliness(self):
        expected_dist = {
            "content/shlok_mala/shlok_mala_1.json": {2: 102, 3: 2, 4: 16},
            "content/shlok_mala/shlok_mala_2.json": {2: 208, 3: 5, 4: 16},
            "content/shlok_mala/shlok_mala_3.json": {2: 174, 4: 8},
            "content/shlok_mala/shlok_mala_4.json": {2: 2, 4: 83},
        }
        for path, dist_expected in expected_dist.items():
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            shlokas = data["shlokas"]
            ids = [s.get("id", "") for s in shlokas]
            self.assertTrue(all(ids), f"Empty id found in {path}")
            self.assertEqual(len(set(ids)), len(ids), f"Duplicate id found in {path}")

            dist = Counter()
            for s in shlokas:
                text = s["sanskrit"]
                self.assertEqual(text, text.strip(), f"Leading/trailing whitespace in {path} {s['id']}")
                for bad_char in ("\u200c", "\u200d", ":", ",", "|"):
                    self.assertNotIn(bad_char, text, f"Forbidden char {bad_char!r} in {path} {s['id']}")
                self.assertNotIn("  ", text, f"Double space in {path} {s['id']}")

                lines = text.split("\n")
                self.assertTrue(all(l and l == l.strip() for l in lines), f"Untrimmed line in {path} {s['id']}")
                dist[len(lines)] += 1

                for idx, l in enumerate(lines):
                    body = re.sub(r" ॥ [0-9०-९\-]+ ॥$", "", l) if idx == len(lines) - 1 else l
                    self.assertNotIn("-", body, f"Stray hyphen in {path} {s['id']} line {idx+1}: {l}")
                    self.assertNotRegex(l, r"[^\s]।", f"Missing space before danda in {path} {s['id']}: {l}")
                    self.assertNotRegex(l, r"[0-9०-९]॥", f"Missing space before closing ॥ in {path} {s['id']}: {l}")

                if len(lines) == 2:
                    self.assertTrue(lines[0].endswith(" ।"), f"{path} {s['id']} L1 must end ' ।': {lines[0]}")
                    self.assertRegex(lines[1], r"^\S.* ॥ [0-9०-९\-]+ ॥$", f"{path} {s['id']} L2 invalid: {lines[1]}")
                elif len(lines) == 3:
                    self.assertTrue(lines[0].endswith(" ।") and lines[1].endswith(" ।"), f"{path} {s['id']} 3L danda")
                    self.assertRegex(lines[2], r"^\S.* ॥ [0-9०-९\-]+ ॥$", f"{path} {s['id']} L3 invalid: {lines[2]}")
                elif len(lines) == 4:
                    self.assertNotRegex(lines[0], r"[।॥]", f"{path} {s['id']} L1 must not have danda: {lines[0]}")
                    self.assertTrue(lines[1].endswith(" ।"), f"{path} {s['id']} L2 must end ' ।': {lines[1]}")
                    self.assertNotRegex(lines[2], r"[।॥]", f"{path} {s['id']} L3 must not have danda: {lines[2]}")
                    self.assertRegex(lines[3], r"^\S.* ॥ [0-9०-९\-]+ ॥$", f"{path} {s['id']} L4 invalid: {lines[3]}")
                else:
                    self.fail(f"Unexpected line count {len(lines)} in {path} {s['id']}")

            self.assertEqual(dict(dist), dist_expected, f"Meter line distribution mismatch in {path}")

    def test_format_shloka_ts_preserves_meters_and_fixes_danda_spacing(self):
        with open("content/ramayana/mangala_shloka.json", "r", encoding="utf-8") as f:
            mangala = json.load(f)
        code = f"""
        const mangala = {json.dumps([v["text"] for v in mangala["verses"]])};
        const mangalaNorm = mangala.map(t => normalizeShloka(t));

        const twoLine = formatShlokaLines("अहं ते हृदयं राम जिह्वा देवी सरस्वती ।\\nदेवा गात्रेषु रोमाणि निर्मिता ब्रह्मणः प्रभो ॥ 210 ॥");
        const threeLine = formatShlokaLines("इयं सीता मम सुता सहधर्मचरी तव ।\\nप्रतीच्छ चैनां भद्रं ते पाणिं गृह्णीष्व पाणिना ।\\nपतिव्रता महाभागा छायेवानुगता सदा ॥ 8 ॥");
        const fourLine = formatShlokaLines("वासांसि जीर्णानि यथा विहाय\\nनवानि गृह्णाति नरोऽपराणि ।\\nतथा शरीराणि विहाय जीर्णानि\\nअन्यानि संयाति नवानि देही ॥ २-२२ ॥");
        const spacingCases = [
            formatShlokaLines("पदातिर्नैव गणयेत्।\\nरामः ॥१॥"),
            formatShlokaLines("देही ॥ १-२९॥"),
            formatShlokaLines("तपस्वी वाग्विदां वरम्॥\\n 1.1.1॥"),
            formatShlokaLines("धर्मात्मा ॥\\n १३ ॥"),
            formatShlokaLines("पदातिः ॥\\n १-२९"),
        ];
        const meter4L = getShlokaMeterClass([
            "पुण्यं पापहरं सदा शिवकरं विज्ञानप्रदं",
            "मायामोहमलापहं सुविमलं प्रेमाम्बुपूरं शुभम् ।",
            "श्रीमद्रामचरित्रमानसममिदं भक्त्याऽवगाहन्ति ये",
            "ते संसारपतङ्गघोरकिरणैर्दह्यन्ति नो मानवाः ॥ १ ॥",
        ]);
        const meter2L = getShlokaMeterClass([
            "गन्धर्वराजप्रतिमं लोके विख्यातपौरुषम् ।",
            "दीर्घबाहुं महासत्वं मत्तमातङ्गगामिनम् ॥ 9 ॥",
        ]);
        console.log(JSON.stringify({{
            mangalaNorm, twoLine, threeLine, fourLine, spacingCases, meter4L, meter2L
        }}));
        """
        out = json.loads(self.run_format_node(code))
        for idx, orig in enumerate(mangala["verses"]):
            self.assertEqual(out["mangalaNorm"][idx], orig["text"].strip(), f"Mangala verse {idx+1} altered by normalizeShloka")
        self.assertEqual(len(out["twoLine"]), 2)
        self.assertEqual(len(out["threeLine"]), 3)
        self.assertEqual(len(out["fourLine"]), 4)
        self.assertEqual(out["fourLine"][0], "वासांसि जीर्णानि यथा विहाय")
        self.assertEqual(out["fourLine"][2], "तथा शरीराणि विहाय जीर्णानि")
        self.assertEqual(out["spacingCases"][0], ["पदातिर्नैव गणयेत् ।", "रामः ॥१॥"])
        self.assertEqual(out["spacingCases"][1], ["देही ॥ १-२९॥"])
        self.assertEqual(out["spacingCases"][2], ["तपस्वी वाग्विदां वरम् ॥ 1.1.1 ॥"])
        self.assertEqual(out["spacingCases"][3], ["धर्मात्मा ॥ १३ ॥"])
        self.assertEqual(out["spacingCases"][4], ["पदातिः ॥ १-२९ ॥"])
        self.assertEqual(out["meter4L"], "shloka-meter-long")
        self.assertEqual(out["meter2L"], "shloka-meter-standard")

    def test_format_shloka_ts_orphan_regex_preserves_leading_danda_hemistichs(self):
        code = """
        const ram070 = formatShlokaLines("पेततुर्नयने तस्य विननाश स कुञ्जरः ।\\n॥विषाणं चास्य निष्कृष्य वालिपुत्रो महाबलः॥ 6.70.14॥");
        const ram092 = formatShlokaLines("निराशा निहते पुत्रे दत्त्वा श्राद्धमचेतना।\\n॥ 6.92.55॥ अग्निमावेक्ष्यते नूनमपो वापि प्रवेक्ष्यति॥ 6.92.55॥");
        const leadingSingleDanda = formatShlokaLines("क ख ग ।\\n। घ ङ ॥ 1 ॥");
        const leadingNumDanda = formatShlokaLines("क ख ग ।\\n12 ॥ घ ङ ॥ 12 ॥");

        const ram028 = formatShlokaLines("सुराश्च सर्वे संहृष्टा विश्वामित्रमथाब्रुवन्।\\n।\\nमुने कौशिक भद्रं ते सेन्द्राः सर्वे मरुद्गणाः ॥ 1.26.28॥");
        const ram033 = formatShlokaLines("रथवाजिगजानां च राक्षसेन्द्रानुयायिनाम्।\\nसम्भ्रमो रक्षसामेष हृषितानां तरस्विनाम्।\\nप्रभां विसृजतां पश्य नानावर्णसमुत्थिताम्।\\n॥ 6.33.25॥");
        const ram059 = formatShlokaLines("रावणेनैवमुक्तस्तु मारुतिर्वाक्यमब्रवीत्।\\nधिगस्तु मम वीर्यस्य यत् त्वं जीवसि रावण।\\n॥ 6.59.64॥");
        const ram043 = formatShlokaLines("एवमुक्तस्तु भद्रेण राघवो वाक्यमब्रवीत् ।\\nकथयस्व यथातत्त्वं सर्वं निरवशेषतः ।\\n॥ 7.43.9॥");

        const synthOrphans = [
            formatShlokaLines("पदातिर्नैव गणयेत् ।\\n॥ 12 ॥"),
            formatShlokaLines("पदातिर्नैव गणयेत् ।\\n1-29 ॥"),
            formatShlokaLines("पदातिर्नैव गणयेत् ।\\n1.2.3 ॥"),
            formatShlokaLines("पदातिर्नैव गणयेत् ।\\n॥"),
        ];
        console.log(JSON.stringify({
            ram070, ram092, leadingSingleDanda, leadingNumDanda,
            ram028, ram033, ram059, ram043, synthOrphans
        }));
        """
        out = json.loads(self.run_format_node(code))
        self.assertEqual(
            out["ram070"],
            [
                "पेततुर्नयने तस्य विननाश स कुञ्जरः ।",
                "॥विषाणं चास्य निष्कृष्य वालिपुत्रो महाबलः ॥ 6.70.14॥",
            ],
        )
        self.assertEqual(
            out["ram092"],
            [
                "निराशा निहते पुत्रे दत्त्वा श्राद्धमचेतना ।",
                "॥ 6.92.55॥ अग्निमावेक्ष्यते नूनमपो वापि प्रवेक्ष्यति ॥ 6.92.55॥",
            ],
        )
        self.assertEqual(len(out["leadingSingleDanda"]), 2)
        self.assertEqual(len(out["leadingNumDanda"]), 2)

        self.assertEqual(len(out["ram028"]), 2)
        self.assertEqual(len(out["ram033"]), 3)
        self.assertEqual(out["ram033"][-1], "प्रभां विसृजतां पश्य नानावर्णसमुत्थिताम् । ॥ 6.33.25॥")
        self.assertEqual(len(out["ram059"]), 2)
        self.assertEqual(len(out["ram043"]), 2)

        self.assertEqual(out["synthOrphans"][0], ["पदातिर्नैव गणयेत् । ॥ 12 ॥"])
        self.assertEqual(out["synthOrphans"][1], ["पदातिर्नैव गणयेत् । 1-29 ॥"])
        self.assertEqual(out["synthOrphans"][2], ["पदातिर्नैव गणयेत् । 1.2.3 ॥"])
        self.assertEqual(out["synthOrphans"][3], ["पदातिर्नैव गणयेत् । ॥"])

    def test_static_html_contains_shloka_container(self):
        path = "out/books/ramayana/index.html"
        self.assertTrue(os.path.exists(path), f"File {path} must exist")
        with open(path, "r", encoding="utf-8") as f:
            html = f.read()
        self.assertIn("shloka-container", html)
        self.assertIn("shloka-line", html)
        self.assertIn("श्रीमद्राघवपादपद्मयुगलं पद्मार्चितं पद्मया पद्मस्थेन तु पद्मजेन विनुतं पद्माश्रयस्याप्तये ।", html)

        # Verify Shlok Mala 1-4 static HTML preserves 4-line longer meters and 2/3-line Anustubh
        mala_checks = [
            (
                "out/books/shlok-mala/1/index.html",
                "SH_S48",
                [
                    "अस्मिन्मया सार्धमुदारशीला",
                    "शिलातले पूर्वमुपोपविष्टा ।",
                    "कान्तस्मिता लक्ष्मण जातहासा",
                    "त्वामाह सीता बहुवाक्यजातम् ॥ 48 ॥",
                ],
                "SH_S1",
                2,
            ),
            (
                "out/books/shlok-mala/2/index.html",
                "SH2_S126",
                [
                    "तस्याः शुभं वाममरालपक्ष्म",
                    "राजीवृतं कृष्णविशालशुक्लम् ।",
                    "प्रास्पन्दतैकं नयनं सुकेश्याः",
                    "मीनाहतं पद्ममिवाभिताम्रम् ॥ 126 ॥",
                ],
                "SH2_S1",
                2,
            ),
            (
                "out/books/shlok-mala/3/index.html",
                "gita-shlok-11",
                [
                    "वासांसि जीर्णानि यथा विहाय",
                    "नवानि गृह्णाति नरोऽपराणि ।",
                    "तथा शरीराणि विहाय जीर्णानि",
                    "अन्यानि संयाति नवानि देही ॥ २-२२ ॥",
                ],
                "gita-shlok-1",
                2,
            ),
            (
                "out/books/shlok-mala/4/index.html",
                "makaranda-shlok-1",
                [
                    "पुण्यं पापहरं सदा शिवकरं विज्ञानभक्तिप्रदं",
                    "मायामोहमलापहं सुविमलं प्रेमाम्बुपूरं शुभम् ।",
                    "श्रीमद्रामचरित्रमानसमिदं भक्त्याऽवगाहन्ति ये",
                    "ते संसारपतङ्गघोरकिरणैर्दह्यन्ति नो मानवाः ॥ १ ॥",
                ],
                "makaranda-shlok-62",
                2,
            ),
        ]
        for html_path, four_id, four_lines, short_id, short_count in mala_checks:
            self.assertTrue(os.path.exists(html_path), f"Missing {html_path}")
            with open(html_path, "r", encoding="utf-8") as f:
                mhtml = f.read()
            # Ensure no broken "॥१ ॥" (opening ॥ without space + closing ॥ with space)
            self.assertNotRegex(mhtml, r"॥[0-9०-९\-]+ ॥", f"Corrupted verse-number spacing in {html_path}")

            m_four = re.search(rf'<article id="{re.escape(four_id)}"[\s\S]*?</article>', mhtml)
            self.assertIsNotNone(m_four, f"Missing article {four_id} in {html_path}")
            spans_four = re.findall(r'<span class="shloka-line[^"]*">([^<]+)</span>', m_four.group(0))
            self.assertEqual(spans_four, four_lines, f"4-line rendering mismatch for {four_id} in {html_path}")

            m_short = re.search(rf'<article id="{re.escape(short_id)}"[\s\S]*?</article>', mhtml)
            self.assertIsNotNone(m_short, f"Missing article {short_id} in {html_path}")
            spans_short = re.findall(r'<span class="shloka-line[^"]*">([^<]+)</span>', m_short.group(0))
            self.assertEqual(len(spans_short), short_count, f"Anustubh line count mismatch for {short_id} in {html_path}")

    def test_chandas_detection_samavritta_upajati_anushtubh_and_arya(self):
        with open("content/ramayana/mangala_shloka.json", "r", encoding="utf-8") as f:
            mangala = json.load(f)
        with open("content/shlok_mala/shlok_mala_1.json", "r", encoding="utf-8") as f:
            sm1 = {s["id"]: s["sanskrit"] for s in json.load(f)["shlokas"]}
        with open("content/shlok_mala/shlok_mala_4.json", "r", encoding="utf-8") as f:
            sm4 = {s["id"]: s["sanskrit"] for s in json.load(f)["shlokas"]}

        samples = {
            "mangala1": mangala["verses"][0]["text"],
            "mangala12": mangala["verses"][11]["text"],
            "mangala14": mangala["verses"][13]["text"],
            "mangala17": mangala["verses"][16]["text"],
            "sh_s1": sm1["SH_S1"],
            "sh_s8": sm1["SH_S8"],
            "sh_s48": sm1["SH_S48"],
            "mak2": sm4["makaranda-shlok-2"],
            "mak7": sm4["makaranda-shlok-7"],
            "mak19": sm4["makaranda-shlok-19"],
        }

        code = f"""
        const samples = {json.dumps(samples)};
        const results = {{}};
        for (const [k, v] of Object.entries(samples)) {{
            results[k] = detectChandas(v);
        }}
        const analyzed1 = analyzeShloka(samples.mangala1);
        const spansUnicode = {{
            nukta: scanSyllableSpans("भर्तृ़न्"),
            doubleMatra: scanSyllableSpans("मैथिलिी"),
            candrabindu: scanSyllableSpans("लक्ष्मीवाँल्लक्ष्मिवर्धनः"),
            crossSpace: scanSyllableSpans("मिव प्रवृत्तम्"),
        }};
        console.log(JSON.stringify({{ results, analyzed1, spansUnicode }}));
        """
        out = json.loads(self.run_chandas_node(code))
        res = out["results"]

        self.assertEqual(res["mangala1"]["meterName"], "Shardulavikridita")
        self.assertEqual(res["mangala1"]["meterType"], "samavritta")
        self.assertEqual(res["mangala1"]["syllablesPerPada"], [19, 19, 19, 19])
        self.assertEqual(res["mangala1"]["recommendedLayout"], "4-line")
        self.assertTrue(res["mangala1"]["isValid"])
        self.assertEqual(out["analyzed1"], res["mangala1"])

        self.assertEqual(res["mak2"]["meterName"], "Shardulavikridita")
        self.assertEqual(res["mak2"]["syllablesPerPada"], [19, 19, 19, 19])
        self.assertTrue(res["mak2"]["isValid"])

        self.assertEqual(res["mak7"]["meterName"], "Vasantatilaka")
        self.assertEqual(res["mak7"]["syllablesPerPada"], [14, 14, 14, 14])
        self.assertEqual(res["mak7"]["recommendedLayout"], "4-line")
        self.assertTrue(res["mak7"]["isValid"])

        self.assertEqual(res["mak19"]["meterName"], "Sragdhara")
        self.assertEqual(res["mak19"]["syllablesPerPada"], [21, 21, 21, 21])
        self.assertEqual(res["mak19"]["recommendedLayout"], "4-line")
        self.assertTrue(res["mak19"]["isValid"])

        for key in ("sh_s48", "mangala12"):
            self.assertEqual(res[key]["meterName"], "Upajati")
            self.assertEqual(res[key]["meterType"], "vishamavritta")
            self.assertEqual(res[key]["syllablesPerPada"], [11, 11, 11, 11])
            self.assertEqual(res[key]["recommendedLayout"], "4-line")
            self.assertTrue(res[key]["isValid"])

        self.assertEqual(res["sh_s1"]["meterName"], "Anushtubh")
        self.assertEqual(res["sh_s1"]["meterType"], "anushtubh")
        self.assertEqual(len(res["sh_s1"]["padas"]), 4)
        self.assertEqual(res["sh_s1"]["syllablesPerPada"], [8, 8, 8, 8])
        self.assertEqual(res["sh_s1"]["recommendedLayout"], "2-line")
        self.assertTrue(res["sh_s1"]["isValid"])

        self.assertEqual(res["sh_s8"]["meterType"], "anushtubh")
        self.assertEqual(len(res["sh_s8"]["padas"]), 6)
        self.assertEqual(res["sh_s8"]["syllablesPerPada"], [8, 8, 8, 8, 8, 8])
        self.assertEqual(res["sh_s8"]["recommendedLayout"], "3-line")
        self.assertTrue(res["sh_s8"]["isValid"])

        self.assertEqual(res["mangala14"]["meterName"], "Arya")
        self.assertEqual(res["mangala14"]["meterType"], "matra")
        self.assertEqual(res["mangala14"]["recommendedLayout"], "2-line")
        self.assertTrue(res["mangala14"]["isValid"])

        self.assertEqual(res["mangala17"]["meterType"], "prose")
        self.assertEqual(res["mangala17"]["recommendedLayout"], "prose")
        self.assertEqual(res["mangala17"]["diagnostics"], [])
        self.assertTrue(res["mangala17"]["isValid"])

        # Unicode & cross-space conjunct prosody checks
        su = out["spansUnicode"]
        self.assertEqual([s["weight"] for s in su["nukta"]], ["G", "G"])
        self.assertEqual([s["weight"] for s in su["doubleMatra"]], ["G", "L", "G"])
        self.assertEqual([s["weight"] for s in su["candrabindu"]][:3], ["G", "G", "G"])
        self.assertEqual([s["weight"] for s in su["crossSpace"]][:2], ["L", "G"])

        # Verify all 25 Samavritta meters in catalog
        samavritta_patterns = {
            "Pramanika": "LGLGLGLG",
            "Vidyunmala": "GGGGGGGG",
            "Indravajra": "GGLGGLLGLGG",
            "Upendravajra": "LGLGGLLGLGG",
            "Shalini": "GGGGGLGGLGG",
            "Rathoddhata": "GLGLLLGLGLG",
            "Svagata": "GLGLLLGLLGG",
            "Dodhaka": "GLLGLLGLLGG",
            "Vamshastha": "LGLGGLLGLGLG",
            "Indravamsha": "GGLGGLLGLGLG",
            "Bhujangaprayata": "LGGLGGLGGLGG",
            "Drutavilambita": "LLLGLLGLLGLG",
            "Totaka": "LLGLLGLLGLLG",
            "Sragvini": "GLGGLGGLGGLG",
            "Praharshini": "GGGLLLLGLGLGG",
            "Ruchira": "LGLGLLLLGLGLG",
            "Vasantatilaka": "GGLGLLLGLLGLGG",
            "Malini": "LLLLLLGGGLGGLGG",
            "Panchachamara": "LGLGLGLGLGLGLGLG",
            "Shikharini": "LGGGGGLLLLLGGLLLG",
            "Mandakranta": "GGGGLLLLLGGLGGLGG",
            "Harini": "LLLLLGGGGGLGLLGLG",
            "Prithvi": "LGLLLGLGLLLGLGGLG",
            "Shardulavikridita": "GGGLLGLGLLLGGGLGGLG",
            "Sragdhara": "GGGGLGGLLLLLLGGLGGLGG",
        }
        cat_code = f"""
        const pats = {json.dumps(samavritta_patterns)};
        const out = {{}};
        for (const [name, pat] of Object.entries(pats)) {{
            const pada = pat.split("").map(w => w === "G" ? "ता" : "त").join("");
            const verse = `${{pada}}\\n${{pada}} ।\\n${{pada}}\\n${{pada}} ॥ 1 ॥`;
            const r = detectChandas(verse);
            out[name] = {{ meterName: r.meterName, isValid: r.isValid, syl: r.syllablesPerPada }};
        }}
        console.log(JSON.stringify(out));
        """
        cat_out = json.loads(self.run_chandas_node(cat_code))
        for expected_name, pat in samavritta_patterns.items():
            self.assertEqual(cat_out[expected_name]["meterName"], expected_name)
            self.assertTrue(cat_out[expected_name]["isValid"], f"Failed validity for {expected_name}")
            self.assertEqual(cat_out[expected_name]["syl"], [len(pat)] * 4)

    def test_format_shloka_auto_line_breaking_and_with_meter(self):
        with open("content/ramayana/mangala_shloka.json", "r", encoding="utf-8") as f:
            mangala = json.load(f)
        with open("content/shlok_mala/shlok_mala_1.json", "r", encoding="utf-8") as f:
            sm1 = {s["id"]: s["sanskrit"] for s in json.load(f)["shlokas"]}

        m1 = mangala["verses"][0]["text"]
        m17 = mangala["verses"][16]["text"]
        sh_s1_1l = sm1["SH_S1"].replace("\n", " ")
        sh_s8_1l = sm1["SH_S8"].replace("\n", " ")
        sh_s48_1l_danda = sm1["SH_S48"].replace("\n", " ")
        sh_s48_1l_nodanda = sm1["SH_S48"].replace(" ।\n", " ").replace("\n", " ")
        m1_1l = m1.replace("\n", " ")
        ram_v061 = "चकार सख्यं रामेण प्रीतश्चैवाग्निसाक्षिकम् ततो वानरराजेन वैरानुकथनं प्रति ॥1.1.61 ॥"
        ardha = "वेदवेदाङ्गतत्त्वज्ञो धनुर्वेदे च निष्ठितः ॥1.1.14॥"

        code = f"""
        const out = {{
            anuWithDanda: formatShlokaLines({json.dumps(sh_s1_1l)}),
            anuNoDanda: formatShlokaLines({json.dumps(ram_v061)}),
            anu6Pada: formatShlokaLines({json.dumps(sh_s8_1l)}),
            upajatiDanda: formatShlokaLines({json.dumps(sh_s48_1l_danda)}),
            upajatiNoDanda: formatShlokaLines({json.dumps(sh_s48_1l_nodanda)}),
            shardula1L: formatShlokaLines({json.dumps(m1_1l)}),
            shardulaReflow: formatShlokaLines({json.dumps(m1)}, {{ forceMeterReflow: true }}),
            proseReflow: formatShlokaLines({json.dumps(m17)}, {{ forceMeterReflow: true }}),
            ardha16: formatShlokaLines({json.dumps(ardha)}),
            withMeter: formatShlokaWithMeter({json.dumps(sh_s48_1l_danda)}),
        }};
        const wmWithErr = formatShlokaWithMeter(
            "मानिषाद प्रतिष्ठां त्वमगमः शाश्वतीः समाः । यत्क्रौंचमिथुनादेकमवधीः कामनिरतम् ॥ 1 ॥"
        );
        console.log(JSON.stringify({{ ...out, wmWithErr }}));
        """
        out = json.loads(self.run_chandas_node(code))

        self.assertEqual(len(out["anuWithDanda"]), 2)
        self.assertTrue(out["anuWithDanda"][0].endswith(" ।"))
        self.assertTrue(out["anuWithDanda"][1].endswith("॥ 1 ॥"))

        self.assertEqual(len(out["anuNoDanda"]), 2)
        self.assertTrue(out["anuNoDanda"][1].endswith("॥1.1.61 ॥"))

        self.assertEqual(len(out["anu6Pada"]), 3)
        self.assertTrue(out["anu6Pada"][0].endswith(" ।"))
        self.assertTrue(out["anu6Pada"][1].endswith(" ।"))
        self.assertTrue(out["anu6Pada"][2].endswith("॥ 8 ॥"))

        self.assertEqual(len(out["upajatiDanda"]), 4)
        self.assertTrue(out["upajatiDanda"][1].endswith(" ।"))
        self.assertTrue(out["upajatiDanda"][3].endswith("॥ 48 ॥"))

        self.assertEqual(len(out["upajatiNoDanda"]), 4)
        self.assertTrue(out["upajatiNoDanda"][3].endswith("॥ 48 ॥"))

        for key in ("shardula1L", "shardulaReflow"):
            self.assertEqual(len(out[key]), 4)
            self.assertTrue(out[key][1].endswith(" ।"))
            self.assertTrue(out[key][3].endswith("॥ 1 ॥"))

        self.assertEqual(out["proseReflow"], [l.strip() for l in m17.split("\n") if l.strip()])
        self.assertEqual(out["ardha16"], [ardha])

        wm = out["withMeter"]
        self.assertEqual(len(wm["lines"]), 4)
        self.assertEqual(wm["meter"]["meterName"], "Upajati")
        self.assertEqual(wm["meter"]["syllablesPerPada"], [11, 11, 11, 11])
        self.assertTrue(wm["meter"]["isValid"])
        self.assertEqual(wm["meterClass"], "shloka-meter-standard")

        wme = out["wmWithErr"]
        self.assertEqual(len(wme["lines"]), 2)
        self.assertFalse(wme["meter"]["isValid"])
        cad_errs = [d for d in wme["meter"]["diagnostics"] if d["code"] == "ANUSHTUBH_CADENCE_ERROR"]
        self.assertEqual(len(cad_errs), 1)
        d0 = cad_errs[0]
        self.assertEqual(d0["lineIndex"], 1)
        self.assertEqual(wme["lines"][d0["lineIndex"]][d0["charStart"]:d0["charEnd"]], d0["snippet"])
        self.assertEqual(d0["snippet"], "मनिर")

    def test_chandas_diagnostics_catches_anusvara_makara_and_dropped_syllables(self):
        with open("content/shlok_mala/shlok_mala_1.json", "r", encoding="utf-8") as f:
            sm1 = {s["id"]: s["sanskrit"] for s in json.load(f)["shlokas"]}
        with open("content/shlok_mala/shlok_mala_4.json", "r", encoding="utf-8") as f:
            sm4 = {s["id"]: s["sanskrit"] for s in json.load(f)["shlokas"]}

        sh_s48 = sm1["SH_S48"]
        mak2 = sm4["makaranda-shlok-2"]
        sh_s1 = sm1["SH_S1"]

        # 1. Missing anusvara on Guru syllable in Shardulavikridita (before non-conjunct बलिभोजने)
        missing_anusvara = mak2.replace("कारुण्यं", "कारुण्य")
        # 2. Unexpected Guru on Laghu syllable in Upajati (position 2: त -> ता)
        unexpected_guru = sh_s48.replace("शिलातले", "शिलाताले")
        # 3. Missing terminal makara halant causing extra syllable (lineIndex 3)
        missing_makara = sh_s48.replace("बहुवाक्यजातम्", "बहुवाक्यजातम")
        # 4. Dropped syllable in Upajati pada 1
        dropped_syl = sh_s48.replace("सार्धमुदारशीला", "सार्धदारशीला")
        # 5. Extra syllable in Upajati pada 1
        extra_syl = sh_s48.replace("सार्धमुदारशीला", "सार्धमुदारशीलाया")
        # 6. Padanta anusvara before vowel (SH_S10)
        padanta_anusvara = sm1["SH_S10"]
        # 7. Padanta makara before consonant
        padanta_makara = (
            "रामेण सह गच्छामि रामम् नमामि सर्वदा ।\n"
            "यत्क्रौंचमिथुनादेकमवधीः काममोहितम् ॥ 1 ॥"
        )
        # 8. Anushtubh cadence error (even pada 5-7 = LLL instead of LGL)
        anu_cadence_err = sh_s1.replace("काममोहितम्", "कामनिरतम्")
        # 9. Punctuation & spacing errors
        punct_err = (
            "मानिषाद  प्रतिष्ठां त्वमगमः शाश्वतीः समाः।\n"
            "यत्क्रौंचमिथुनादेकमवधीः काममोहितम् ॥1 ॥"
        )

        cases = {
            "missing_anusvara": missing_anusvara,
            "unexpected_guru": unexpected_guru,
            "missing_makara": missing_makara,
            "dropped_syl": dropped_syl,
            "extra_syl": extra_syl,
            "padanta_anusvara": padanta_anusvara,
            "padanta_makara": padanta_makara,
            "anu_cadence_err": anu_cadence_err,
            "punct_err": punct_err,
        }

        code = f"""
        function applyFix(text, fix) {{
            const lines = text.split("\\n");
            const line = lines[fix.lineIndex];
            lines[fix.lineIndex] = line.slice(0, fix.charStart) + fix.replacement + line.slice(fix.charEnd);
            return lines.join("\\n");
        }}
        const cases = {json.dumps(cases)};
        const report = {{}};
        for (const [k, txt] of Object.entries(cases)) {{
            const res = k === "unexpected_guru"
                ? detectChandas(txt, {{ genre: "CLASSICAL" }})
                : detectChandas(txt);
            const lines = txt.split("\\n");
            const spans = scanSyllableSpans(txt);
            const spanOk = spans.every(s => lines[s.lineIndex].slice(s.charStart, s.charEnd) === s.text);
            const diagSlices = res.diagnostics.map(d => ({{
                ...d,
                sliced: lines[d.lineIndex].slice(d.charStart, d.charEnd),
                boundsOk: d.charStart >= 0 && d.charEnd <= lines[d.lineIndex].length && d.charStart <= d.charEnd,
            }}));
            report[k] = {{ res, spanOk, diagSlices }};
        }}
        const maFix = report.missing_anusvara.diagSlices.find(d => d.code === "MISSING_ANUSVARA_OR_VISARGA").autoFix;
        const maAfter = detectChandas(applyFix(cases.missing_anusvara, maFix));

        const mkFix = report.missing_makara.diagSlices.find(d => d.code === "MISSING_TERMINAL_MAKARA_HALANT").autoFix;
        const mkAfterText = applyFix(cases.missing_makara, mkFix);
        const mkAfter = detectChandas(mkAfterText);

        const paFix = report.padanta_anusvara.diagSlices.find(d => d.code === "PADANTA_ANUSVARA_BEFORE_VOWEL").autoFix;
        const paAfter = detectChandas(applyFix(cases.padanta_anusvara, paFix));

        const pmFix = report.padanta_makara.diagSlices.find(d => d.code === "PADANTA_MAKARA_BEFORE_CONSONANT").autoFix;
        const pmAfter = detectChandas(applyFix(cases.padanta_makara, pmFix));

        console.log(JSON.stringify({{ report, maAfter, mkAfterText, mkAfter, paAfter, pmAfter }}));
        """
        out = json.loads(self.run_chandas_node(code))
        rep = out["report"]

        for name, entry in rep.items():
            self.assertTrue(entry["spanOk"], f"Span UTF-16 slice mismatch in {name}")
            for d in entry["diagSlices"]:
                self.assertTrue(d["boundsOk"], f"Invalid diagnostic UTF-16 bounds in {name}: {d}")

        # 1. MISSING_ANUSVARA_OR_VISARGA
        ma_diags = [d for d in rep["missing_anusvara"]["diagSlices"] if d["code"] == "MISSING_ANUSVARA_OR_VISARGA"]
        self.assertTrue(len(ma_diags) >= 1)
        self.assertEqual(ma_diags[0]["lineIndex"], 1)
        self.assertEqual(ma_diags[0]["sliced"], "ण्य")
        self.assertTrue(out["maAfter"]["isValid"])

        # 2. UNEXPECTED_GURU_WEIGHT
        ug_diags = [d for d in rep["unexpected_guru"]["diagSlices"] if d["code"] == "UNEXPECTED_GURU_WEIGHT"]
        self.assertTrue(len(ug_diags) >= 1)
        self.assertEqual(ug_diags[0]["lineIndex"], 1)
        self.assertEqual(ug_diags[0]["sliced"], "ता")

        # 3. MISSING_TERMINAL_MAKARA_HALANT
        mk_diags = [d for d in rep["missing_makara"]["diagSlices"] if d["code"] == "MISSING_TERMINAL_MAKARA_HALANT"]
        self.assertEqual(len(mk_diags), 1)
        self.assertEqual(mk_diags[0]["lineIndex"], 3)
        self.assertEqual(mk_diags[0]["sliced"], "म")
        self.assertIn("बहुवाक्यजातम्", out["mkAfterText"])
        self.assertTrue(out["mkAfter"]["isValid"])

        # 4. DROPPED_SYLLABLE
        dr_diags = [d for d in rep["dropped_syl"]["diagSlices"] if d["code"] == "DROPPED_SYLLABLE"]
        self.assertEqual(len(dr_diags), 1)
        self.assertEqual(dr_diags[0]["lineIndex"], 0)

        # 5. EXTRA_SYLLABLE
        ex_diags = [d for d in rep["extra_syl"]["diagSlices"] if d["code"] == "EXTRA_SYLLABLE"]
        self.assertEqual(len(ex_diags), 1)
        self.assertEqual(ex_diags[0]["lineIndex"], 0)

        # 6. PADANTA_ANUSVARA_BEFORE_VOWEL
        pa_diags = [d for d in rep["padanta_anusvara"]["diagSlices"] if d["code"] == "PADANTA_ANUSVARA_BEFORE_VOWEL"]
        self.assertEqual(len(pa_diags), 1)
        self.assertEqual(pa_diags[0]["sliced"], "मं")
        self.assertEqual(pa_diags[0]["autoFix"]["replacement"], "मम्")
        self.assertEqual(
            [d for d in out["paAfter"]["diagnostics"] if d["code"] == "PADANTA_ANUSVARA_BEFORE_VOWEL"],
            [],
        )

        # 7. PADANTA_MAKARA_BEFORE_CONSONANT
        pm_diags = [d for d in rep["padanta_makara"]["diagSlices"] if d["code"] == "PADANTA_MAKARA_BEFORE_CONSONANT"]
        self.assertEqual(len(pm_diags), 1)
        self.assertEqual(pm_diags[0]["sliced"], "मम्")
        self.assertEqual(pm_diags[0]["autoFix"]["replacement"], "मं")
        self.assertEqual(
            [d for d in out["pmAfter"]["diagnostics"] if d["code"] == "PADANTA_MAKARA_BEFORE_CONSONANT"],
            [],
        )

        # 8. ANUSHTUBH_CADENCE_ERROR
        ac_diags = [d for d in rep["anu_cadence_err"]["diagSlices"] if d["code"] == "ANUSHTUBH_CADENCE_ERROR"]
        self.assertEqual(len(ac_diags), 1)
        self.assertEqual(ac_diags[0]["lineIndex"], 1)
        self.assertEqual(ac_diags[0]["sliced"], "मनिर")

        # 9. PUNCTUATION_OR_SPACING_ERROR
        pu_diags = [d for d in rep["punct_err"]["diagSlices"] if d["code"] == "PUNCTUATION_OR_SPACING_ERROR"]
        self.assertEqual(len(pu_diags), 3)
        self.assertEqual({d["sliced"] for d in pu_diags}, {"  ", "।", "॥"})

    def test_arsha_upajati_license_and_validate_upajati_pada(self):
        with open("content/shlok_mala/shlok_mala_3.json", "r", encoding="utf-8") as f:
            sm3 = {s["id"]: s["sanskrit"] for s in json.load(f)["shlokas"]}
        gita_2_5 = sm3["gita-shlok-4"]

        code = f"""
        const {{ validateUpajatiPada }} = require({json.dumps(self.compiled_chandas_js)});
        const gitaArsha = detectChandas({json.dumps(gita_2_5)});
        const gitaClassical = detectChandas({json.dumps(gita_2_5)}, {{ genre: 'CLASSICAL' }});
        const padaArsha = validateUpajatiPada('GGGGGLLGLGG'.split(''), 'ARSHA');
        const padaClassical = validateUpajatiPada('GGGGGLLGLGG'.split(''), 'CLASSICAL');
        const padaIndra = validateUpajatiPada('GGLGGLLGLGG'.split(''), 'CLASSICAL');
        const padaBadLen = validateUpajatiPada('GGLGGLLGLG'.split(''));
        const padaBadCadence = validateUpajatiPada('GGGGGGGGGGG'.split(''), 'ARSHA');
        console.log(JSON.stringify({{ gitaArsha, gitaClassical, padaArsha, padaClassical, padaIndra, padaBadLen, padaBadCadence }}));
        """
        res = json.loads(self.run_chandas_node(code))

        self.assertTrue(res["gitaArsha"]["isValid"])
        self.assertTrue(res["gitaArsha"]["isArshaVariant"])
        self.assertEqual(res["gitaArsha"]["diagnostics"], [])
        self.assertIn("आर्ष-उपजातिः", res["gitaArsha"]["meterSanskrit"])

        self.assertFalse(res["gitaClassical"]["isValid"])
        self.assertEqual(
            [d["code"] for d in res["gitaClassical"]["diagnostics"]],
            ["UNEXPECTED_GURU_WEIGHT"],
        )

        self.assertTrue(res["padaArsha"]["isValid"])
        self.assertEqual(res["padaArsha"]["diagnosticLevel"], "INFO_ARSHA_LICENSE")
        self.assertFalse(res["padaClassical"]["isValid"])
        self.assertEqual(res["padaClassical"]["diagnosticLevel"], "ERROR")
        self.assertTrue(res["padaIndra"]["isValid"])
        self.assertEqual(res["padaIndra"]["diagnosticLevel"], "NONE")
        self.assertFalse(res["padaBadLen"]["isValid"])
        self.assertFalse(res["padaBadCadence"]["isValid"])


if __name__ == "__main__":
    unittest.main()
