'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowUpRight, BookMarked, BookOpen, GraduationCap, Library } from 'lucide-react';
import { AshtadhyayiTreeExplorer } from '@/components/tools/AshtadhyayiTreeExplorer';
import { LiveSutraInspector } from '@/components/tools/LiveSutraInspector';
import { ShastraDarshanaTab } from '@/components/tools/ShastraDarshanaTab';
import { SkCourseTab } from '@/components/tools/SkCourseTab';
import { useTranslation } from '@/context/ScriptContext';
import { SUPPORTED_SCRIPTS, transliterate, type Script } from '@/lib/transliterate';

type ReaderView = 'shastra' | 'ashtadhyayi' | 'course';

export function VyakaranaGranthagaraSection(): React.ReactElement {
  const { script } = useTranslation();
  const [readerView, setReaderView] = React.useState<ReaderView>('shastra');
  const [outputScript, setOutputScript] = React.useState<Script>(() =>
    script && script !== 'english' ? script : 'devanagari',
  );
  const [inspectedSutraId, setInspectedSutraId] = React.useState<string | null>(null);
  const [selectedTreeSutraId, setSelectedTreeSutraId] = React.useState<string>('1.1.1');
  const prevGlobalScriptRef = React.useRef(script);

  React.useEffect(() => {
    if (script !== prevGlobalScriptRef.current) {
      prevGlobalScriptRef.current = script;
      if (script && script !== 'english') {
        setOutputScript(script);
      }
    }
  }, [script]);

  const formatOut = React.useCallback(
    (text: string): string =>
      outputScript === 'devanagari' || outputScript === 'english'
        ? text
        : transliterate(text, outputScript),
    [outputScript],
  );

  return (
    <section
      id="vyakarana-library"
      aria-label="Vyākaraṇa and Śāstra Granthāgāra Readers"
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-border-subtle">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-accent">
            <BookMarked className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
            <span>Vyākaraṇa &amp; Śāstra Readers</span>
          </div>
          <h2 className="text-2xl font-bold text-textPrimary">
            Śāstra Granthas &amp; Siddhānta Kaumudī (शास्त्र-ग्रन्थागारः)
          </h2>
          <p className="text-xs sm:text-sm text-textSecondary">
            Read the complete Pāṇini Aṣṭādhyāyī (3,983 sūtras) like a book, Patañjali Mahābhāṣya, Bhartṛhari Vākyapadīyam, Vaiyākaraṇa-Bhūṣaṇasāra, Liṅgānuśāsanam, and Siddhānta Kaumudī 91 Prakaraṇas.
          </p>
          <p className="text-xs text-textMuted font-devanagari">
            पाणिनीय अष्टाध्यायी (अध्याय १–८), सिद्धान्तकौमुदी (९१ प्रकरण) और महाभाष्य — सीधे इसी पृष्ठ पर पुस्तक की तरह अध्यायवार पढ़ें।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="library-reader-script" className="text-xs text-textMuted">
            Script
          </label>
          <select
            id="library-reader-script"
            name="library-reader-script"
            value={outputScript}
            onChange={(e) => setOutputScript(e.target.value as Script)}
            className="h-9 rounded-lg border border-border-subtle bg-surface px-3 text-xs text-textPrimary focus:border-accent focus:outline-none"
          >
            {SUPPORTED_SCRIPTS.filter((s) => s.id !== 'english').map((s) => (
              <option key={s.id} value={s.id}>
                {s.nativeLabel && s.nativeLabel !== s.label && !s.label.includes(s.nativeLabel)
                  ? `${s.label} (${s.nativeLabel})`
                  : s.label}
              </option>
            ))}
          </select>

          <Link
            href="/tools/?tab=studio&mode=sutra"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 text-xs font-medium text-accent hover:border-accent transition-colors"
          >
            <span>Open Pāṇini Tools</span>
            <ArrowUpRight className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Sub-navigation between Classical Shastras and SK Course Textbook */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Vyākaraṇa Library Collections">
        <button
          id="library-reader-tab-shastra"
          type="button"
          role="tab"
          aria-selected={readerView === 'shastra'}
          onClick={() => setReaderView('shastra')}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
            readerView === 'shastra'
              ? 'border-accent bg-accent text-on-accent'
              : 'border-border-subtle bg-surface text-textSecondary hover:text-textPrimary'
          }`}
        >
          <Library className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
          <span>Śāstra &amp; Darśana Granthas</span>
        </button>

        <button
          id="library-reader-tab-ashtadhyayi"
          type="button"
          role="tab"
          aria-selected={readerView === 'ashtadhyayi'}
          onClick={() => setReaderView('ashtadhyayi')}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition-colors min-h-[40px] ${
            readerView === 'ashtadhyayi'
              ? 'border-accent bg-accent text-on-accent'
              : 'border-border-subtle bg-surface text-textSecondary hover:text-textPrimary'
          }`}
        >
          <BookOpen className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
          <span>Aṣṭādhyāyī Book (3,983 Sūtras)</span>
        </button>

        <button
          id="library-reader-tab-course"
          type="button"
          role="tab"
          aria-selected={readerView === 'course'}
          onClick={() => setReaderView('course')}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition-colors min-h-[40px] ${
            readerView === 'course'
              ? 'border-accent bg-accent text-on-accent'
              : 'border-border-subtle bg-surface text-textSecondary hover:text-textPrimary'
          }`}
        >
          <GraduationCap className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
          <span>Siddhānta Kaumudī Course (91 Prakaraṇas)</span>
        </button>

        <button
          type="button"
          onClick={() => setInspectedSutraId((prev) => (prev ? null : '1.1.1'))}
          aria-pressed={inspectedSutraId !== null}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ml-auto ${
            inspectedSutraId !== null
              ? 'border-accent bg-accent-soft text-accent'
              : 'border-border-subtle bg-surface text-textSecondary hover:text-textPrimary'
          }`}
        >
          <BookOpen className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
          <span>{inspectedSutraId ? `Hide Sūtra Dock (${inspectedSutraId})` : 'Inspect Sūtra'}</span>
        </button>
      </div>

      <div
        className={
          inspectedSutraId
            ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start'
            : ''
        }
      >
        <div className="min-w-0">
          <div className={readerView === 'shastra' ? 'block' : 'hidden'}>
            <ShastraDarshanaTab
              formatOut={formatOut}
              onSelectSutra={(sid) => setInspectedSutraId(sid)}
            />
          </div>
          {readerView === 'ashtadhyayi' && (
            <AshtadhyayiTreeExplorer
              formatOut={formatOut}
              selectedSutraId={selectedTreeSutraId}
              onSelectSutraId={(sid) => {
                setSelectedTreeSutraId(sid);
                setInspectedSutraId(sid);
              }}
              onJumpToMode={(m) => {
                if (m === 'shastra') {
                  setReaderView('shastra');
                } else if (m === 'course') {
                  setReaderView('course');
                } else if (typeof window !== 'undefined') {
                  window.location.assign(`/tools/?tab=studio&mode=${m}`);
                }
              }}
            />
          )}
          <div className={readerView === 'course' ? 'block' : 'hidden'}>
            <SkCourseTab
              formatOut={formatOut}
              onOpenSutra={(sid) => setInspectedSutraId(sid)}
            />
          </div>
        </div>

        {inspectedSutraId && (
          <div className="xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto min-w-0">
            <LiveSutraInspector
              sutraId={inspectedSutraId}
              formatOut={formatOut}
              onSelectSutra={(sid) => setInspectedSutraId(sid)}
              onClose={() => setInspectedSutraId(null)}
            />
          </div>
        )}
      </div>
    </section>
  );
}
