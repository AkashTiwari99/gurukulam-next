#!/usr/bin/env python3
"""
Unit tests for the multi-script transliteration engine.
Validates Devanagari <-> IAST and Brahmic scripts (Telugu, Kannada, Gujarati, Bengali, Malayalam).
"""

import unittest
import subprocess
import json
import os
import shutil
import tempfile

class TestMultiScriptTransliteration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp_dir = tempfile.mkdtemp(prefix='gurukulam_transliterate_')
        # Compile transliterate.ts to commonjs for high-speed Node unit testing
        subprocess.run(
            [
                'npx', 'tsc', 'src/lib/transliterate.ts',
                '--target', 'es2020',
                '--module', 'commonjs',
                '--skipLibCheck',
                '--outDir', cls.temp_dir
            ],
            check=True,
            capture_output=True,
            text=True
        )
        cls.compiled_js = os.path.join(cls.temp_dir, 'transliterate.js')

    @classmethod
    def tearDownClass(cls):
        if os.path.exists(cls.temp_dir):
            shutil.rmtree(cls.temp_dir)

    def run_node_eval(self, code):
        cmd = f"const {{ transliterate, getScriptFontClass, SUPPORTED_SCRIPTS }} = require({json.dumps(self.compiled_js)});\n{code}"
        result = subprocess.run(
            ['node', '-e', cmd],
            capture_output=True,
            text=True,
            check=True
        )
        return result.stdout.strip()

    def test_supported_scripts_count(self):
        output = self.run_node_eval("console.log(SUPPORTED_SCRIPTS.length);")
        self.assertEqual(output, "13")

    def test_font_classes(self):
        code = """
        const scripts = ['devanagari', 'english', 'iast', 'telugu', 'kannada', 'gujarati', 'bengali', 'malayalam'];
        const res = scripts.map(s => getScriptFontClass(s));
        console.log(JSON.stringify(res));
        """
        output = json.loads(self.run_node_eval(code))
        self.assertEqual(output, [
            'font-devanagari',
            'font-iast',
            'font-iast',
            'font-telugu',
            'font-kannada',
            'font-gujarati',
            'font-bengali',
            'font-malayalam'
        ])

    def test_devanagari_identity(self):
        shloka = "तपःस्वाध्यायिरतं तपस्वी वाग्विदां वरम्।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम्॥ १॥"
        code = f"""
        const s = {json.dumps(shloka)};
        console.log(transliterate(s, 'devanagari'));
        """
        output = self.run_node_eval(code)
        self.assertEqual(output, shloka)

    def test_iast_transliteration(self):
        shloka = "तपःस्वाध्यायिरतं तपस्वी वाग्विदां वरम्।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम्॥ १॥"
        code = f"""
        const s = {json.dumps(shloka)};
        console.log(transliterate(s, 'iast'));
        """
        output = self.run_node_eval(code)
        expected = "tapaḥsvādhyāyirataṃ tapasvī vāgvidāṃ varam।\nnāradaṃ paripapraccha vālmīkirmunipuṅgavam॥ 1॥"
        self.assertEqual(output, expected)

    def test_conjuncts_iast(self):
        code = """
        const pairs = [
            ['क्ष', 'kṣa'],
            ['ज्ञ', 'jña'],
            ['त्र', 'tra'],
            ['द्य', 'dya'],
            ['श्र', 'śra'],
            ['स्वाध्याय', 'svādhyāya']
        ];
        const res = pairs.map(([dev, _]) => transliterate(dev, 'iast'));
        console.log(JSON.stringify(res));
        """
        output = json.loads(self.run_node_eval(code))
        self.assertEqual(output, ['kṣa', 'jña', 'tra', 'dya', 'śra', 'svādhyāya'])

    def test_dandas_invariant_across_all_scripts(self):
        text = "रामः। लक्ष्मणः॥"
        code = f"""
        const scripts = ['devanagari', 'iast', 'telugu', 'kannada', 'gujarati', 'bengali', 'malayalam'];
        const res = scripts.map(s => {{
            const out = transliterate({json.dumps(text)}, s);
            return out.includes('।') && out.includes('॥');
        }});
        console.log(JSON.stringify(res));
        """
        output = json.loads(self.run_node_eval(code))
        self.assertTrue(all(output))

    def test_bengali_overrides(self):
        text = "वरम् ळ"
        code = f"""
        const out = transliterate({json.dumps(text)}, 'bengali');
        console.log(out);
        """
        output = self.run_node_eval(code)
        # In Bengali: 'व' -> 'ব' (0x09AC), 'ळ' -> 'ল' (0x09B2)
        self.assertTrue(output.startswith('ব'))
        self.assertTrue(output.endswith('ল'))

    def test_indic_ramayana_verse_1_1_1(self):
        shloka = "तपःस्वाध्यायिरतं तपस्वी वाग्विदां वरम्।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम्॥ १॥"
        code = f"""
        const s = {json.dumps(shloka)};
        const telugu = transliterate(s, 'telugu');
        const kannada = transliterate(s, 'kannada');
        const gujarati = transliterate(s, 'gujarati');
        const malayalam = transliterate(s, 'malayalam');
        console.log(JSON.stringify({{ telugu, kannada, gujarati, malayalam }}));
        """
        output = json.loads(self.run_node_eval(code))
        # Validate Telugu
        self.assertIn("తపఃస్వాధ్యాయిరతం", output["telugu"])
        self.assertIn("॥ ౧॥", output["telugu"])
        # Validate Kannada
        self.assertIn("ತಪಃಸ್ವಾಧ್ಯಾಯಿರತಂ", output["kannada"])
        self.assertIn("॥ ೧॥", output["kannada"])
        # Validate Gujarati
        self.assertIn("તપઃસ્વાધ્યાયિરતં", output["gujarati"])
        self.assertIn("॥ ૧॥", output["gujarati"])
        # Validate Malayalam
        self.assertIn("തപഃസ്വാധ്യായിരതം", output["malayalam"])
        self.assertIn("॥ ൧॥", output["malayalam"])

    def test_sarga_titles_and_uvacha(self):
        title = "बालकाण्डे प्रथमः सर्गः"
        uvacha = "वाल्मीकिरुवाच"
        code = f"""
        const title = {json.dumps(title)};
        const uvacha = {json.dumps(uvacha)};
        const iastTitle = transliterate(title, 'iast');
        const teluguTitle = transliterate(title, 'telugu');
        const iastUvacha = transliterate(uvacha, 'iast');
        const teluguUvacha = transliterate(uvacha, 'telugu');
        console.log(JSON.stringify({{ iastTitle, teluguTitle, iastUvacha, teluguUvacha }}));
        """
        output = json.loads(self.run_node_eval(code))
        self.assertEqual(output["iastTitle"], "bālakāṇḍe prathamaḥ sargaḥ")
        self.assertIn("ప్రథమః సర్గః", output["teluguTitle"])
        self.assertEqual(output["iastUvacha"], "vālmīkiruvāca")
        self.assertEqual(output["teluguUvacha"], "వాల్మీకిరువాచ")

    def test_complex_sanskrit_words_iast(self):
        tests = [
            ["तस्मात्", "tasmāt"],
            ["भूयः", "bhūyaḥ"],
            ["अहम्", "aham"],
            ["भोः", "bhoḥ"],
            ["नैव", "naiva"],
            ["गौः", "gauḥ"],
            ["कथं", "kathaṃ"],
            ["कौसल्या", "kausalyā"],
            ["सौमित्रिः", "saumitriḥ"],
            ["विष्णवे", "viṣṇave"],
            ["प्रणम्य", "praṇamya"],
            ["उवाच", "uvāca"],
            ["ऋषिः", "ṛṣiḥ"],
            ["ॐ", "oṃ"],
            ["सोऽब्रवीत्", "so'bravīt"],
            ["श्रीरामः", "śrīrāmaḥ"]
        ]
        for inp, exp in tests:
            actual = self.run_node_eval(f"console.log(transliterate({json.dumps(inp)}, 'iast'));")
            self.assertEqual(actual, exp, f"Failed for {inp}: expected {exp}, got {actual}")

    def test_repha_rakar_indic(self):
        code = """
        const karma = {
            telugu: transliterate('कर्म', 'telugu'),
            kannada: transliterate('कर्म', 'kannada'),
            gujarati: transliterate('कर्म', 'gujarati'),
            bengali: transliterate('कर्म', 'bengali'),
            malayalam: transliterate('कर्म', 'malayalam')
        };
        const prakash = {
            telugu: transliterate('प्रकाश', 'telugu'),
            kannada: transliterate('प्रकाश', 'kannada'),
            gujarati: transliterate('प्रकाश', 'gujarati'),
            bengali: transliterate('प्रकाश', 'bengali'),
            malayalam: transliterate('प्रकाश', 'malayalam')
        };
        console.log(JSON.stringify({ karma, prakash }));
        """
        output = json.loads(self.run_node_eval(code))
        self.assertEqual(output["karma"]["telugu"], "కర్మ")
        self.assertEqual(output["karma"]["kannada"], "ಕರ್ಮ")
        self.assertEqual(output["karma"]["gujarati"], "કર્મ")
        self.assertEqual(output["karma"]["bengali"], "কর্ম")
        self.assertEqual(output["karma"]["malayalam"], "കര്മ")
        self.assertEqual(output["prakash"]["telugu"], "ప్రకాశ")
        self.assertEqual(output["prakash"]["bengali"], "প্রকাশ")

    def test_joiners_and_nukta_iast(self):
        code = """
        const cases = [
            ['त्वद\\u200d्गतेनान्तरात्मना', 'tvadgatenāntarātmanā'],
            ['भुङ्\\u200dक्ते', 'bhuṅkte'],
            ['मत्तमातङ्ग\\u200cगामिनम्', 'mattamātaṅgagāminam'],
            ['भर्तृ\\u093cन्', 'bhartṛn'],
        ];
        const res = cases.map(([inp]) => transliterate(inp, 'iast'));
        console.log(JSON.stringify(res));
        """
        output = json.loads(self.run_node_eval(code))
        self.assertEqual(output, [
            'tvadgatenāntarātmanā',
            'bhuṅkte',
            'mattamātaṅgagāminam',
            'bhartṛn',
        ])

if __name__ == '__main__':
    unittest.main()
