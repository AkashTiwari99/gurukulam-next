<div align="center">

# 🕉️ Gurukulam

### *Reviving Ancient Vedic Wisdom & Sanskrit Heritage*

**A digital Gurukul bringing the complete Valmiki Ramayana, 8-script transliteration, and Vedic Unicode tools to the modern web — statically deployed, zero backend.**

[![Live Site](https://img.shields.io/badge/🌐_Live_Site-akashtiwari99.github.io%2Fgurukulam--next-saffron?style=for-the-badge&color=FF6B00)](https://akashtiwari99.github.io/gurukulam-next/)
[![GitHub Stars](https://img.shields.io/github/stars/AkashTiwari99/gurukulam-next?style=for-the-badge&logo=github&color=FFD700)](https://github.com/AkashTiwari99/gurukulam-next/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/AkashTiwari99/gurukulam-next?style=for-the-badge&logo=github&color=FF6B00)](https://github.com/AkashTiwari99/gurukulam-next/network/members)
[![GitHub Issues](https://img.shields.io/github/issues/AkashTiwari99/gurukulam-next?style=for-the-badge&logo=github&color=red)](https://github.com/AkashTiwari99/gurukulam-next/issues)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-14-black?style=for-the-badge&logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Deployed on GitHub Pages](https://img.shields.io/badge/Deployed-GitHub_Pages-181717?style=for-the-badge&logo=github)](https://akashtiwari99.github.io/gurukulam-next/)

</div>

---

## 📖 About

**Gurukulam** is an open-source digital Gurukul — a modern platform rooted in the ancient Indian tradition of *gurukula* learning. It makes the wealth of Sanatan Dharma and Sanskrit literature digitally accessible to scholars, students, regional-language speakers, practitioners, and linguists around the world.

> *"A Gurukul is not just a school — it is where knowledge, discipline, and devotion meet. Gurukulam brings that timeless space into the digital age."*

The project is built entirely as a **static Next.js 14 export**, deployed to GitHub Pages with zero server infrastructure — meaning the entire Valmiki Ramayana and all Vedic tools work offline or on a CDN, forever.

---

## ✨ Features

### 📜 Complete Valmiki Ramayana
The most comprehensive digital edition of the Valmiki Ramayana available as open-source:
- **All 7 Kandas** — Balakanda, Ayodhyakanda, Aranyakanda, Kishkindhakanda, Sundarakanda, Yuddhakanda, Uttarakanda
- **654 Sarga JSON files** — the entire text, structured and machine-readable
- **~24,000 verses** with Sanskrit commentary in the style of **Govindraraja Bhashya** (*vyakhya*)
- Structured verse IDs (`RAM_k01_S001_V001`) for deep-linking and citation
- Speaker attribution (*uvacha*) per verse for dramatic/dramatic-structural analysis

### 🔤 8-Script Real-Time Transliteration Engine
A **zero-dependency, in-house transliteration engine** (`src/lib/transliterate.ts`) with instant, lossless script switching across:

| Script | Language |
|---|---|
| देवनागरी | Devanagari (default) |
| IAST | International Alphabet of Sanskrit Transliteration |
| తెలుగు | Telugu |
| ಕನ್ನಡ | Kannada |
| ગુજરાતી | Gujarati |
| বাংলা | Bengali |
| മലയാളം | Malayalam |
| English | Romanization |

Switch scripts globally — every verse, shloka, and UI string re-renders instantly.

### ⌨️ Full Vedic Unicode Virtual Keyboard
An interactive on-screen keyboard for composing Vedic Sanskrit on any device:
- All **34+ consonants** (including conjuncts: kṣa, jña, tra, dya, śra)
- All **14 vowels**, matras, virama, visarga, anusvara, candrabindu, avagraha
- **Full Vedic Extensions** block: udatta, anudatta, svarita variants, candra-below, double/triple svarita, ardhavisarga, nihshvasa, kathaka-anudatta (Unicode **U+1CD0–U+1CF4**)
- **Sama Veda svara marks**: karshana, shara, prenkha, 12 combining marks (Unicode **U+A8E0–U+A8F4**)
- Copy-to-clipboard, delete, clear, and return controls

> This is one of the **only open-source implementations** covering both Vedic Extensions and Sama Veda marks in a web UI.

### 🎵 Shlok Mala — Audio Recitation Library
- **120+ shlokas** with trilingual display (Sanskrit / Hindi / English)
- Each shloka paired with a `.m4a` audio file for recitation practice
- Ideal for *Nitya Paatha* (daily recitation) and memorization

### 🏛️ Digital Library (ग्रन्थागार)
- Hosts Valmiki Ramayana full text, Shlok Mala audio
- Downloadable scholarly research PDFs
- Structured hub linking to all canonical texts

### 🌅 Daily Subhashita Widget
A rotating daily Sanskrit *subhashita* (wise saying) on the homepage — a small dose of Vedic wisdom every day.

### 📅 Interactive Dinacharya
An interactive guide to the Vedic daily routine (*Dinacharya*) — from sunrise rituals to evening practice — built as a fully interactive React component.

### 🎨 Themes & Accessibility
- **Dark / Light / Bhojpatra** (पत्र — parchment) themes
- **Font size control** for readability across age groups
- Custom **AdishilaSanVedic** and **Siddhanta** Devanagari fonts for authentic rendering

### 🏫 Academic Programs Hub
- Pages for Sanskrit, Yoga, Ayurveda, and Philosophy programs
- Vision & Mission, Campus, Team, and Gallery pages
- Contact and community engagement

---

## 📸 Screenshots

<details>
<summary><strong>🖥️ Click to view screenshots</strong></summary>

### Homepage — Hero & Daily Subhashita
> `public/images/card1.jpg`

### Valmiki Ramayana Reader — Sarga View with Sanskrit Commentary
> `public/images/card2.jpg`

### 8-Script Transliteration Switcher
> `public/images/card3.jpg`

### Vedic Unicode Virtual Keyboard
> `public/images/card4.jpg`

### Shlok Mala — Audio Recitation Player
> `public/images/card5.jpg`

### Digital Library (ग्रन्थागार)
> `public/images/card6.jpg`

</details>

---

## 📊 Content Scale

| Metric | Count |
|---|---|
| Valmiki Ramayana Kandas | **7** |
| Sarga JSON files | **654** |
| Total verses (Ramayana) | **~24,000** |
| Shlok Mala shlokas (with audio) | **120+** |
| Scripts supported | **8** |
| Vedic Unicode ranges covered | **U+1CD0–U+1CF4, U+A8E0–U+A8F4** |
| Custom Vedic fonts | **3** (AdishilaSanVedic ×2, Siddhanta) |
| Academic program pages | **4+** |
| Interactive homepage widgets | **5** |
| Static export — no server needed | ✅ |

---

## 🛠️ Tech Stack

| Layer | Technology | Version |
|---|---|---|
| **Framework** | [Next.js](https://nextjs.org/) (App Router) | 14.2.20 |
| **Language** | [TypeScript](https://www.typescriptlang.org/) | 5.6.3 |
| **UI** | [React](https://react.dev/) | 18.3.1 |
| **Styling** | [Tailwind CSS](https://tailwindcss.com/) | 3.4.15 |
| **Theming** | [next-themes](https://github.com/pacocoursey/next-themes) | 0.3.0 |
| **Icons** | [lucide-react](https://lucide.dev/) | 0.460.0 |
| **Style utilities** | `clsx`, `tailwind-merge` | — |
| **Fonts** | AdishilaSanVedic, Siddhanta (custom) | — |
| **Deployment** | GitHub Pages (static export) | — |
| **Transliteration** | In-house (`src/lib/transliterate.ts`) | zero deps |

> **No backend. No database. No external API.** Everything — transliteration, search, theming, audio, PDFs — works from a static CDN.

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** ≥ 18.x
- **npm** ≥ 9.x (or `pnpm` / `yarn`)

### Local Development

```bash
# 1. Clone the repository
git clone https://github.com/AkashTiwari99/gurukulam-next.git
cd gurukulam-next

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Build for Production

```bash
# Build a production-optimised static export
npm run build
```

The output is generated in the `out/` directory — ready to serve from any CDN or static host.

### Lint

```bash
npm run lint
```

### Preview the Production Build Locally

```bash
# Serve the static export locally
npx serve out
# or
python3 -m http.server 8000 --directory out
```

---

## 📁 Project Structure

```
gurukulam/
├── src/
│   ├── app/                    # Next.js App Router pages
│   │   ├── page.tsx            # Homepage
│   │   ├── books/
│   │   │   ├── ramayana/
│   │   │   │   └── [kanda]/[sarga]/  # Dynamic sarga reader
│   │   │   └── shlok-mala/[id]/      # Shlok Mala reader
│   │   ├── library/            # Digital Library hub
│   │   ├── keyboard/           # Vedic Virtual Keyboard
│   │   ├── programs/           # Academic programs
│   │   ├── about/, contact/,
│   │   │   campus/, team/,
│   │   │   gallery/, vision-mission/,
│   │   │   sanatan-dharma/     # Informational pages
│   │   └── layout.tsx          # Root layout (themes, fonts)
│   ├── components/             # Reusable React components
│   │   ├── InteractiveDinacharya.tsx
│   │   ├── DailySubhashitaWidget.tsx
│   │   ├── FastSearchModal.tsx
│   │   ├── ScriptSwitcher.tsx  # 8-script UI switcher
│   │   ├── ThemeToggle.tsx
│   │   ├── FontSizeControl.tsx
│   │   └── ...
│   ├── lib/
│   │   ├── transliterate.ts    # Zero-dep 8-script engine
│   │   ├── i18n.ts             # UI string translations
│   │   └── ScriptContext.tsx   # Global script state
│   └── types/                  # TypeScript interfaces
├── content/
│   ├── ramayana/               # 654 sarga JSON files
│   │   ├── balakanda/          # 78 sargas
│   │   ├── ayodhyakanda/       # 120 sargas
│   │   ├── aranyakanda/        # 76 sargas
│   │   ├── kishkindhakanda/    # 68 sargas
│   │   ├── sundarakanda/       # 69 sargas
│   │   ├── yuddhakanda/        # 129 sargas
│   │   └── uttarakanda/        # 112 sargas
│   └── shlok-mala/
│       ├── shlok_mala_1.json   # 120 shlokas with audio refs
│       └── shlok_mala_2.json
├── public/
│   ├── images/                 # Card & gallery images
│   ├── audio/                  # .m4a shloka audio files
│   ├── fonts/                  # AdishilaSanVedic, Siddhanta
│   └── pdf/                    # Downloadable scholarly PDFs
├── next.config.mjs             # Static export config
├── tailwind.config.ts
├── CONTRIBUTING.md
└── package.json
```

---

## 📐 Sarga JSON Schema

Each of the 654 sarga files follows a consistent schema, enabling programmatic access to the full Ramayana:

```json
{
  "kanda": "balakanda",
  "sarga": 1,
  "title": "...",
  "verses": [
    {
      "id": "RAM_k01_S001_V001",
      "type": "shloka",
      "number": 1,
      "uvacha": "Valmiki",
      "text": "तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ...",
      "vyakhya": "..."
    }
  ]
}
```

The structured `RAM_k##_S###_V###` IDs are **deep-linkable** and **citation-friendly** — suitable for academic reference tools and cross-text concordance systems.

---

## 🤝 Contributing

**This project needs you.** Whether you are a Sanskrit scholar, a web developer, a designer, or simply someone who loves the tradition — there is meaningful work to do here.

### Ways to Contribute

| Area | What's Needed |
|---|---|
| 📜 **Content** | Add missing vyakhya (commentary) for sargas, verify verse accuracy, add more Vedic texts |
| 🔤 **Transliteration** | Improve script accuracy, add Tamil, Odia, Gurmukhi support |
| 🎵 **Audio** | Record or source `.m4a` recitations for Shlok Mala collection 2 |
| 🌐 **i18n / UI** | Translate UI strings into more Indian languages |
| ♿ **Accessibility** | ARIA labels, keyboard navigation, screen-reader support |
| 🐛 **Bug fixes** | See open [Issues](https://github.com/AkashTiwari99/gurukulam-next/issues) |
| 🎨 **Design** | Improve responsive layouts, Bhojpatra theme polish |
| 📚 **Library** | Add more scholarly PDFs, link canonical sources |

### How to Contribute

1. **Fork** the repository
2. **Create** a feature branch: `git checkout -b feature/my-contribution`
3. **Make** your changes
4. **Commit** with a clear message: `git commit -m "Add: Tamil script support to transliteration engine"`
5. **Push** and open a **Pull Request**

Please read [**CONTRIBUTING.md**](CONTRIBUTING.md) for detailed guidelines, code style, and the content contribution process.

> 💡 **First-time contributor?** Look for issues tagged `good first issue` or `help wanted` on the [Issues page](https://github.com/AkashTiwari99/gurukulam-next/issues).

---

## 🗺️ Roadmap

<details>
<summary><strong>📋 Planned Features</strong></summary>

- [ ] **Mahabharata** — structured JSON content, same reader infrastructure
- [ ] **Tamil & Odia** script support in the transliteration engine
- [ ] **Verse bookmarking** — save and share individual verses
- [ ] **User annotations** — private notes on verses (IndexedDB, no backend)
- [ ] **Concordance / word index** — search across all 24,000 verses
- [ ] **Progressive Web App (PWA)** — full offline support
- [ ] **Audio for all 120+ Shlok Mala entries** in collection 2
- [ ] **More Vedic texts** — Upanishads, Bhagavad Gita with commentary
- [ ] **Community translations** — crowdsourced Hindi/English verse translation

</details>

---

## 📜 License

This project is released under the **MIT License** — see the [LICENSE](LICENSE) file for full details.

The **textual content** (Valmiki Ramayana verses, Shlok Mala, Subhashitas) is sourced from public-domain Sanskrit literature. Commentary (*vyakhya*) authored for this project is released under the same MIT License.

---

## 🌟 Connect & Contribute

<div align="center">

**🕉️ This is more than a codebase — it is seva (सेवा).**

If Gurukulam has helped you study, recite, or explore Vedic wisdom, consider giving it a ⭐ — it helps others discover this resource.

| | |
|---|---|
| 🌐 **Live Site** | [akashtiwari99.github.io/gurukulam-next](https://akashtiwari99.github.io/gurukulam-next/) |
| 💻 **Repository** | [github.com/AkashTiwari99/gurukulam-next](https://github.com/AkashTiwari99/gurukulam-next) |
| 🐛 **Report an Issue** | [Open an Issue](https://github.com/AkashTiwari99/gurukulam-next/issues/new) |
| 💡 **Suggest a Feature** | [Start a Discussion](https://github.com/AkashTiwari99/gurukulam-next/discussions) |
| 🤝 **Contribute** | [Read CONTRIBUTING.md](CONTRIBUTING.md) |

</div>

---

<div align="center">

*सर्वे भवन्तु सुखिनः। सर्वे सन्तु निरामयाः।*
*May all be happy. May all be free from illness.*

**Built with 🙏 for the preservation of Sanatan Dharma and Sanskrit heritage.**

</div>
