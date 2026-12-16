'use client';

import * as React from 'react';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { loadSkCourseData } from '@/lib/panini/paniniStudioClient';
import type {
  StudioSkPrakarana,
  StudioSkaEntry,
} from '@/lib/panini/paniniStudioTypes';

interface SkCourseTabProps {
  readonly formatOut: (text: string) => string;
  readonly onOpenSutra: (sutraId: string) => void;
}

export function SkCourseTab({ formatOut, onOpenSutra }: SkCourseTabProps) {
  const [syllabus, setSyllabus] = React.useState<ReadonlyArray<StudioSkPrakarana>>([]);
  const [skaIndex, setSkaIndex] = React.useState<ReadonlyArray<StudioSkaEntry>>([]);
  const [selectedPrakaranaId, setSelectedPrakaranaId] = React.useState<number>(1);
  const [lessonFilter, setLessonFilter] = React.useState<string>('');
  const [skaQuery, setSkaQuery] = React.useState<string>('');
  const [loading, setLoading] = React.useState<boolean>(true);

  React.useEffect(() => {
    let active = true;
    void loadSkCourseData().then(({ syllabus: syl, skaIndex: ska }) => {
      if (!active) return;
      setSyllabus(syl);
      setSkaIndex(ska);
      if (syl.length > 0 && !syl.some((p) => p.id === selectedPrakaranaId)) {
        setSelectedPrakaranaId(syl[0]!.id);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [selectedPrakaranaId]);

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

  const filteredSka = React.useMemo(() => {
    const q = skaQuery.trim();
    if (!q) return skaIndex.slice(0, 30);
    return skaIndex
      .filter(
        (s) =>
          String(s.ind) === q ||
          `${s.a}.${s.p}.${s.n}` === q ||
          s.s.includes(q),
      )
      .slice(0, 40);
  }, [skaIndex, skaQuery]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 text-xs text-textMuted">
        Loading Siddhānta Kaumudī course syllabus (91 Prakaraṇas)…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-textPrimary flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-accent" strokeWidth={1.5} />
              <span>SK Prakaraṇas ({syllabus.length})</span>
            </h3>
          </div>
          <input
            type="text"
            value={lessonFilter}
            onChange={(e) => setLessonFilter(e.target.value)}
            placeholder="Filter prakaraṇa or topic"
            aria-label="Filter SK Prakaranas"
            className="w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-xs text-textPrimary focus:border-accent focus:outline-none"
          />
          <ul className="space-y-1 max-h-[28rem] overflow-y-auto text-xs">
            {filteredPrakaranas.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSelectedPrakaranaId(p.id)}
                  className={`w-full rounded-xl px-3 py-2 text-left transition-colors ${
                    activePrakarana?.id === p.id
                      ? 'bg-canvas border border-accent text-accent font-medium'
                      : 'hover:bg-canvas text-textPrimary'
                  }`}
                >
                  <span className="font-mono text-[11px] mr-1.5">{p.id}.</span>
                  <span className="font-devanagari">{formatOut(p.name)}</span>
                  <span className="ml-1 text-[11px] text-textMuted">({p.lessons.length})</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-2 space-y-6">
          {activePrakarana && (
            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="border-b border-border-subtle pb-3">
                <div className="text-xs font-mono text-accent">Prakaraṇa #{activePrakarana.id}</div>
                <h4 className="font-devanagari text-xl font-semibold text-textPrimary mt-0.5">
                  {formatOut(activePrakarana.name)}
                </h4>
              </div>

              <ol className="space-y-2 max-h-80 overflow-y-auto text-xs">
                {activePrakarana.lessons.map((lesson) => (
                  <li
                    key={lesson.lessonid}
                    className="rounded-xl border border-border-subtle bg-canvas p-3 flex items-start gap-3"
                  >
                    <span className="font-mono text-[11px] text-accent tabular-nums">
                      #{lesson.lessonid}
                    </span>
                    <span className="font-devanagari text-textPrimary leading-relaxed">
                      {formatOut(lesson.contents)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Siddhanta Kaumudi Sutra Mapping (6,481 SK -> Ashtadhyayi IDs) */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-textPrimary">
                Siddhānta Kaumudī → Aṣṭādhyāyī Index ({skaIndex.length})
              </h4>
              <input
                type="text"
                value={skaQuery}
                onChange={(e) => setSkaQuery(e.target.value)}
                placeholder="SK # (e.g. 261), sūtra ID, or text"
                aria-label="Filter SK sutra mapping"
                className="w-56 rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs text-textPrimary focus:border-accent focus:outline-none"
              />
            </div>

            <ul className="space-y-1.5 max-h-72 overflow-y-auto text-xs">
              {filteredSka.map((entry) => {
                const sutraId = `${entry.a}.${entry.p}.${entry.n}`;
                return (
                  <li key={`${entry.ind}-${sutraId}`}>
                    <button
                      type="button"
                      onClick={() => onOpenSutra(sutraId)}
                      className="w-full rounded-xl border border-border-subtle bg-canvas p-2.5 flex items-center justify-between gap-2 text-left hover:border-accent"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span className="text-accent">SK {entry.ind}</span>
                          <span className="text-textMuted">Aṣṭādhyāyī {sutraId}</span>
                        </div>
                        <div className="font-devanagari text-sm text-textPrimary">
                          {formatOut(entry.s)}
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
