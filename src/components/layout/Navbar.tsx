'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '../theme/ThemeToggle';
import { FontSizeControl } from '../theme/FontSizeControl';
import { ScriptSwitcher } from '../theme/ScriptSwitcher';
import { Menu, X, ChevronDown } from 'lucide-react';
import { useTranslation } from '@/context/ScriptContext';
import { getScriptFontClass, transliterate } from '@/lib/transliterate';

export function Navbar() {
  const pathname = usePathname();
  const { t, script } = useTranslation();
  const fontClass = getScriptFontClass(script);

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [mobileAboutOpen, setMobileAboutOpen] = React.useState(false);
  const [aboutDropdownOpen, setAboutDropdownOpen] = React.useState(false);

  const aboutRef = React.useRef<HTMLDivElement>(null);

  const aboutLinks = React.useMemo(
    () => [
      { href: '/about', label: t('nav.aboutGurukulam'), desc: t('nav.aboutDesc') },
      { href: '/vision-mission', label: t('nav.visionMission'), desc: t('nav.visionMissionDesc') },
      { href: '/sanatan-dharma', label: t('nav.sanatanDharma'), desc: t('nav.sanatanDharmaDesc') },
      { href: '/team', label: t('nav.faculty'), desc: t('nav.facultyDesc') },
    ],
    [t]
  );

  const directNavLinks = React.useMemo(
    () => [
      { href: '/programs', label: t('nav.programs') },
      { href: '/campus', label: t('nav.campus') },
      { href: '/gallery', label: t('nav.gallery') },
      { href: '/keyboard', label: t('nav.keyboard') },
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
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (aboutRef.current && !aboutRef.current.contains(e.target as Node)) {
        setAboutDropdownOpen(false);
      }
    };
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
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
      <header className="sticky top-0 z-40 w-full border-b border-border-subtle bg-canvas/85 backdrop-blur-md transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          {/* Logo & Brand */}
          <Link href="/" className="flex items-center space-x-2 sm:space-x-2.5 group min-h-[44px] flex-shrink-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-accent text-on-accent flex items-center justify-center font-bold text-[10px] whitespace-nowrap shadow-subtle group-hover:scale-105 transition-transform duration-200">
              GURU
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-base sm:text-lg leading-tight tracking-tight text-textPrimary group-hover:text-accent transition-colors">
                Gurukulam
              </span>
              <span className={`hidden sm:block text-[10px] text-textMuted tracking-wider font-medium line-clamp-1 ${fontClass}`}>
                {t('nav.tagline')}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden xl:flex items-center space-x-0.5 2xl:space-x-1" aria-label="Desktop navigation">
            <Link
              href="/"
              className={`px-2 py-1 2xl:px-3 2xl:py-1.5 rounded-full text-xs 2xl:text-sm font-medium transition-all duration-150 ${fontClass} ${
                pathname === '/'
                  ? 'bg-accent-soft text-accent font-semibold'
                  : 'text-textSecondary hover:text-textPrimary hover:bg-subtle'
              }`}
            >
              {t('nav.home')}
            </Link>

            {/* Direct Library Link */}
            <Link
              href="/library"
              className={`px-2 py-1 2xl:px-3 2xl:py-1.5 rounded-full text-xs 2xl:text-sm font-medium transition-all duration-150 ${fontClass} ${
                isLibraryActive
                  ? 'bg-accent-soft text-accent font-semibold'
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
                  className={`px-2 py-1 2xl:px-3 2xl:py-1.5 rounded-full text-xs 2xl:text-sm font-medium transition-all duration-150 ${fontClass} ${
                    isActive
                      ? 'bg-accent-soft text-accent font-semibold'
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
            >
              <Link
                href="/about"
                onClick={() => setAboutDropdownOpen(false)}
                className={`px-2 py-1 2xl:px-3 2xl:py-1.5 rounded-full text-xs 2xl:text-sm font-medium flex items-center space-x-1 transition-all duration-150 ${fontClass} ${
                  isAboutActive
                    ? 'bg-accent-soft text-accent font-semibold'
                    : 'text-textSecondary hover:text-textPrimary hover:bg-subtle'
                }`}
                aria-expanded={aboutDropdownOpen}
                aria-haspopup="true"
              >
                <span>{t('nav.about')}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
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

          {/* Right actions: Font Size (sm+), Script/Lang Switcher, Theme Toggle, Mobile Menu */}
          <div className="flex items-center space-x-1 sm:space-x-1.5 flex-shrink-0">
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

      {/* Right-Side Slide-Over Drawer (<50% width on all screens, max-w-[240px])
          Rendered outside <header> so backdrop-blur-md does NOT clip its position:fixed height! */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 xl:hidden">
          {/* Backdrop Overlay */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-200"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Slide-over Right Panel (strictly <= 46% of viewport width, full height) */}
          <div className="fixed inset-y-0 right-0 z-50 w-[46vw] sm:w-[36vw] md:w-[28vw] max-w-[240px] h-full bg-surface border-l border-border-subtle shadow-elevated p-3 flex flex-col justify-between overflow-y-auto animate-slideInRight">
            <div className="space-y-3">
              {/* Drawer Top Header with Logo & Close Button */}
              <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
                <div className="flex items-center space-x-1.5 min-w-0">
                  <div className="w-6 h-6 rounded-full bg-accent text-on-accent flex items-center justify-center font-bold text-[8px] whitespace-nowrap shadow-subtle flex-shrink-0">
                    GURU
                  </div>
                  <span className="font-bold text-xs sm:text-sm text-textPrimary truncate">Gurukulam</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 rounded-xl text-textMuted hover:text-textPrimary hover:bg-subtle transition-colors min-h-[28px] min-w-[28px] flex items-center justify-center flex-shrink-0"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Navigation Links */}
              <nav className="space-y-0.5" aria-label="Mobile navigation">
                <Link
                  href="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-2 py-1.5 rounded-lg text-xs font-medium transition-colors truncate ${fontClass} ${
                    pathname === '/' ? 'bg-accent-soft text-accent font-semibold' : 'text-textPrimary hover:bg-subtle'
                  }`}
                >
                  {t('nav.home')}
                </Link>

                <Link
                  href="/library"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-2 py-1.5 rounded-lg text-xs font-medium transition-colors truncate ${fontClass} ${
                    isLibraryActive
                      ? 'bg-accent-soft text-accent font-semibold'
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
                      className={`block px-2 py-1.5 rounded-lg text-xs font-medium transition-colors truncate ${fontClass} ${
                        isActive
                          ? 'bg-accent-soft text-accent font-semibold'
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
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs font-medium text-textPrimary hover:bg-subtle ${fontClass}`}
                  >
                    <span>{t('nav.about')}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        mobileAboutOpen ? 'rotate-180 text-accent' : ''
                      }`}
                    />
                  </button>
                  {mobileAboutOpen && (
                    <div className="pl-1.5 space-y-0.5 mt-0.5">
                      {aboutLinks.map((subLink) => {
                        const isSubActive = pathname === subLink.href;
                        return (
                          <Link
                            key={subLink.href}
                            href={subLink.href}
                            onClick={() => setMobileMenuOpen(false)}
                            className={`block px-2 py-1 rounded-md text-[10px] font-medium transition-colors truncate ${fontClass} ${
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

            {/* Bottom Drawer Bar: Language, Font Scale, Theme */}
            <div className="pt-2 mt-2 border-t border-border-subtle space-y-2">
              <div className="flex flex-col gap-1">
                <span className={`text-[10px] text-textMuted font-medium ${fontClass}`}>
                  {t('nav.languageAndScript')}:
                </span>
                <ScriptSwitcher />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className={`text-[10px] text-textMuted font-medium ${fontClass}`}>
                  {script === 'english' ? 'Font & Theme:' : transliterate('फ़ॉन्ट / रूप:', script)}
                </span>
                <div className="flex items-center space-x-1">
                  <FontSizeControl />
                  <ThemeToggle />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
