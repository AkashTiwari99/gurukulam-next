import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class', '[data-theme="dark"]'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        subtle: 'var(--bg-subtle)',
        glass: 'var(--bg-glass)',
        textPrimary: 'var(--text-primary)',
        textSecondary: 'var(--text-secondary)',
        textMuted: 'var(--text-muted)',
        inkQuote: 'var(--ink-quote)',
        inkLemma: 'var(--ink-lemma)',
        inkTika: 'var(--ink-tika-rule)',
        'on-accent': 'var(--text-on-accent)',
        accent: {
          DEFAULT: 'var(--accent-primary)',
          hover: 'var(--accent-hover)',
          soft: 'var(--accent-soft)',
          on: 'var(--text-on-accent)',
        },
        border: {
          subtle: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
        },
        status: {
          success: 'var(--status-success)',
          warning: 'var(--status-warning)',
          danger: 'var(--status-danger)',
          info: 'var(--status-info)',
        },
      },
      boxShadow: {
        subtle: 'var(--shadow-sm)',
        elevated: 'var(--shadow-md)',
      },
      fontFamily: {
        vedic: ['"Adishila SanVedic"', '"AdishilaSanVedic"', '"Siddhanta"', '"Noto Serif Devanagari"', 'serif'],
        siddhanta: ['"Siddhanta"', '"Adishila SanVedic"', 'serif'],
        adishila: ['"Adishila SanVedic"', '"AdishilaSanVedic"', '"Siddhanta"', 'serif'],
        devanagari: ['"Adishila SanVedic"', '"AdishilaSanVedic"', '"Siddhanta"', '"Noto Serif Devanagari"', 'serif'],
        telugu: ['"Noto Serif Telugu"', '"Gautami"', '"Vani"', 'system-ui', 'serif'],
        kannada: ['"Noto Serif Kannada"', '"Tunga"', '"Kedage"', 'system-ui', 'serif'],
        gujarati: ['"Noto Serif Gujarati"', '"Shruti"', 'system-ui', 'serif'],
        bengali: ['"Noto Serif Bengali"', '"Vrinda"', '"Shonar Bangla"', 'system-ui', 'serif'],
        malayalam: ['"Noto Serif Malayalam"', '"Kartika"', 'system-ui', 'serif'],
        iast: ['"Plus Jakarta Sans"', '"Noto Serif"', 'Georgia', 'Cambria', '"Times New Roman"', 'serif'],
        sans: ['"Plus Jakarta Sans"', '"Adishila SanVedic"', '"AdishilaSanVedic"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        serif: ['"Noto Serif"', '"Adishila SanVedic"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};

export default config;
