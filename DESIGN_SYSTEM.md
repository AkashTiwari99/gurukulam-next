# Gurukulam Design System Rules (`DESIGN_SYSTEM.md`)

Comprehensive design system reference for integrating Figma designs and building UI consistently across `gurukulam-next` (Next.js 14 App Router, static export, React 18, Strict TypeScript, Tailwind CSS).

---

## 1. Token Definitions

Design tokens live in two files:
- **CSS Custom Properties (Runtime Themes)**: [`src/styles/globals.css`](src/styles/globals.css)
- **Tailwind Mapping**: [`tailwind.config.ts`](tailwind.config.ts)

No separate token transformation pipeline (e.g., Style Dictionary) is used; Tailwind utilities reference CSS variables directly so switching `data-theme` (`light`, `dark`, `bhojpatra`) updates the entire UI with zero runtime JS recalculation.

### Color Themes (`:root` / `[data-theme="*"]`)

| Token | Tailwind Class | Light (`Warm Ivory`) | Dark (`Warm Espresso`) | Bhojpatra (`Parchment`) |
| --- | --- | --- | --- | --- |
| `--bg-canvas` | `bg-canvas` | `#FAF7F2` | `#14110E` | `#F4EEDD` |
| `--bg-surface` | `bg-surface` | `#FFFFFF` | `#1D1915` | `#FAF6ED` |
| `--bg-subtle` | `bg-subtle` | `#F0EAE0` | `#27221C` | `#EAE2CE` |
| `--bg-glass` | `bg-glass` | `rgba(250,247,242,0.88)` | `rgba(20,17,14,0.88)` | `rgba(244,238,221,0.90)` |
| `--text-primary` | `text-textPrimary` | `#211A14` | `#EFE7DB` | `#2B2118` |
| `--text-secondary` | `text-textSecondary` | `#4E4338` | `#C2B6A7` | `#514132` |
| `--text-muted` | `text-textMuted` | `#635547` | `#A19384` | `#655240` |
| `--accent-primary` | `bg-accent` / `text-accent` | `#7A1F1F` | `#E0A26B` | `#7A3216` |
| `--accent-hover` | `hover:bg-accent-hover` | `#5E1414` | `#ECC095` | `#5E240E` |
| `--accent-soft` | `bg-accent-soft` | `rgba(122,31,31,0.09)` | `rgba(224,162,107,0.14)` | `rgba(122,50,22,0.11)` |
| `--ink-quote` | `text-inkQuote` | `#825300` | `#E0B45A` | `#754900` |
| `--ink-lemma` | `text-inkLemma` | `#213D82` | `#95B0EC` | `#1F3B7A` |
| `--ink-tika-rule` | `border-inkTika` / `text-inkTika` | `#00695C` | `#4DB6AC` | `#00695C` |
| `--text-on-accent` | `text-on-accent` | `#FAF7F2` | `#14110E` | `#FAF6ED` |
| `--border-subtle` | `border-border-subtle` | `rgba(33,26,20,0.10)` | `rgba(239,231,219,0.11)` | `rgba(43,33,24,0.10)` |
| `--border-strong` | `border-border-strong` | `rgba(33,26,20,0.20)` | `rgba(239,231,219,0.22)` | `rgba(43,33,24,0.20)` |
| `--status-success` | `text-status-success` | `#245F36` | `#6BBF82` | `#245C30` |
| `--status-warning` | `text-status-warning` | `#8A520E` | `#E3A952` | `#804C0E` |
| `--status-danger` | `text-status-danger` | `#A62F28` | `#E87A72` | `#9B2A22` |
| `--status-info` | `text-status-info` | `#213D82` | `#8BB4E3` | `#1F3B7A` |

### Typography

- **English / Latin UI**: `Plus Jakarta Sans` (`400`, `500`, `600`, `700`, `800`) loaded via Google Fonts in [`src/app/layout.tsx`](src/app/layout.tsx).
- **Sanskrit / Vedic Devanagari**: `Adishila SanVedic` (bundled locally at `public/fonts/AdishilaSanVedic.woff2` and `.ttf`), scoped via `unicode-range: U+0900-097F, U+1CD0-1CFF, U+A8E0-A8FF, U+200C-200D` and `size-adjust: 138%` (normal) / `142%` (bold) so every Devanagari glyph automatically uses Adishila while Latin stays in Plus Jakarta Sans.
- **Secondary Indic / Serif Stacks**: `Siddhanta` (`public/fonts/Siddhanta.ttf`), `Noto Serif`, `Noto Serif Telugu`, `Kannada`, `Gujarati`, `Bengali`, `Malayalam`.
- **Bold Emphasis Rules** (`src/styles/globals.css`): `h1–h4`, `strong`, `b`, `.font-bold` use `font-weight: 800`; `.font-semibold` uses `700`. Bold Devanagari glyphs add `-webkit-text-stroke: 0.35px currentColor` for crisp weight with single-weight TTF files.
- **Global Font Scaler**: `localStorage['gurukulam_font_scale']` (clamped `80%–115%`) applied pre-hydration in `src/app/layout.tsx`.

### Elevation & Touch Targets

- `--shadow-sm` → `shadow-subtle`
- `--shadow-md` → `shadow-elevated`
- `--target-size`: `36px` desktop, `44px` on `(pointer: coarse)`.

---

## 2. Component Library & Architecture

All UI components reside under `src/components/`, organized by domain (no Storybook; SSR contract tests live in `src/lib/panini/__tests__/paniniStudioUiContract.test.ts`):

- `src/components/layout/` — `Navbar.tsx` (single clean core bar: Home, Library, Programs, About dropdown, Contact), `Footer.tsx`
- `src/components/theme/` — `ThemeProvider.tsx`, `ThemeToggle.tsx`, `FontSizeControl.tsx`, `ScriptSwitcher.tsx`
- `src/components/home/` — `HomePageClient.tsx`, `DailySubhashitaWidget.tsx`, `InteractiveDinacharya.tsx`, `InteractivePillars.tsx`, `InteractiveFAQ.tsx`, `HomeInteractiveSections.tsx`
- `src/components/library/` — `LibraryHub.tsx` (core scriptures, PDF reader modal, bookmarks, single gateway card to `/vyakarana/`), `LibraryPageClient.tsx`
- `src/components/vyakarana/` — `VyakaranaHubClient.tsx` (unified single-page hub with 6 tabs: Pāṇini Studio, Śāstra & Kaumudī, Rule Teacher & Audit, SM-2 Flashcards, Vedic Keyboard, Script Converter)
- `src/components/tools/` — Reusable engines composed exclusively inside `/vyakarana/` (`PaniniStudioPanel.tsx`, `AshtadhyayiTreeExplorer.tsx`, `LiveSutraInspector.tsx`, `ShastraDarshanaTab.tsx`, `SkCourseTab.tsx`, `CandrikaReferenceView.tsx`, `ShabdabodhaAnalyzerPanel.tsx`, `TaddhitaAndAbhyasaPanel.tsx`, `SanskritRichText.tsx`)
- `src/components/keyboard/` — `VedicKeyboard.tsx` (single canonical instance rendered in `/vyakarana/` → Vedic Keyboard tab)
- `src/components/reader/` — `RamayanaGatewayClient.tsx`, `SargaReaderClient.tsx`, `ShlokaCard.tsx`, `ShlokaLineRenderer.tsx`, `ShlokMalaClient.tsx`, `KandaNavigation.tsx`
- `src/components/shodhan/` — `ScholarCorrectionBoard.tsx`, `UnifiedDefectPanel.tsx` (standalone `/shodhan/` route for GitHub PR proofreading; not linked in Navbar/Footer)
- `src/components/search/` — `FastSearchModal.tsx` (8-shard kanda search via `Ctrl+K` / `/`)
- `src/components/pwa/` — `PwaManager.tsx`

---

## 3. Frameworks & Libraries

| Layer | Package / Version |
| --- | --- |
| Framework | `next@^14.2.20` (`output: 'export'`, `trailingSlash: true`) |
| UI Runtime | `react@^18.3.1`, `react-dom@^18.3.1` |
| Theme Switching | `next-themes@^0.3.0` (`[data-theme]`) |
| Styling | `tailwindcss@^3.4.15`, `autoprefixer`, `postcss` |
| Icons | `lucide-react@^0.460.0` |
| Language & Tests | `typescript@^5.6.3` (strict, zero `any`), `vitest@^5.1.2`, `eslint-config-next@^14.2.20` |

Build pipeline (`package.json`):
- `npm run dev` — Next.js dev server
- `npm run prebuild` — `build:panini-link` + `build:search-index`
- `npm run build` — Static export (`670`+ pre-rendered pages)
- `npm run lint` — `next lint`
- `npm test` — `vitest run`

---

## 4. Asset Management

- Static assets live under `public/`:
  - `public/fonts/` — `AdishilaSanVedic.woff2`, `AdishilaSanVedic.ttf`, `Siddhanta.ttf`
  - `public/images/` — Campus/heritage imagery
  - `public/pdf/` — Downloadable research PDFs
  - `public/panini-data/` — 22 consolidated, SHA-256 verified JSON shards + `manifest.json`
  - `public/search-index/` — 8 kanda-sharded search indices + `manifest.json`
- **Asset URL Helper**: Always resolve static paths via [`getAssetPath`](src/lib/assets.ts) to respect `NEXT_PUBLIC_BASE_PATH` on GitHub Pages:

```ts
import { getAssetPath } from '@/lib/assets';
<img src={getAssetPath('/images/card4.jpg')} alt="Vedic Wisdom Manuscripts" />
```

- `images.unoptimized: true` is set in `next.config.mjs` for static export compatibility.

---

## 5. Icon System

- Single library: **`lucide-react`** (outline icons, `stroke-[1.5]` or `stroke-[1.75]`).
- Standard sizes: `w-4 h-4` (`16px`) for inline/buttons, `w-[18px] h-[18px]` in Navbar/tabs, `w-5 h-5` in modal headers/mobile menu.
- Color inherits `text-textSecondary`, `text-textMuted`, or `text-accent`. Decorative emojis are avoided in navigation and chrome.

---

## 6. Styling Approach

- **Utility-first Tailwind CSS** configured in `tailwind.config.ts` with CSS custom properties in `src/styles/globals.css`. No CSS-in-JS or Styled Components.
- **Anti-FOUC hydration script** in `src/app/layout.tsx` reads `theme`, `gurukulam_font_scale`, and `gurukulam_script` from `localStorage` before first paint.
- **Responsive Design**: Mobile-first Tailwind breakpoints (`sm`, `md`, `lg`, `xl`, `2xl`). Desktop horizontal Navbar engages at `xl` (`1280px+`) with `max-w-[1440px]` and `h-[74px]`; below `xl` a slide-over drawer takes over.
- **Accessibility**: Semantic HTML (`<header>`, `<nav>`, `<main>`, `role="tablist"`, `role="tab"`, `role="tabpanel"`), keyboard arrow navigation on tabs, `aria-label`/`aria-expanded`, `:focus-visible` accent outline, and `touch-action: manipulation`.

---

## 7. Project Structure & Navigation Contract

```text
src/
├── app/
│   ├── layout.tsx, page.tsx, not-found.tsx
│   ├── about/, campus/, contact/, gallery/, programs/, sanatan-dharma/, team/, vision-mission/
│   ├── library/              # Core scripture & PDF hub + ONLY gateway link to /vyakarana/
│   ├── vyakarana/            # Unified Sanskrit & Pāṇinian Vyākaraṇa hub (6 tabs, zero dupes)
│   ├── books/ramayana/, books/shlok-mala/[id]/
│   └── shodhan/              # Unlinked scholar PR proofreading board
├── components/               # Domain-grouped client & server UI components
├── context/                  # ScriptContext (i18n + 13 scripts), WorkbenchContext (student/researcher)
├── lib/                      # Pure deterministic engines (panini/, grammar/, prosody/, userStore/, i18n, transliterate)
└── styles/globals.css        # Fonts, theme tokens, base & Sanskrit typography rules
```

### Hard Architecture Rules

1. **Single Gateway to Vyākaraṇa**: Only `/library/` links to `/vyakarana/`. Never add Pāṇini, Workbench, Keyboard, or Śodhana links to `Navbar`, `Footer`, `HomePageClient`, `FastSearchModal`, or `not-found.tsx`.
2. **One Engine, One Home**: Never duplicate `VedicKeyboard`, `AshtadhyayiTreeExplorer`, `ShlokaDiagnosticCard` scanner, `Rule Teacher`, or `transliterate` across separate routes—compose everything once inside `/vyakarana/` (keeping `ShlokaDiagnosticCard` inline only inside scripture readers).
3. **Zero Raw Markup Leakage**: Render shard text through [`SanskritRichText`](src/components/tools/SanskritRichText.tsx) / `sanitizeDisplaySanskrit` so zero `$`, `#`, `{!`, `!}`, `{$`, `$}`, `[[...]]`, or `<<...>>` appear in visible text.
