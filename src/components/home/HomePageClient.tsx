'use client';

import * as React from 'react';
import Link from 'next/link';
import { Sparkles, ArrowRight, Quote } from 'lucide-react';
import { DailySubhashitaWidget } from '@/components/home/DailySubhashitaWidget';
import { InteractiveDinacharya } from '@/components/home/InteractiveDinacharya';
import { InteractivePillars } from '@/components/home/InteractivePillars';
import { InteractiveFAQ } from '@/components/home/InteractiveFAQ';
import { HomeInteractiveSections } from '@/components/home/HomeInteractiveSections';
import { useTranslation } from '@/context/ScriptContext';
import { getScriptFontClass, transliterate } from '@/lib/transliterate';
import { getAssetPath } from '@/lib/assets';

export function HomePageClient() {
  const { script, t } = useTranslation();
  const fontClass = getScriptFontClass(script);

  return (
    <div className="min-h-screen bg-canvas space-y-24 pb-24">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden pt-20 pb-16 sm:pt-28 sm:pb-20 px-4 sm:px-6 lg:px-8 text-center">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-accent-soft text-accent text-xs font-semibold border border-accent/20 animate-fadeIn">
            <Sparkles className="w-3.5 h-3.5" />
            <span className={fontClass}>{t('home.heroBadge')}</span>
          </div>

          <h1 className={`${fontClass} text-4xl sm:text-5xl md:text-6xl font-extrabold text-textPrimary tracking-tight leading-tight`}>
            {t('home.heroTitle')}
          </h1>

          <p className={`${fontClass} text-base sm:text-lg text-textSecondary max-w-2xl mx-auto leading-relaxed`}>
            {t('home.heroSubtitle')}
          </p>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/tools"
              className="px-7 py-3 rounded-full bg-accent hover:bg-accent-hover text-on-accent text-sm font-semibold transition-colors shadow-subtle flex items-center space-x-2 min-h-[44px]"
            >
              <span className={fontClass}>
                {script === 'english' ? 'Explore Pāṇini Grammar' : transliterate('पाणिनि व्याकरण सीखें', script)}
              </span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/library/#vyakarana-library"
              className={`px-6 py-3 rounded-full border border-border-subtle bg-surface hover:bg-subtle text-textPrimary text-sm font-semibold transition-colors shadow-subtle min-h-[44px] flex items-center ${fontClass}`}
            >
              {script === 'english' ? 'Aṣṭādhyāyī Book & Library' : transliterate('अष्टाध्यायी व ग्रन्थालय', script)}
            </Link>
            <Link
              href="/about"
              className={`px-6 py-3 rounded-full border border-border-subtle bg-surface hover:bg-subtle text-textSecondary hover:text-textPrimary text-sm font-medium transition-colors min-h-[44px] flex items-center ${fontClass}`}
            >
              {t('home.btnAbout')}
            </Link>
            <Link
              href="/campus"
              className={`px-6 py-3 rounded-full border border-border-subtle bg-surface hover:bg-subtle text-textSecondary hover:text-textPrimary text-sm font-medium transition-colors min-h-[44px] flex items-center ${fontClass}`}
            >
              {t('home.btnCampus')}
            </Link>
          </div>

          {/* Heritage Metrics Strip */}
          <div className="pt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto border-t border-border-subtle/80">
            <div className="p-3 text-center">
              <span className={`${fontClass} text-xl sm:text-2xl font-bold text-accent block`}>
                {script === 'english' ? '23,358+' : transliterate('२३,३५८+', script)}
              </span>
              <span className={`text-[11px] text-textMuted font-medium uppercase tracking-wider ${fontClass}`}>
                {t('home.metricShlokas')}
              </span>
            </div>
            <div className="p-3 text-center">
              <span className={`${fontClass} text-xl sm:text-2xl font-bold text-accent block`}>
                {script === 'english' ? '645' : transliterate('६४५', script)}
              </span>
              <span className={`text-[11px] text-textMuted font-medium uppercase tracking-wider ${fontClass}`}>
                {t('home.metricSargas')}
              </span>
            </div>
            <div className="p-3 text-center">
              <span className={`${fontClass} text-xl sm:text-2xl font-bold text-accent block`}>
                {script === 'english' ? '10+' : transliterate('१०+', script)}
              </span>
              <span className={`text-[11px] text-textMuted font-medium uppercase tracking-wider ${fontClass}`}>
                {t('home.metricGranthas')}
              </span>
            </div>
            <div className="p-3 text-center">
              <span className={`${fontClass} text-xl sm:text-2xl font-bold text-accent block`}>
                {script === 'english' ? '100%' : transliterate('१००%', script)}
              </span>
              <span className={`text-[11px] text-textMuted font-medium uppercase tracking-wider ${fontClass}`}>
                {t('home.metricTradition')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Daily Subhashita / Wisdom Section */}
      <DailySubhashitaWidget />

      {/* 3. Our Core Teachings */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center space-y-2 mb-12">
          <span className={`px-3 py-1 rounded-full text-xs font-semibold bg-accent-soft text-accent ${fontClass}`}>
            {t('home.coreTeachingsBadge')}
          </span>
          <h2 className={`${fontClass} text-3xl font-bold text-textPrimary`}>
            {t('home.coreTeachingsTitle')}
          </h2>
          <p className={`${fontClass} text-sm text-textMuted max-w-lg mx-auto`}>
            {t('home.coreTeachingsDesc')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Card 1: Vedic Wisdom */}
          <div className="rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle hover:shadow-elevated transition-all overflow-hidden flex flex-col group">
            <div className="relative aspect-[16/10] overflow-hidden bg-subtle">
              <img
                src={getAssetPath('/images/card4.jpg')}
                alt="Vedic Wisdom Manuscripts"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-accent text-on-accent uppercase tracking-wider shadow-subtle">
                Featured
              </span>
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <h3 className={`${fontClass} text-xl font-bold text-textPrimary group-hover:text-accent transition-colors`}>
                  {t('home.vedicWisdom')}
                </h3>
                <p className={`${fontClass} text-xs sm:text-sm text-textSecondary leading-relaxed`}>
                  {t('home.vedicWisdomDesc')}
                </p>
              </div>
              <div className="pt-3 border-t border-border-subtle">
                <Link
                  href="/about"
                  className={`text-xs font-semibold text-accent flex items-center space-x-1 group-hover:translate-x-0.5 transition-transform ${fontClass}`}
                >
                  <span>{t('home.learnPhilosophy')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Card 2: Gurukul System */}
          <div className="rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle hover:shadow-elevated transition-all overflow-hidden flex flex-col group">
            <div className="relative aspect-[16/10] overflow-hidden bg-subtle">
              <img
                src={getAssetPath('/images/card3.jpg')}
                alt="Traditional Gurukul Education System"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <h3 className={`${fontClass} text-xl font-bold text-textPrimary group-hover:text-accent transition-colors`}>
                  {t('home.gurukulSystem')}
                </h3>
                <p className={`${fontClass} text-xs sm:text-sm text-textSecondary leading-relaxed`}>
                  {t('home.gurukulSystemDesc')}
                </p>
              </div>
              <div className="pt-3 border-t border-border-subtle">
                <Link
                  href="/campus"
                  className={`text-xs font-semibold text-accent flex items-center space-x-1 group-hover:translate-x-0.5 transition-transform ${fontClass}`}
                >
                  <span>{t('home.discoverCampus')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Card 3: Ramayana Studies */}
          <div className="rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle hover:shadow-elevated transition-all overflow-hidden flex flex-col group">
            <div className="relative aspect-[16/10] overflow-hidden bg-subtle">
              <img
                src={getAssetPath('/images/card2.jpg')}
                alt="Valmiki Ramayana Scripture Study"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <h3 className={`${fontClass} text-xl font-bold text-textPrimary group-hover:text-accent transition-colors`}>
                  {t('home.ramayanaStudies')}
                </h3>
                <p className={`${fontClass} text-xs sm:text-sm text-textSecondary leading-relaxed`}>
                  {t('home.ramayanaStudiesDesc')}
                </p>
              </div>
              <div className="pt-3 border-t border-border-subtle">
                <Link
                  href="/library"
                  className={`text-xs font-semibold text-accent flex items-center space-x-1 group-hover:translate-x-0.5 transition-transform ${fontClass}`}
                >
                  <span>{t('home.exploreLibrary')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Interactive Gurukul Daily Schedule (दिनचर्या) */}
      <InteractiveDinacharya />

      {/* 5. Interactive 4 Pillars of Learning (शिक्षा के चार स्तम्भ) */}
      <InteractivePillars />

      {/* 6. Shastric Quote Section */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="p-8 sm:p-14 rounded-3xl bg-surface border border-border-strong text-center space-y-4 shadow-subtle relative overflow-hidden">
          <div className="w-12 h-12 rounded-full bg-accent-soft text-accent mx-auto flex items-center justify-center mb-2 shadow-subtle">
            <Quote className="w-6 h-6" />
          </div>

          <blockquote className={`${fontClass} text-xl sm:text-2xl md:text-3xl font-semibold text-textPrimary leading-relaxed max-w-3xl mx-auto`}>
            {t('home.quote')}
          </blockquote>

          <cite className={`block text-xs sm:text-sm font-medium text-accent uppercase tracking-wider not-italic ${fontClass}`}>
            {t('home.quoteCite')}
          </cite>
        </div>
      </section>

      {/* 7. Featured Programs Preview Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center space-y-2 mb-12">
          <span className={`px-3 py-1 rounded-full text-xs font-semibold bg-accent-soft text-accent ${fontClass}`}>
            {t('home.featuredProgramsBadge')}
          </span>
          <h2 className={`${fontClass} text-3xl font-bold text-textPrimary`}>
            {t('home.featuredProgramsTitle')}
          </h2>
          <p className={`${fontClass} text-sm text-textMuted max-w-lg mx-auto`}>
            {t('home.featuredProgramsDesc')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Sanskrit Studies */}
          <div className="p-6 rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle transition-all flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center font-bold">
                {transliterate('सं', script)}
              </div>
              <h4 className={`font-bold text-base text-textPrimary ${fontClass}`}>{t('home.progSanskrit')}</h4>
              <p className={`text-xs text-textSecondary leading-relaxed ${fontClass}`}>
                {t('home.progSanskritDesc')}
              </p>
            </div>
            <div className="mt-6 pt-3 border-t border-border-subtle">
              <Link href="/programs" className={`text-xs font-semibold text-accent hover:text-accent-hover ${fontClass}`}>
                {t('home.exploreCurriculum')}
              </Link>
            </div>
          </div>

          {/* Yoga & Meditation */}
          <div className="p-6 rounded-3xl bg-surface border-2 border-accent/40 shadow-subtle transition-all flex flex-col justify-between relative">
            <span className="absolute -top-3 right-4 px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent text-on-accent uppercase tracking-wider">
              Core
            </span>
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center font-bold">
                {transliterate('यो', script)}
              </div>
              <h4 className={`font-bold text-base text-textPrimary ${fontClass}`}>{t('home.progYoga')}</h4>
              <p className={`text-xs text-textSecondary leading-relaxed ${fontClass}`}>
                {t('home.progYogaDesc')}
              </p>
            </div>
            <div className="mt-6 pt-3 border-t border-border-subtle">
              <Link href="/programs" className={`text-xs font-semibold text-accent hover:text-accent-hover ${fontClass}`}>
                {t('home.exploreCurriculum')}
              </Link>
            </div>
          </div>

          {/* Vedic Philosophy */}
          <div className="p-6 rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle transition-all flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center font-bold">
                {transliterate('वे', script)}
              </div>
              <h4 className={`font-bold text-base text-textPrimary ${fontClass}`}>{t('home.progPhilosophy')}</h4>
              <p className={`text-xs text-textSecondary leading-relaxed ${fontClass}`}>
                {t('home.progPhilosophyDesc')}
              </p>
            </div>
            <div className="mt-6 pt-3 border-t border-border-subtle">
              <Link href="/programs" className={`text-xs font-semibold text-accent hover:text-accent-hover ${fontClass}`}>
                {t('home.exploreCurriculum')}
              </Link>
            </div>
          </div>

          {/* Ayurvedic Living */}
          <div className="p-6 rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle transition-all flex flex-col justify-between">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center font-bold">
                {transliterate('आ', script)}
              </div>
              <h4 className={`font-bold text-base text-textPrimary ${fontClass}`}>{t('home.progAyurveda')}</h4>
              <p className={`text-xs text-textSecondary leading-relaxed ${fontClass}`}>
                {t('home.progAyurvedaDesc')}
              </p>
            </div>
            <div className="mt-6 pt-3 border-t border-border-subtle">
              <Link href="/programs" className={`text-xs font-semibold text-accent hover:text-accent-hover ${fontClass}`}>
                {t('home.exploreCurriculum')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Interactive Frequently Asked Questions (FAQ) */}
      <InteractiveFAQ />

      {/* 9. Interactive Testimonials & Newsletter */}
      <HomeInteractiveSections />
    </div>
  );
}
