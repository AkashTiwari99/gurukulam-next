'use client';

import * as React from 'react';
import { Minimize2 } from 'lucide-react';

export interface FocusModeShellProps {
  isOpen: boolean;
  onClose: () => void;
  badgeLabel?: string;
  title: string;
  subtitle?: string;
  controls?: React.ReactNode;
  exitLabel: string;
  fontClass?: string;
  bottomPaddingClass?: string;
  footerExtra?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Shared accessible fullscreen Zen/Focus reading overlay with live scroll progress,
 * responsive header wrapping, body scroll-lock, and Escape-key support.
 */
export function FocusModeShell({
  isOpen,
  onClose,
  badgeLabel,
  title,
  subtitle,
  controls,
  exitLabel,
  fontClass = '',
  bottomPaddingClass = 'pb-24',
  footerExtra,
  children,
}: FocusModeShellProps) {
  const [scrollProgress, setScrollProgress] = React.useState(0);
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const exitBtnRef = React.useRef<HTMLButtonElement>(null);
  const prevFocusRef = React.useRef<HTMLElement | null>(null);

  const computeProgress = React.useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const totalHeight = el.scrollHeight - el.clientHeight;
    if (totalHeight <= 2) {
      setScrollProgress(100);
      return;
    }
    if (totalHeight - el.scrollTop <= 2) {
      setScrollProgress(100);
      return;
    }
    const pct = Math.min(100, Math.max(0, Math.round((el.scrollTop / totalHeight) * 100)));
    setScrollProgress(pct);
  }, []);

  // Lock body scroll and manage focus when Focus Mode opens/closes
  React.useEffect(() => {
    if (!isOpen) return;
    prevFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const frame = requestAnimationFrame(() => {
      computeProgress();
      exitBtnRef.current?.focus({ preventScroll: true });
    });

    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = originalOverflow;
      prevFocusRef.current?.focus({ preventScroll: true });
    };
  }, [isOpen, computeProgress]);

  // Recompute progress on resize or content size changes
  React.useEffect(() => {
    if (!isOpen) return;
    const el = scrollContainerRef.current;
    window.addEventListener('resize', computeProgress);
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(computeProgress);
      ro.observe(el);
    }
    return () => {
      window.removeEventListener('resize', computeProgress);
      ro?.disconnect();
    };
  }, [isOpen, computeProgress]);

  // Exit Focus Mode on Escape (unless a child popup handled Escape first)
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={scrollContainerRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onScroll={computeProgress}
      className="!mt-0 fixed inset-0 z-50 bg-canvas overflow-y-auto overscroll-contain"
    >
      {/* Top Zen Navigation Bar */}
      <header className="sticky top-0 z-50 w-full bg-canvas/95 backdrop-blur-md border-b border-border-subtle py-2.5 px-3 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          {/* Title */}
          <div className="min-w-0 flex items-center space-x-2 max-w-full sm:max-w-[36%]">
            {badgeLabel && (
              <>
                <span className={`text-[11px] font-bold text-accent whitespace-nowrap ${fontClass}`}>
                  {badgeLabel}
                </span>
                <span className="text-border-strong" aria-hidden="true">
                  •
                </span>
              </>
            )}
            <span className={`text-xs sm:text-sm font-semibold text-textPrimary truncate ${fontClass}`}>
              {title}
            </span>
          </div>

          {/* Reading Progress Indicator */}
          <div className="hidden md:flex items-center space-x-2.5 text-xs text-textMuted font-mono tabular-nums">
            <div className="w-28 lg:w-36 h-1.5 bg-subtle rounded-full overflow-hidden border border-border-subtle">
              <div
                className="h-full bg-accent transition-[width] duration-150"
                style={{ width: `${scrollProgress}%` }}
              />
            </div>
            <span className="w-9 text-right">{scrollProgress}%</span>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {controls}

            <button
              ref={exitBtnRef}
              type="button"
              onClick={onClose}
              className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-on-accent text-xs font-semibold transition-colors shadow-subtle min-h-[36px]"
              title={`${exitLabel} (Esc)`}
            >
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              <span className={fontClass}>{exitLabel} (Esc)</span>
            </button>
          </div>
        </div>
      </header>

      {/* Reading Canvas */}
      <main className={`max-w-3xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 space-y-8 ${bottomPaddingClass}`}>
        <div className="text-center space-y-2 pb-6 border-b border-border-subtle">
          {badgeLabel && (
            <span className={`text-xs font-semibold text-accent uppercase tracking-widest block ${fontClass}`}>
              {badgeLabel}
            </span>
          )}
          <h2 className={`${fontClass} text-2xl sm:text-3xl font-bold text-textPrimary`}>
            {title}
          </h2>
          {subtitle && (
            <p className={`text-xs sm:text-sm text-textMuted ${fontClass}`}>
              {subtitle}
            </p>
          )}
        </div>

        <div className="space-y-6 sm:space-y-8">{children}</div>

        {/* Zen Footer */}
        <div className="pt-8 text-center space-y-4">
          {footerExtra}
          <button
            type="button"
            onClick={onClose}
            className={`px-6 py-2.5 rounded-full border border-border-strong bg-surface hover:bg-subtle text-xs font-semibold text-textSecondary hover:text-textPrimary transition-colors shadow-subtle min-h-[40px] ${fontClass}`}
          >
            ← {exitLabel} (Esc)
          </button>
        </div>
      </main>
    </div>
  );
}
