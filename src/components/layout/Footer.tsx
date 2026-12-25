'use client';

import * as React from 'react';
import Link from 'next/link';
import { Mail, Phone } from 'lucide-react';
import { useTranslation } from '@/context/ScriptContext';
import { getScriptFontClass } from '@/lib/transliterate';

export function Footer() {
  const { t, script } = useTranslation();
  const fontClass = getScriptFontClass(script);

  return (
    <footer className="mt-auto border-t border-border-subtle bg-surface/50 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Brand Vision */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-full bg-accent text-on-accent flex items-center justify-center font-bold text-[10px] whitespace-nowrap shadow-subtle">
                GURU
              </div>
              <span className="font-bold text-lg text-textPrimary">Gurukulam</span>
            </div>
            <p className={`text-sm text-textSecondary max-w-md leading-relaxed ${fontClass}`}>
              {t('footer.brandDesc')}
            </p>
            <div className="pt-2 flex flex-wrap gap-4 text-xs text-textMuted">
              <a
                href="tel:+919986279053"
                className="inline-flex items-center space-x-1.5 hover:text-accent transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-accent" />
                <span>+91 9986279053</span>
              </a>
              <a
                href="mailto:a7333ji@gmail.com"
                className="inline-flex items-center space-x-1.5 hover:text-accent transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-accent" />
                <span>a7333ji@gmail.com</span>
              </a>
            </div>
          </div>

          {/* Scriptures & Tools */}
          <div className="space-y-3">
            <h4 className={`text-xs font-semibold text-textMuted uppercase tracking-wider ${fontClass}`}>
              {t('footer.scripturesAndTools')}
            </h4>
            <ul className={`space-y-2 text-sm ${fontClass}`}>
              <li>
                <Link href="/books/ramayana" className="text-textSecondary hover:text-accent transition-colors">
                  {t('reader.ramayana')} (24,000)
                </Link>
              </li>
              <li>
                <Link href="/books/shlok-mala/1" className="text-textSecondary hover:text-accent transition-colors">
                  {t('reader.shlokMala')} ({t('reader.audioRecitation')})
                </Link>
              </li>
              <li>
                <Link href="/tools" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.tools')}
                </Link>
              </li>
              <li>
                <Link href="/pad" className="text-textSecondary hover:text-accent transition-colors">
                  Reading pad &amp; rule teacher
                </Link>
              </li>
              <li>
                <Link href="/abhyasa" className="text-textSecondary hover:text-accent transition-colors">
                  Abhyasa SRS &amp; pratyaharas
                </Link>
              </li>
              <li>
                <Link href="/shodhan/" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.shodhan')}
                </Link>
              </li>
              <li>
                <Link href="/keyboard" className="text-textSecondary hover:text-accent transition-colors">
                  {t('footer.virtualKeyboard')}
                </Link>
              </li>
              <li>
                <Link href="/library" className="text-textSecondary hover:text-accent transition-colors">
                  {t('footer.digitalLibrary')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Gurukul & Philosophy */}
          <div className="space-y-3">
            <h4 className={`text-xs font-semibold text-textMuted uppercase tracking-wider ${fontClass}`}>
              {t('footer.aboutAndCampus')}
            </h4>
            <ul className={`space-y-2 text-sm ${fontClass}`}>
              <li>
                <Link href="/about" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.aboutGurukulam')}
                </Link>
              </li>
              <li>
                <Link href="/vision-mission" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.visionMission')}
                </Link>
              </li>
              <li>
                <Link href="/sanatan-dharma" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.sanatanDharma')}
                </Link>
              </li>
              <li>
                <Link href="/team" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.faculty')}
                </Link>
              </li>
              <li>
                <Link href="/programs" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.programs')}
                </Link>
              </li>
              <li>
                <Link href="/campus" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.campus')}
                </Link>
              </li>
              <li>
                <Link href="/gallery" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.gallery')}
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-textSecondary hover:text-accent transition-colors">
                  {t('nav.contact')}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-8 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between text-xs text-textMuted gap-4">
          <p className={fontClass}>
            © {new Date().getFullYear()} Gurukulam. {t('footer.allRightsReserved')}
          </p>
          <p className="text-center sm:text-right font-devanagari">
            सत्यमेव जयते नानृतम् • धर्मो रक्षति रक्षितः
          </p>
        </div>
      </div>
    </footer>
  );
}
