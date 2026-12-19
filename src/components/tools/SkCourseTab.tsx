'use client';

import * as React from 'react';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { SanskritRichText } from '@/components/tools/SanskritRichText';
import { loadAllSutrasIndex, loadSkCourseData } from '@/lib/panini/paniniStudioClient';
import type {
  StudioSkPrakarana,
  StudioSkaEntry,
} from '@/lib/panini/paniniStudioTypes';

interface SkCourseTabProps {
  readonly formatOut: (text: string) => string;
  readonly onOpenSutra: (sutraId: string) => void;
}

function normalizeSutraMatchKey(raw: string): string {
  return raw
    .replace(/[।॥\s\u0951-\u0954\u200C\u200D\-]/g, '')
    .replace(/ः$/g, '')
    .trim();
}

export function fixKnownSkLessonRefs(raw: string): string {
  // In SK Prakarana #1 (Sanjna), Bhattaji invokes halantyam (1.3.3) early via avrtti before 1.1.71
  return raw.replace(/<<हलन्त्यम्>>\s*\[\[1\.3\.1\]\]/g, '<<हलन्त्यम्>> [[1.3.3]]');
}

export function SkCourseTab({ formatOut, onOpenSutra }: SkCourseTabProps) {
  const [syllabus, setSyllabus] = React.useState<ReadonlyArray<StudioSkPrakarana>>([]);
  const [skaIndex, setSkaIndex] = React.useState<ReadonlyArray<StudioSkaEntry>>([]);
  const [sutraTextToId, setSutraTextToId] = React.useState<ReadonlyMap<string, string>>(() => new Map());
  const [selectedPrakaranaId, setSelectedPrakaranaId] = React.useState<number>(1);
  const [lessonFilter, setLessonFilter] = React.useState<string>('');
  const [skaQuery, setSkaQuery] = React.useState<string>('');
  const [skaVisibleCount, setSkaVisibleCount] = React.useState<number>(40);
  const [loading, setLoading] = React.useState<boolean>(true);

  React.useEffect(() => {
    let active = true;
    void Promise.all([loadSkCourseData(), loadAllSutrasIndex()]).then(([{ syllabus: syl, skaIndex: ska }, allSutras]) => {
      if (!active) return;
      const map = new Map<string, string>();
      for (const st of allSutras) {
        const key = normalizeSutraMatchKey(st.s);
        if (key && !map.has(key)) map.set(key, st.id);
      }
      setSutraTextToId(map);
      setSyllabus(syl);
      setSkaIndex(ska);
      setSelectedPrakaranaId((prev) =>
        syl.length > 0 && !syl.some((p) => p.id === prev) ? syl[0]!.id : prev,
      );
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const filteredPrakaranas = React.useMemo(() => {
    const q = lessonFilter.trim();
    if (!q) return syllabus;
    return syllabus.filter(
      (p) =>
        p.name.includes(q) ||
        String(p.id) === q ||
        p.lessons.some((l) => l.contents.includes(q)),
    );
  }, [syllabus, lessonFilter]);

  const activePrakarana = React.useMemo(
    () => syllabus.find((p) => p.id === selectedPrakaranaId) ?? syllabus[0] ?? null,
    [syllabus, selectedPrakaranaId],
  );

  const allFilteredSka = React.useMemo(() => {
    const q = skaQuery.trim();
    if (!q) return skaIndex;
    return skaIndex.filter(
      (s) =>
        String(s.ind) === q ||
        `${s.a}.${s.p}.${s.n}` === q ||
        s.s.includes(q),
    );
  }, [skaIndex, skaQuery]);

  const filteredSka = React.useMemo(
    () => allFilteredSka.slice(0, skaVisibleCount),
    [allFilteredSka, skaVisibleCount],
  );

  React.useEffect(() => {
    setSkaVisibleCount(40);
  }, [skaQuery]);

  if (loading) {
    return (
      <div className="rounded-xl border border-border-subtle bg-surface p-5 text-xs text-textMuted">
        Loading Siddhānta Kaumudī course syllabus (91 Prakaraṇas)
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-textPrimary flex items-center gap-2">
              <GraduationCap className="w-4 h-4 stroke-[1.5] text-textMuted" />
              <span>Siddhānta Kaumudī Prakaraṇas</span>
            </h3>
            <span className="text-xs text-textMuted tabular-nums">
              {filteredPrakaranas.length} / {syllabus.length}
            </span>
          </div>
          <input
            id="sk-prakarana-filter"
            name="sk-prakarana-filter"
            type="text"
            value={lessonFilter}
            onChange={(e) => setLessonFilter(e.target.value)}
            placeholder="Filter prakaraṇa or topic"
            aria-label="Filter Siddhanta Kaumudi Prakaranas"
            className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
          />
          {filteredPrakaranas.length === 0 ? (
            <p className="text-xs text-textMuted py-3">No prakaraṇas matched your filter.</p>
          ) : (
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas max-h-96 overflow-y-auto text-xs">
              {filteredPrakaranas.map((p) => {
                const isSelected = activePrakarana?.id === p.id;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedPrakaranaId(p.id)}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-surface text-accent font-medium'
                          : 'text-textPrimary hover:bg-surface/60'
                      }`}
                    >
                      <span className="truncate">
                        <span className="font-mono text-xs text-textMuted mr-2 tabular-nums">
                          {p.id}.
                        </span>
                        <span className="font-devanagari">{formatOut(p.name)}</span>
                      </span>
                      <span className="text-xs text-textMuted tabular-nums flex-shrink-0">
                        {p.lessons.length}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-2 space-y-6">
          {activePrakarana && (
            <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="border-b border-border-subtle pb-3">
                <div className="text-xs font-mono text-textMuted tabular-nums">
                  Prakaraṇa {activePrakarana.id} · {activePrakarana.lessons.length} lessons
                </div>
                <h4 className="font-devanagari text-xl font-semibold text-textPrimary mt-1">
                  {formatOut(activePrakarana.name)}
                </h4>
              </div>

              <ol className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas max-h-80 overflow-y-auto text-xs">
                {activePrakarana.lessons.map((lesson) => (
                  <li
                    key={lesson.lessonid}
                    className="p-3 flex items-start gap-3"
                  >
                    <span className="font-mono text-xs text-textMuted tabular-nums flex-shrink-0">
                      Lesson {lesson.lessonid}
                    </span>
                    <span className="font-devanagari text-sm text-textPrimary leading-relaxed">
                      <SanskritRichText
                        text={fixKnownSkLessonRefs(lesson.contents)}
                        formatOut={formatOut}
                        onSelectSutra={onOpenSutra}
                      />
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Śākaṭāyana Śabdānuśāsanam <-> Aṣṭādhyāyī Comparative Concordance */}
          <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-medium text-textPrimary">
                    Śākaṭāyana Śabdānuśāsanam ↔ Aṣṭādhyāyī Concordance
                  </h4>
                  <span className="text-xs text-textMuted tabular-nums">({allFilteredSka.length} / {skaIndex.length})</span>
                </div>
                <p className="text-xs text-textMuted mt-0.5">
                  Parallel Aṣṭādhyāyī sūtras link directly to the inspector; non-Pāṇinian Śākaṭāyana / Vārtika rules show their comparative Śākaṭāyana numbering.
                </p>
              </div>
              <input
                id="sk-sutra-filter"
                name="sk-sutra-filter"
                type="text"
                value={skaQuery}
                onChange={(e) => setSkaQuery(e.target.value)}
                placeholder="Śākaṭāyana 261, chapter.pada.sutra, or text"
                aria-label="Filter Sakatayana concordance"
                className="w-full sm:w-56 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
              />
            </div>

            {filteredSka.length === 0 ? (
              <p className="text-xs text-textMuted py-3">No Śākaṭāyana concordance entries matched your filter.</p>
            ) : (
              <>
                <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas max-h-72 overflow-y-auto text-xs">
                  {filteredSka.map((entry) => {
                    const seqId = `${entry.a}.${entry.p}.${entry.n}`;
                    const resolvedAshtadhyayiId = sutraTextToId.get(normalizeSutraMatchKey(entry.s)) ?? null;
                    if (resolvedAshtadhyayiId) {
                      return (
                        <li key={`${entry.ind}-${seqId}`}>
                          <button
                            type="button"
                            onClick={() => onOpenSutra(resolvedAshtadhyayiId)}
                            className="w-full p-3 flex items-center justify-between gap-2 text-left hover:bg-surface/60 transition-colors"
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                                <span className="text-textMuted">Śākaṭāyana {entry.ind} ({seqId})</span>
                                <span className="rounded bg-accent-soft px-1.5 py-0.5 text-accent font-medium">
                                  Aṣṭādhyāyī {resolvedAshtadhyayiId}
                                </span>
                              </div>
                              <div className="font-devanagari text-sm text-textPrimary">
                                {formatOut(entry.s)}
                              </div>
                            </div>
                            <ArrowRight className="w-4 h-4 stroke-[1.5] text-accent flex-shrink-0" />
                          </button>
                        </li>
                      );
                    }
                    return (
                      <li
                        key={`${entry.ind}-${seqId}`}
                        className="p-3 flex items-center justify-between gap-2 text-left"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                            <span className="text-textPrimary">Śākaṭāyana {entry.ind} ({seqId})</span>
                            <span className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 text-textMuted">
                              Śākaṭāyana-only rule
                            </span>
                          </div>
                          <div className="font-devanagari text-sm text-textPrimary">
                            {formatOut(entry.s)}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {filteredSka.length < allFilteredSka.length && (
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <span className="text-textMuted tabular-nums">
                      Showing {filteredSka.length} of {allFilteredSka.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSkaVisibleCount((c) => c + 40)}
                      className="rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 font-medium text-accent hover:border-accent transition-colors"
                    >
                      Show next 40
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
