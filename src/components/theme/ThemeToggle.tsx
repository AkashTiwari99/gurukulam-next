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

export function SegmentedThemeToggle({ className = '' }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const THEMES = [
    { id: 'light', label: 'दिन', icon: Sun, title: 'Light mode' },
    { id: 'bhojpatra', label: 'भोजपत्र', icon: ScrollText, title: 'Bhojpatra parchment theme' },
    { id: 'dark', label: 'रात्रि', icon: Moon, title: 'Dark mode' },
    { id: 'system', label: 'सिस्टम', icon: Laptop, title: 'System auto mode' },
  ];

  if (!mounted) {
    return (
      <div className={`grid grid-cols-4 gap-1 p-1 rounded-xl bg-subtle/70 border border-border-subtle ${className}`}>
        <div className="h-8 rounded-lg bg-surface opacity-50" />
        <div className="h-8 rounded-lg bg-surface opacity-50" />
        <div className="h-8 rounded-lg bg-surface opacity-50" />
        <div className="h-8 rounded-lg bg-surface opacity-50" />
      </div>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Theme mode"
      className={`grid grid-cols-4 gap-1 p-1 rounded-xl bg-subtle/70 border border-border-subtle ${className}`}
    >
      {THEMES.map((item) => {
        const Icon = item.icon;
        const isActive = theme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setTheme(item.id)}
            className={`flex flex-col sm:flex-row items-center justify-center space-y-0.5 sm:space-y-0 sm:space-x-1 py-1.5 px-1 rounded-lg text-[10px] font-semibold transition-all duration-150 min-h-[34px] ${
              isActive
                ? 'bg-accent text-on-accent shadow-xs'
                : 'text-textSecondary hover:text-textPrimary hover:bg-surface'
            }`}
            title={item.title}
          >
            <Icon className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
