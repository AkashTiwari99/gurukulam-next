'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ThemeToggle, SegmentedThemeToggle } from '../theme/ThemeToggle';
import { FontSizeControl, InlineFontSizeControl } from '../theme/FontSizeControl';
import { ScriptSwitcher } from '../theme/ScriptSwitcher';
import { Menu, X, ChevronDown, Search } from 'lucide-react';
import { FastSearchModal } from '../search/FastSearchModal';
import { useTranslation } from '@/context/ScriptContext';
import { useWorkbench } from '@/context/WorkbenchContext';
import { getScriptFontClass, transliterate } from '@/lib/transliterate';

export function Navbar() {
  const pathname = usePathname();
  const { t, script } = useTranslation();
  const { mode, toggleMode } = useWorkbench();
  const fontClass = getScriptFontClass(script);

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [mobileAboutOpen, setMobileAboutOpen] = React.useState(false);
  const [aboutDropdownOpen, setAboutDropdownOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);

  const aboutRef = React.useRef<HTMLDivElement>(null);

  const aboutLinks = React.useMemo(
    () => [
      { href: '/about', label: t('nav.aboutGurukulam'), desc: t('nav.aboutDesc') },
      { href: '/campus', label: t('nav.campus'), desc: 'Gurukul campus & serene surroundings' },
      { href: '/gallery', label: t('nav.gallery'), desc: 'Events, classes & heritage photos' },
      { href: '/vision-mission', label: t('nav.visionMission'), desc: t('nav.visionMissionDesc') },
      { href: '/sanatan-dharma', label: t('nav.sanatanDharma'), desc: t('nav.sanatanDharmaDesc') },
      { href: '/team', label: t('nav.faculty'), desc: t('nav.facultyDesc') },
    ],
    [t]
  );

  const directNavLinks = React.useMemo(
    () => [
      { href: '/programs', label: t('nav.programs') },
      { href: '/contact', label: t('nav.contact') },
    ],
    [t]
  );

  // Close menus on route change
  React.useEffect(() => {
    setMobileMenuOpen(false);
    setAboutDropdownOpen(false);
  }, [pathname]);

  // Lock body scroll when mobile menu is open
  React.useEffect(() => {
    if (mobileMenuOpen) {
      const orig = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = orig;
      };
    }
  }, [mobileMenuOpen]);

  // Close on Escape, click outside, or resize to desktop
  React.useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setAboutDropdownOpen(false);
        setSearchOpen(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((open) => !open);
        return;
      }
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (e.key === '/' && !inEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (aboutRef.current && !aboutRef.current.contains(e.target as Node)) {
        setAboutDropdownOpen(false);
      }
    };
    const handleResize = () => {
      if (window.innerWidth >= 1280) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const isLibraryActive = pathname === '/library' || pathname.startsWith('/books');
  const isAboutActive = aboutLinks.some((l) => pathname === l.href);

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border-subtle bg-canvas/90 backdrop-blur-md transition-colors duration-200">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-6 2xl:px-8 h-[74px] flex items-center justify-between gap-3 min-w-0">
          {/* Logo & Brand */}
          <Link href="/" className="flex items-center space-x-2.5 group min-h-[44px] min-w-0">
            <div className="w-10 h-10 rounded-full bg-accent text-on-accent flex items-center justify-center font-extrabold text-[11px] whitespace-nowrap shadow-subtle group-hover:scale-105 transition-transform duration-200 flex-shrink-0">
              GURU
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-extrabold text-lg sm:text-xl leading-tight tracking-tight text-textPrimary group-hover:text-accent transition-colors truncate">
                Gurukulam
              </span>
              <span className={`hidden sm:block xl:hidden 2xl:block text-xs text-textMuted font-medium line-clamp-1 ${fontClass}`}>
                {t('nav.tagline')}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden xl:flex items-center space-x-1 2xl:space-x-1.5 min-w-0" aria-label="Desktop navigation">
            <Link
              href="/"
              className={`px-2.5 py-2 2xl:px-3.5 2xl:py-2 rounded-full text-sm 2xl:text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 ${fontClass} ${
                pathname === '/'
                  ? 'bg-accent-soft text-accent font-bold'
                  : 'text-textSecondary hover:text-textPrimary hover:bg-subtle'
              }`}
            >
              {t('nav.home')}
            </Link>

            {/* Direct Library Link */}
            <Link
              href="/library"
              className={`px-3 py-2 2xl:px-4 2xl:py-2 rounded-full text-sm 2xl:text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 ${fontClass} ${
                isLibraryActive
                  ? 'bg-accent-soft text-accent font-bold'
                  : 'text-textSecondary hover:text-textPrimary hover:bg-subtle'
              }`}
            >
              {t('nav.library')}
            </Link>

            {/* Direct Links */}
            {directNavLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`px-3 py-2 2xl:px-4 2xl:py-2 rounded-full text-sm 2xl:text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 ${fontClass} ${
                    isActive
                      ? 'bg-accent-soft text-accent font-bold'
                      : 'text-textSecondary hover:text-textPrimary hover:bg-subtle'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}

            {/* About Dropdown */}
            <div
              ref={aboutRef}
              className="relative"
              onMouseEnter={() => setAboutDropdownOpen(true)}
              onMouseLeave={() => setAboutDropdownOpen(false)}
              onFocus={() => setAboutDropdownOpen(true)}
              onBlur={(e) => {
                if (!aboutRef.current?.contains(e.relatedTarget as Node | null)) {
                  setAboutDropdownOpen(false);
                }
              }}
            >
              <Link
                href="/about"
                onClick={() => setAboutDropdownOpen(false)}
                className={`px-2.5 py-2 2xl:px-3.5 2xl:py-2 rounded-full text-sm 2xl:text-[15px] font-semibold whitespace-nowrap flex items-center space-x-1 transition-colors duration-150 ${fontClass} ${
                  isAboutActive
                    ? 'bg-accent-soft text-accent font-bold'
                    : 'text-textSecondary hover:text-textPrimary hover:bg-subtle'
                }`}
                aria-expanded={aboutDropdownOpen}
                aria-haspopup="true"
              >
                <span>{t('nav.about')}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-150 ${
                    aboutDropdownOpen ? 'rotate-180 text-accent' : ''
                  }`}
                />
              </Link>

              {aboutDropdownOpen && (
                <div className="absolute right-0 mt-1 w-64 rounded-2xl bg-surface border border-border-subtle shadow-elevated p-2 space-y-1 animate-fadeIn z-50">
                  {aboutLinks.map((subLink) => {
                    const isSubActive = pathname === subLink.href;
                    return (
                      <Link
                        key={subLink.href}
                        href={subLink.href}
                        className={`block px-3 py-2 rounded-xl text-left transition-colors ${
                          isSubActive
                            ? 'bg-accent-soft text-accent'
                            : 'hover:bg-subtle text-textPrimary'
                        }`}
                      >
                        <div className={`text-sm font-medium ${fontClass}`}>{subLink.label}</div>
                        <div className={`text-[11px] text-textMuted leading-tight mt-0.5 ${fontClass}`}>
                          {subLink.desc}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right actions: Search, Mode, Font Size (sm+), Script/Lang Switcher, Theme Toggle, Mobile Menu */}
          <div className="flex items-center space-x-1 sm:space-x-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search shlokas (Ctrl+K)"
              title="Search shlokas (Ctrl+K or /)"
              className="p-2 rounded-xl text-textSecondary hover:text-textPrimary hover:bg-subtle transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={toggleMode}
              title="Switch Student / Researcher mode"
              className="hidden md:inline-flex items-center rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5 text-xs sm:text-[13px] font-semibold text-textSecondary hover:text-textPrimary hover:border-accent transition-colors whitespace-nowrap min-h-[40px]"
            >
              {mode === 'student' ? 'Student' : 'Researcher'}
            </button>
            {/* Global Font Size Scaler: sm+ only (inside drawer on mobile) */}
            <div className="hidden sm:flex items-center">
              <FontSizeControl />
            </div>

            {/* Script & UI Language Switcher */}
            <ScriptSwitcher />

            {/* Theme Switcher */}
            <ThemeToggle />

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="xl:hidden p-1.5 rounded-xl text-textSecondary hover:text-textPrimary hover:bg-subtle focus:outline-none min-h-[38px] min-w-[38px] flex items-center justify-center"
              aria-label="Toggle mobile menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Slide-Over Drawer
          Properly sized (w-72 sm:w-80), controls placed UP, zero clipping */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 xl:hidden">
          {/* Backdrop Overlay */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-200"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Slide-over Right Panel */}
          <div className="fixed inset-y-0 right-0 z-50 w-72 sm:w-80 max-w-[88vw] h-full bg-surface border-l border-border-strong shadow-elevated p-4 flex flex-col justify-between overflow-y-auto animate-slideInRight">
            <div className="space-y-4">
              {/* Drawer Top Header with Logo & Close Button */}
              <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
                <div className="flex items-center space-x-2 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-accent text-on-accent flex items-center justify-center font-bold text-[9px] whitespace-nowrap shadow-subtle flex-shrink-0">
                    GURU
                  </div>
                  <div className="flex flex-col truncate">
                    <span className="font-bold text-sm text-textPrimary truncate">Gurukulam</span>
                    <span className={`text-[9px] text-textMuted truncate ${fontClass}`}>
                      {t('nav.tagline')}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-xl text-textMuted hover:text-textPrimary hover:bg-subtle transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center flex-shrink-0"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Upper Quick Settings & Tools Section (Language, Font, Theme) */}
              <div className="p-3 rounded-2xl bg-subtle/60 border border-border-subtle space-y-3">
                {/* 1. Language & Script Selector */}
                <div className="space-y-1">
                  <span className={`text-[10px] font-bold uppercase tracking-wider text-textMuted ${fontClass}`}>
                    {t('nav.languageAndScript')}
                  </span>
                  <ScriptSwitcher fullWidth />
                </div>

                {/* 2. Font Size Inline Stepper & Presets */}
                <div className="space-y-1">
                  <span className={`text-[10px] font-bold uppercase tracking-wider text-textMuted ${fontClass}`}>
                    {script === 'english' ? 'Font Size (फ़ॉन्ट आकार)' : transliterate('फ़ॉन्ट आकार', script)}
                  </span>
                  <InlineFontSizeControl />
                </div>

                {/* 3. Theme 4-Way Segmented Control */}
                <div className="space-y-1">
                  <span className={`text-[10px] font-bold uppercase tracking-wider text-textMuted ${fontClass}`}>
                    {script === 'english' ? 'Theme Mode (थीम)' : transliterate('थीम / रूप', script)}
                  </span>
                  <SegmentedThemeToggle />
                </div>
              </div>

              {/* Navigation Links */}
              <div className="space-y-1 pt-1">
                <div className={`px-2 text-[10px] font-bold uppercase tracking-wider text-textMuted ${fontClass}`}>
                  {script === 'english' ? 'Navigation' : transliterate('नेविगेशन / मेनू', script)}
                </div>

                <nav className="space-y-0.5" aria-label="Mobile navigation">
                  <Link
                    href="/"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`block px-3.5 py-2.5 rounded-xl text-[15px] font-semibold transition-colors truncate ${fontClass} ${
                      pathname === '/' ? 'bg-accent-soft text-accent font-bold' : 'text-textPrimary hover:bg-subtle'
                    }`}
                  >
                    {t('nav.home')}
                  </Link>

                  <Link
                    href="/library"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`block px-3.5 py-2.5 rounded-xl text-[15px] font-semibold transition-colors truncate ${fontClass} ${
                      isLibraryActive
                        ? 'bg-accent-soft text-accent font-bold'
                        : 'text-textPrimary hover:bg-subtle'
                    }`}
                  >
                    {t('nav.library')}
                  </Link>

                  {directNavLinks.map((link) => {
                    const isActive = pathname === link.href;
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`block px-3.5 py-2.5 rounded-xl text-[15px] font-semibold transition-colors truncate ${fontClass} ${
                          isActive
                            ? 'bg-accent-soft text-accent font-bold'
                            : 'text-textPrimary hover:bg-subtle'
                        }`}
                      >
                        {link.label}
                      </Link>
                    );
                  })}

                  {/* Mobile About Accordion */}
                  <div className="border-t border-border-subtle pt-1 mt-1">
                    <button
                      type="button"
                      onClick={() => setMobileAboutOpen(!mobileAboutOpen)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-textPrimary hover:bg-subtle ${fontClass}`}
                    >
                      <span>{t('nav.about')}</span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-150 ${
                          mobileAboutOpen ? 'rotate-180 text-accent' : ''
                        }`}
                      />
                    </button>
                    {mobileAboutOpen && (
                      <div className="pl-2 space-y-0.5 mt-0.5 border-l-2 border-accent-soft ml-2">
                        {aboutLinks.map((subLink) => {
                          const isSubActive = pathname === subLink.href;
                          return (
                            <Link
                              key={subLink.href}
                              href={subLink.href}
                              onClick={() => setMobileMenuOpen(false)}
                              className={`block px-3 py-1.5 rounded-lg text-xs font-medium transition-colors truncate ${fontClass} ${
                                isSubActive
                                  ? 'bg-accent-soft text-accent font-semibold'
                                  : 'text-textSecondary hover:text-textPrimary hover:bg-subtle'
                              }`}
                            >
                              {subLink.label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </nav>
              </div>
            </div>

            {/* Bottom Drawer Footer: Motto */}
            <div className="pt-4 mt-4 border-t border-border-subtle text-center">
              <p className={`text-[10px] text-textMuted leading-tight font-serif ${fontClass}`}>
                सत्यमेव जयते नानृतम् • धर्मो रक्षति रक्षितः
              </p>
            </div>
          </div>
        </div>
      )}
      <FastSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
