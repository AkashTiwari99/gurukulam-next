<div align="center">

# Gurukulam

### *Fundamentals-First Neuro-Symbolic Sanskrit & Vedic Platform*

**Complete Valmiki Ramayana, 13-script transliteration, deterministic Aṣṭādhyāyī & Piṅgala Chandas rule engines, zero-login study tools, and rule-verified synthetic data — statically exported for `$0` hosting.**

[![Live Site](https://img.shields.io/badge/Live_Site-akashtiwari99.github.io%2Fgurukulam--next-FF6B00?style=flat-square)](https://akashtiwari99.github.io/gurukulam-next/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-14-black?style=flat-square)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square)](https://www.typescriptlang.org/)
[![Hugging Face](https://img.shields.io/badge/HF_Adapter-gurukulam--panini--sft--v1-yellow?style=flat-square)](https://huggingface.co/akash99a/gurukulam-panini-sft-v1)

</div>

---

## Architecture: Immortal Core vs. Swappable Layer

`gurukulam-next` does not copy static lookup tables or let LLMs guess Sanskrit grammar. Permanent linguistic truth lives in pure, deterministic TypeScript rule engines; neural models sit strictly in a decoupled pedagogy layer:

- **Immortal Core (deterministic, zero-hallucination):**
  - Pure Aṣṭādhyāyī engines (`src/lib/panini/`): `paniniDhatuEngine.ts`, `paniniSubantaEngine.ts`, `paniniSandhiSamasaEngine.ts`, `paniniTaddhitaEngine.ts`, `paniniShabdabodhaEngine.ts`, `pratyaharaEngine.ts`, and declarative competition compiler [`src/lib/panini/paniniRuleCore.ts`](src/lib/panini/paniniRuleCore.ts) (`sapādasaptādhyāyī`, `tripādī` `8.2.1`, `ābhīya` `6.4.22`, and `apavāda > antaraṅga > nitya > para` precedence).
  - Pure Piṅgala Chandas prosody engine (`src/lib/prosody/ShastraDrivenProsodyEngine.ts`, `src/lib/chandasDetector.ts`) and grammar audit engine (`src/lib/grammar/ShastraGrammarEngine.ts`).
  - Audited open corpora: Valmiki Ramayana (`645` sargas, `~23,000+` verses with Sanskrit `vyākhyā`) and `Shlok Mala` (`616` verses, trilingual + audio).
  - Pure zero-DB MCP server: [`mcp/gurukulam-mcp.ts`](mcp/gurukulam-mcp.ts) (`7` deterministic tools).
- **Swappable Layer (pedagogy & AI):**
  - Emergent synthetic data factory: [`scripts/generateSyntheticPaniniData.ts`](scripts/generateSyntheticPaniniData.ts).
  - Colab T4 QLoRA + RLVR notebook: [`notebooks/gurukulam_panini_rlvr_colab.ipynb`](notebooks/gurukulam_panini_rlvr_colab.ipynb).
  - Published research checkpoint: [`akash99a/gurukulam-panini-sft-v1`](https://huggingface.co/akash99a/gurukulam-panini-sft-v1) (`Qwen/Qwen2.5-1.5B-Instruct`, 4-bit NF4 QLoRA, `apache-2.0`).

---

## Core Features

- **Valmiki Ramayana & Shlok Mala Readers** (`/books/ramayana`, `/books/shlok-mala/[id]`): 7 kāṇḍas, deep-linkable verse IDs (`RAM_k01_S001_V001`), sharded client-side search across `23,982` indexed verses.
- **13-Script Transliteration Engine** (`src/lib/transliterate.ts`, zero deps): `Devanagari`, `English`, `IAST`, `SLP1`, `Harvard-Kyoto (HK)`, `ITRANS`, `Grantha`, `Śāradā`, `Telugu`, `Kannada`, `Gujarati`, `Bengali`, `Malayalam` with lossless Roman ↔ Devanagari NFC round-trips.
- **Fundamentals Reading Pad & Rule Teacher** (`/pad`): Browser-local Chandas scan, grammar audit, `śabdabodha`/`kāraka`, `alaṅkāra`, 13-script conversion, and live **why this sūtra fired (and which competing rules were blocked)** traces.
- **Zero-Login Abhyāsa SRS & Māheśvara Explorer** (`/abhyasa`): IndexedDB SM-2 spaced repetition flashcards, interactive 14 Māheśvara Sūtras `pratyāhāra` highlighter, and JSON/Markdown/BibTeX/TEI-XML export.
- **Pāṇini Studio & Vedic Keyboard** (`/tools`, `/keyboard`): Subanta, Dhātu (10 gaṇas, 6 voices, kṛdanta), Sandhi, Samāsa, Taddhita, Śabdabodha, plus Vedic Extensions (`U+1CD0–U+1CF4`) and Sāmaveda marks (`U+A8E0–U+A8F4`).
- **Scholar Proofreading Flywheel** (`/shodhan`): Priority-queued prosody/grammar defects with GitHub-PR-backed automated application (`apply-approved-shodhan.yml`).

---

## Verified Benchmarks

### 1. Pure Rule Engines (`scripts/auditPaniniEngines.ts`, zero root lookup tables)
| Benchmark | Score | Exact Scope / Denominator |
| --- | ---: | --- |
| **Dhātu `laṭ` (`प्रथमपुरुष एकवचन`)** | **`2,019 / 2,229` (`90.58%`)** | *laṭ* 3rd-person-singular target form (`rows[0][0]`, e.g., `भवति`) across all `2,229` Dhātupāṭha roots (`G01`–`G10`) |
| **Subanta `1.1` (gender-aware)** | **`209 / 239` (`87.45%`)** | Nominative singular across tested nominal stems |
| **Sandhi gold competition set** | **`14 / 14` (`100%`)** | Padānta vs. intra-pada `ac`/`hal`/`visarga` competition cases |
| **Liṭ perfect verb probes** | **`5 / 5` (`100%`)** | `परिपप्रच्छ`, `जगाम`, `उवाच`, `बभूव`, `ददर्श` tagged `TIN / KRIYA` |

Per-gaṇa `laṭ` breakdown: `G01` `92.7%` · `G02` `85.5%` · `G03` `96.2%` · `G04` `93.8%` · `G05` `86.8%` · `G06` `87.9%` · `G07` `88.0%` · `G08` `90.0%` · `G09` `78.9%` · `G10` `88.0%`.

### 2. Synthetic Dataset & Colab T4 QLoRA v1 (`akash99a/gurukulam-panini-sft-v1`)
- **Dataset (`artifacts/panini-audit/synthetic_panini_traces.jsonl.gz`):** **`5,378` generated SLP1 traces** (compressed in git; uncompressed `.jsonl` gitignored and regenerated by `npm run panini:pipeline`), split strictly by entity key (**`4,892` train / `486` val**, `0%` train/val leakage): `dhatu_prakriya` (`4,308`), `subanta_prakriya` (`980`), `sandhi_competition` (`57`), `samasa_synthesis` (`14`), `pratyahara` (`13`), `chandas_scan` (`6`).
- **Tokenizer Fertility (`M4`, `60` traces on `Qwen2.5-1.5B-Instruct`):** Devanagari `2,068` tokens vs. **`SLP1` `441` tokens (`4.69×` token savings)**.
- **Unseen Dhātu Reward (`M6` baseline → Post-SFT v1, `n=20`, greedy, `max_new_tokens=320`):**
  - Reward scale (`0.0` to **`1.500`** max for `dhatu_prakriya`: `+1.0` exact Dev+SLP1 output + `+0.5` exact fired sūtras; up to **`2.000`** on competition items with `+0.5` blocked-sūtra bonus).
  - **`M6` Base Model:** `0.000 / 1.500`
  - **Post-SFT v1 (1 epoch, 306 steps, T4, loss `1.6025 → 0.0615`):** **`1.028 / 1.500`** (`16/20` all fired sūtras exact, `15/20` exact Devanagari, `11/20` exact Dev+SLP1).

---

## Quickstart & Verification (`0/1` Exit Gates)

```bash
# 1. Install dependencies
npm install

# 2. Run local dev server (open /pad, /abhyasa, /tools, /books/ramayana, /shodhan)
npm run dev

# 3. Verify strict TypeScript + full Vitest suite (25 files, 176 tests)
npx tsc --noEmit && npm test

# 4. Run full Panini pipeline (audit + 5,378 traces + notebook self-check + Vitest gates + MCP smoke)
npm run panini:pipeline

# 5. Build static export (670 static pages in out/)
npm run build
```

All four verification commands (`npx tsc --noEmit`, `npm test`, `npm run panini:pipeline`, `npm run build`) exit `0` when healthy.

---

## Using the Pure Rule MCP Server (`gurukulam-mcp`)

[`mcp/gurukulam-mcp.ts`](mcp/gurukulam-mcp.ts) exposes `7` deterministic zero-DB tools over stdio JSON-RPC 2.0 (`rule_trace_competition`, `sandhi_samasa`, `subanta_analyze`, `pratyahara_resolve`, `chandas_scan`, `grammar_audit`, `shabdabodha_analyze`). Register it in your MCP client config:

```json
{
  "mcpServers": {
    "gurukulam-mcp": {
      "command": "npx",
      "args": ["tsx", "<path-to-repo>/mcp/gurukulam-mcp.ts"],
      "timeout": 30000
    }
  }
}
```

---

## Current Scope & v2 Roadmap

- **Intentional `$0` static export:** The website deploys via GitHub Pages (`output: 'export'`) with zero mandatory backend or login; bookmarks, notes, and SM-2 SRS state live locally in IndexedDB with portable JSON/Markdown exports.
- **Decoupled v1 research adapter:** `akash99a/gurukulam-panini-sft-v1` is not wired into the browser UI yet. In v1, `sandhi_competition` represented only `1.06%` (`57/5,378`) of training traces, causing weak competition generalization and occasional CJK token leakage before v2 RLVR penalties.
- **v2 RLVR roadmap:**
  - Upsample `sandhi_competition`, `samasa_synthesis`, `pratyahara`, and `chandas_scan` (`15×–25×`) and run **Stage 5 (`GRPOTrainer`)** in [`notebooks/gurukulam_panini_rlvr_colab.ipynb`](notebooks/gurukulam_panini_rlvr_colab.ipynb) with the patched v2 strict section-parsed reward (`Fired sutras:` vs. `Blocked sutras:`) and `-1.0` CJK-character penalty.
  - Expand `G09` / `G02` / `G07` pure Aṣṭādhyāyī rules beyond `90.58%` across all `2,229` roots.
  - Close remaining pre-existing corpus formatting warnings in `shlok_mala` and integrate additional classical texts (Bhagavad Gita, Mahabharata, Upanishads).

---

## Contributing & License

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines. Code and authored commentaries are released under the **MIT License** ([LICENSE](LICENSE)); classical Sanskrit source texts are public-domain literature.
