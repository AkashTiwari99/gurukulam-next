'use client';

import * as React from 'react';
import { Languages, Check, ChevronDown } from 'lucide-react';
import { useTranslation } from '@/context/ScriptContext';
import { SUPPORTED_SCRIPTS, Script } from '@/lib/transliterate';

export function ScriptSwitcher({
  className = '',
  fullWidth = false,
}: {
  className?: string;
  fullWidth?: boolean;
}) {
  const { script, setScript, t } = useTranslation();
  const [isOpen, setIsOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const activeScript =
    SUPPORTED_SCRIPTS.find((s) => s.id === script) || SUPPORTED_SCRIPTS[0];

  // Close on outside click & Escape
  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside, { passive: true });
      document.addEventListener('keydown', handleKeyDown, true);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen]);

  const handleSelect = (id: Script) => {
    setScript(id);
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? 'w-full block' : 'inline-block text-left'} ${className}`}
    >
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`${
          fullWidth
            ? 'w-full h-10 px-3 justify-between'
            : 'h-9 px-2.5 sm:px-3'
        } rounded-xl border border-border-subtle bg-surface hover:bg-subtle flex items-center space-x-1.5 sm:space-x-2 transition-all duration-150 text-textSecondary hover:text-textPrimary focus:outline-none focus:ring-2 focus:ring-accent shadow-subtle min-h-[36px]`}
        title={`${t('nav.languageAndScript')}: ${activeScript.nativeLabel} (${activeScript.label})`}
        aria-label="Switch reading script & language"
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <div className="flex items-center space-x-1.5 sm:space-x-2 min-w-0 truncate">
          <Languages className="w-3.5 h-3.5 text-accent flex-shrink-0" />
          <span className="text-xs font-semibold text-textPrimary tracking-tight">
            {activeScript.glyph}
          </span>
          <span className={`text-xs text-textSecondary truncate ${fullWidth ? '' : 'hidden sm:inline'}`}>
            {activeScript.nativeLabel}
          </span>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-textMuted transition-transform duration-150 flex-shrink-0 ${
            isOpen ? 'rotate-180 text-accent' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Select reading script & language"
          className={`${
            fullWidth
              ? 'absolute left-0 right-0 mt-1.5 w-full'
              : 'absolute right-0 mt-1.5 w-48 sm:w-52 max-w-[calc(100vw-24px)]'
          } max-h-[60vh] overflow-y-auto rounded-2xl bg-surface border border-border-subtle shadow-elevated p-1.5 space-y-0.5 animate-fadeIn z-50 focus:outline-none`}
        >
          <div className="px-3 py-1.5 border-b border-border-subtle text-[10px] font-semibold text-textMuted uppercase tracking-wider">
            {t('nav.languageAndScript')}
          </div>
          {SUPPORTED_SCRIPTS.map((s) => {
            const isSelected = s.id === script;
            return (
              <button
                key={s.id}
                type="button"
                role="menuitem"
                onClick={() => handleSelect(s.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors text-left ${
                  isSelected
                    ? 'bg-accent-soft text-accent font-semibold'
                    : 'text-textPrimary hover:bg-subtle'
                }`}
              >
                <div className="flex items-center space-x-2.5 min-w-0">
                  <span className="min-w-[28px] h-6 px-1 rounded-md bg-subtle border border-border-subtle flex items-center justify-center text-[10px] font-bold text-textSecondary flex-shrink-0 whitespace-nowrap">
                    {s.glyph}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-medium">{s.nativeLabel}</div>
                    <div className="text-[10px] text-textMuted truncate">{s.label}</div>
                  </div>
                </div>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-accent flex-shrink-0 ml-1.5" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
