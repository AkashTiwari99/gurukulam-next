'use client';

import * as React from 'react';
import { useTheme } from 'next-themes';
import { Sun, Moon, Laptop, ScrollText } from 'lucide-react';

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="w-9 h-9 rounded-full border border-border-subtle bg-surface flex items-center justify-center opacity-50">
        <Sun className="w-4 h-4 text-textMuted" />
      </div>
    );
  }

  const cycleTheme = () => {
    if (theme === 'system') setTheme('light');
    else if (theme === 'light') setTheme('bhojpatra');
    else if (theme === 'bhojpatra') setTheme('dark');
    else setTheme('system');
  };

  const getThemeTitle = () => {
    if (theme === 'bhojpatra') return 'Current theme: भोजपत्र / Bhojpatra Parchment (Click to switch)';
    if (theme === 'light') return 'Current theme: Light (Click to switch)';
    if (theme === 'dark') return 'Current theme: Dark (Click to switch)';
    return 'Current theme: System (Click to switch)';
  };

  return (
    <button
      type="button"
      onClick={cycleTheme}
      className={`w-9 h-9 rounded-full border border-border-subtle bg-surface hover:bg-subtle flex items-center justify-center transition-all duration-200 text-textSecondary hover:text-accent focus:outline-none focus:ring-2 focus:ring-accent ${
        theme === 'bhojpatra' ? 'border-accent/40 bg-accent-soft/30' : ''
      }`}
      title={getThemeTitle()}
      aria-label="Switch color theme"
    >
      {theme === 'light' && <Sun className="w-4 h-4 text-accent" />}
      {theme === 'bhojpatra' && <ScrollText className="w-4 h-4 text-accent" />}
      {theme === 'dark' && <Moon className="w-4 h-4 text-accent" />}
      {theme === 'system' && <Laptop className="w-4 h-4 text-accent" />}
    </button>
  );
}
