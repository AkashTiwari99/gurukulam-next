'use client';

import * as React from 'react';
import { ArrowLeft, ArrowRight, Award, CheckCircle2, List, RefreshCw, XCircle } from 'lucide-react';
import {
  generateAbhyasaDeck,
  type AbhyasaQuestion,
  type AbhyasaTopic,
} from '@/lib/panini/paniniAbhyasaEngine';
import {
  synthesizeNamadhatuParadigm,
  type NamadhatuPratyayaId,
} from '@/lib/panini/paniniDhatuEngine';
import {
  TADDHITA_CATALOG,
  synthesizeTaddhitaForm,
  type TaddhitaPratyayaId,
} from '@/lib/panini/paniniTaddhitaEngine';

interface TaddhitaPanelProps {
  readonly formatOut: (text: string) => string;
  readonly onSelectSutra: (sutraId: string) => void;
}

export function TaddhitaAndNamadhatuView({
  formatOut,
  onSelectSutra,
}: TaddhitaPanelProps): React.ReactElement {
  const [taddhitaId, setTaddhitaId] = React.useState<TaddhitaPratyayaId>('thak');
  const [taddhitaStem, setTaddhitaStem] = React.useState<string>('धर्म');
  const [namaNoun, setNamaNoun] = React.useState<string>('पुत्र');
  const [namaPratyaya, setNamaPratyaya] = React.useState<NamadhatuPratyayaId>('kyach');

  const taddhitaRes = React.useMemo(
    () => synthesizeTaddhitaForm(taddhitaStem, taddhitaId),
    [taddhitaStem, taddhitaId],
  );

  const namadhatuRes = React.useMemo(
    () => synthesizeNamadhatuParadigm(namaNoun, namaPratyaya),
    [namaNoun, namaPratyaya],
  );

  return (
    <div
      role="tabpanel"
      id="studio-panel-taddhita"
      aria-labelledby="studio-tab-taddhita"
      className="space-y-6"
    >
      {/* Part 1: Taddhitanta Machine (4.1.76 - 5.4) */}
      <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-base font-medium text-textPrimary">
            Aṣṭādhyāyī Taddhitānta Machine (तद्धितान्त-निर्माता · 4.1.76–5.4)
          </h3>
          <p className="text-xs text-textSecondary">
            Generate secondary nominal derivatives &amp; avyayas from any Prātipadika using आदिवृद्धिः (7.2.117), यस्येति च (6.4.148), ठस्येकः (7.3.50), and मतुपो वत्वम् (8.2.9).
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TADDHITA_CATALOG.map((item) => {
            const active = taddhitaId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTaddhitaId(item.id);
                  setTaddhitaStem(item.sampleStems[0] ?? 'धर्म');
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-accent text-on-accent'
                    : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                {item.name}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label htmlFor="taddhita-stem-input" className="text-xs text-textMuted">
              Prātipadika Stem (प्रातिपदिकम्)
            </label>
            <input
              id="taddhita-stem-input"
              name="taddhita-stem-input"
              type="text"
              value={taddhitaStem}
              onChange={(e) => setTaddhitaStem(e.target.value)}
              placeholder="e.g. धर्म, शिव, गङ्गा, गुरु, धन"
              className="mt-1 h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 pb-1">
            {taddhitaRes.pratyaya.sampleStems.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTaddhitaStem(s)}
                className={`rounded-md px-2.5 py-1 font-devanagari text-xs transition-colors ${
                  taddhitaStem === s
                    ? 'bg-accent text-on-accent'
                    : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-md border border-border-subtle bg-surface p-3">
              <div className="text-textMuted">पुंल्लिङ्गम् / अव्यय</div>
              <div className="mt-1 font-devanagari text-xl font-semibold text-accent">
                {formatOut(taddhitaRes.masculine)}
              </div>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface p-3">
              <div className="text-textMuted">स्त्रीलिङ्गम्</div>
              <div className="mt-1 font-devanagari text-xl font-semibold text-textPrimary">
                {formatOut(taddhitaRes.feminine)}
              </div>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface p-3">
              <div className="text-textMuted">नपुंसकलिङ्गम्</div>
              <div className="mt-1 font-devanagari text-xl font-semibold text-textPrimary">
                {formatOut(taddhitaRes.neuter)}
              </div>
            </div>
          </div>

          <div className="text-xs text-textSecondary">
            <button
              type="button"
              onClick={() => onSelectSutra(taddhitaRes.pratyaya.sutraId)}
              className="rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-accent hover:border-accent mr-2"
            >
              {taddhitaRes.pratyaya.sutraId}
            </button>
            <span>{taddhitaRes.pratyaya.sutraText} · {taddhitaRes.pratyaya.semanticMeaning}</span>
          </div>

          <ol className="space-y-1.5">
            {taddhitaRes.steps.map((st, idx) => (
              <li
                key={`${st.stage}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface px-3 py-1.5 text-xs"
              >
                <span className="font-devanagari text-textPrimary">{idx + 1}. {formatOut(st.stage)}</span>
                <div className="flex flex-wrap gap-1.5">
                  {st.sutras.map((sid) => (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => onSelectSutra(sid)}
                      className="rounded border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-accent hover:border-accent"
                    >
                      {sid}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Part 2: Namadhatu Machine (3.1.8 - 3.1.30) */}
      <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-base font-medium text-textPrimary">
            Nāmadhātu (Denominative Verbs · नामधातुः 3.1.8–3.1.30)
          </h3>
          <p className="text-xs text-textSecondary">
            Derive verbal roots directly from nominal stems via क्यच् (3.1.8), काम्यच् (3.1.9), and क्यङ् (3.1.11).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label htmlFor="namadhatu-noun-input" className="text-xs text-textMuted">
              Nominal Base (सुबन्त-मूलम्)
            </label>
            <input
              id="namadhatu-noun-input"
              name="namadhatu-noun-input"
              type="text"
              value={namaNoun}
              onChange={(e) => setNamaNoun(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-border-subtle bg-canvas px-3 font-devanagari text-sm text-textPrimary focus:border-accent focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['kyach', 'क्यच् (3.1.8 · पुत्रीयति)', 'पुत्र'],
                ['kamyach', 'काम्यच् (3.1.9 · पुत्रकाम्यति)', 'यशस्'],
                ['kyang', 'क्यङ् (3.1.11 · कृष्णायते)', 'कृष्ण'],
              ] as const
            ).map(([pid, label, sample]) => (
              <button
                key={pid}
                type="button"
                onClick={() => {
                  setNamaPratyaya(pid);
                  setNamaNoun(sample);
                }}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  namaPratyaya === pid
                    ? 'bg-accent text-on-accent'
                    : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-textMuted">
              {namadhatuRes.morpheme.baseKind} · 3.1.32
            </span>
            <button
              type="button"
              onClick={() => onSelectSutra(namadhatuRes.sutraRef)}
              className="font-mono text-accent hover:underline"
            >
              {namadhatuRes.sutraRef}
            </button>
            <span className="text-textSecondary">{namadhatuRes.pratyayaLabel}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <div className="rounded border border-border-subtle bg-surface p-2.5">
              <div className="text-textMuted">प्रथम एक०</div>
              <div className="font-devanagari text-base font-semibold text-accent">{formatOut(namadhatuRes.present3Sg)}</div>
            </div>
            <div className="rounded border border-border-subtle bg-surface p-2.5">
              <div className="text-textMuted">प्रथम द्वि०</div>
              <div className="font-devanagari text-base text-textPrimary">{formatOut(namadhatuRes.present3Du)}</div>
            </div>
            <div className="rounded border border-border-subtle bg-surface p-2.5">
              <div className="text-textMuted">प्रथम बहु०</div>
              <div className="font-devanagari text-base text-textPrimary">{formatOut(namadhatuRes.present3Pl)}</div>
            </div>
            <div className="rounded border border-border-subtle bg-surface p-2.5">
              <div className="text-textMuted">तुमुन् (3.3.10)</div>
              <div className="font-devanagari text-base text-textPrimary">{formatOut(namadhatuRes.tumun)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AbhyasaPanelProps {
  readonly formatOut: (text: string) => string;
  readonly onSelectSutra: (sutraId: string) => void;
}

const ABHYASA_TOPICS: ReadonlyArray<{ readonly id: AbhyasaTopic; readonly label: string }> = [
  { id: 'all', label: 'All Topics (मिश्रितम्)' },
  { id: 'subanta', label: 'सुबन्त / सर्वनाम' },
  { id: 'dhatu', label: 'तिङन्त / धातु' },
  { id: 'sandhi', label: 'सन्धिः' },
  { id: 'samasa', label: 'समासः' },
  { id: 'taddhita', label: 'तद्धितान्त' },
];

export function AbhyasaDrillsView({
  formatOut,
  onSelectSutra,
}: AbhyasaPanelProps): React.ReactElement {
  const [topic, setTopic] = React.useState<AbhyasaTopic>('all');
  const [roundSeed, setRoundSeed] = React.useState<number>(1);
  const [answers, setAnswers] = React.useState<Readonly<Record<string, string>>>({});
  const [currentIndex, setCurrentIndex] = React.useState<number>(0);
  const [reviewAllOpen, setReviewAllOpen] = React.useState<boolean>(false);

  const deck = React.useMemo<ReadonlyArray<AbhyasaQuestion>>(
    () => generateAbhyasaDeck(topic, roundSeed),
    [topic, roundSeed],
  );

  const safeIndex = Math.min(currentIndex, Math.max(0, deck.length - 1));
  const activeQuestion = deck[safeIndex] ?? null;
  const answeredCount = deck.filter((q) => answers[q.id] !== undefined).length;
  const correctCount = deck.filter((q) => answers[q.id] === q.correctAnswer).length;
  const progressPercent = deck.length > 0 ? Math.round((answeredCount / deck.length) * 100) : 0;

  React.useEffect(() => {
    if (reviewAllOpen || !activeQuestion) return;
    const handleKey = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key >= '1' && e.key <= '4') {
        const option = activeQuestion.options[Number(e.key) - 1];
        if (option !== undefined) {
          setAnswers((prev) => ({ ...prev, [activeQuestion.id]: option }));
        }
      } else if (e.key === 'ArrowRight' || (e.key === 'Enter' && answers[activeQuestion.id] !== undefined)) {
        setCurrentIndex((i) => Math.min(deck.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [reviewAllOpen, activeQuestion, answers, deck.length]);

  const renderQuestionCard = (q: AbhyasaQuestion, idx: number, focused: boolean): React.ReactElement => {
    const chosen = answers[q.id];
    const isCorrect = chosen === q.correctAnswer;
    return (
      <div key={q.id} className="rounded-lg border border-border-subtle bg-canvas p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-mono text-xs text-textMuted tabular-nums">
                Question {idx + 1} of {deck.length}
              </span>
              <span className="rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-xs text-textMuted">
                {q.topic}
              </span>
            </div>
            <div className="pt-1">
              <span className="font-devanagari text-lg font-medium text-textPrimary">
                {formatOut(q.prompt)}
              </span>
              <span className="text-xs text-textSecondary ml-2">— {q.subPrompt}</span>
            </div>
          </div>
          {focused && (
            <span className="hidden sm:inline-block text-xs text-textMuted">
              Press <kbd className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono">1</kbd>–
              <kbd className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono">4</kbd> or arrows
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {q.options.map((opt, optIdx) => {
            const picked = chosen === opt;
            const optCorrect = chosen !== undefined && opt === q.correctAnswer;
            const optWrong = picked && !isCorrect;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left font-devanagari text-sm transition-colors ${
                  optCorrect
                    ? 'border-status-success bg-status-success/10 text-status-success font-medium'
                    : optWrong
                      ? 'border-border-strong bg-surface text-textSecondary line-through'
                      : picked
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-subtle bg-surface text-textPrimary hover:border-border-strong'
                }`}
              >
                <span>{formatOut(opt)}</span>
                {focused && (
                  <kbd className="rounded border border-border-subtle bg-canvas px-1.5 py-0.5 font-mono text-xs text-textMuted">
                    {optIdx + 1}
                  </kbd>
                )}
              </button>
            );
          })}
        </div>

        {chosen !== undefined && (
          <div className="rounded-lg border border-border-subtle bg-surface p-3.5 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 font-medium ${isCorrect ? 'text-status-success' : 'text-accent'}`}>
                {isCorrect ? <CheckCircle2 className="w-4 h-4 stroke-[1.5]" /> : <XCircle className="w-4 h-4 stroke-[1.5]" />}
                <span>{isCorrect ? 'साधु! (Correct)' : `समीचीनं रूपम्: ${formatOut(q.correctAnswer)}`}</span>
              </span>
              <div className="flex flex-wrap gap-1">
                {q.sutraIds.map((sid) => (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => onSelectSutra(sid)}
                    className="rounded border border-border-subtle bg-canvas px-1.5 py-0.5 font-mono text-accent hover:border-accent tabular-nums"
                  >
                    {sid}
                  </button>
                ))}
              </div>
            </div>
            <p className="font-devanagari text-textSecondary leading-relaxed">{formatOut(q.ruleExplanation)}</p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      role="tabpanel"
      id="studio-panel-abhyasa"
      aria-labelledby="studio-tab-abhyasa"
      className="space-y-4"
    >
      <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-base font-medium text-textPrimary flex items-center gap-2">
              <Award className="w-4 h-4 stroke-[1.5] text-accent" aria-hidden="true" />
              <span>Vyākaraṇa Praśnottarī (व्याकरण-प्रश्नोत्तरी · Practice)</span>
            </h3>
            <p className="text-xs text-textSecondary">
              Focus drill generated live from Pāṇinian synthesis rules; each answer opens exact Aṣṭādhyāyī sūtras.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md border border-border-subtle bg-canvas px-3 py-1.5 font-mono text-textPrimary tabular-nums">
              Score: {correctCount} / {answeredCount} ({deck.length})
            </span>
            <button
              type="button"
              aria-pressed={reviewAllOpen}
              onClick={() => setReviewAllOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 font-medium text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors"
            >
              <List className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>{reviewAllOpen ? 'Focus Drill' : `View All (${deck.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRoundSeed((s) => s + 1);
                setAnswers({});
                setCurrentIndex(0);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 font-medium text-accent hover:border-accent transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>New Round</span>
            </button>
          </div>
        </div>

        {/* Calm Progress Bar */}
        <div className="w-full h-1.5 rounded-full bg-canvas overflow-hidden">
          <div
            className="h-full bg-accent transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ABHYASA_TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTopic(t.id);
                setAnswers({});
                setCurrentIndex(0);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                topic === t.id
                  ? 'bg-accent text-on-accent'
                  : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {!reviewAllOpen && activeQuestion ? (
          <div className="space-y-4">
            {renderQuestionCard(activeQuestion, safeIndex, true)}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs font-medium text-textPrimary disabled:opacity-40 hover:border-border-strong transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <div className="flex flex-wrap items-center justify-center gap-1">
                {deck.slice(Math.max(0, safeIndex - 4), Math.min(deck.length, safeIndex + 5)).map((q, sliceIdx) => {
                  const realIdx = Math.max(0, safeIndex - 4) + sliceIdx;
                  const ans = answers[q.id];
                  const active = realIdx === safeIndex;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(realIdx)}
                      className={`h-7 min-w-7 rounded-md px-2 font-mono text-xs tabular-nums transition-colors ${
                        active
                          ? 'bg-accent text-on-accent font-medium'
                          : ans === q.correctAnswer
                            ? 'border border-status-success text-status-success bg-canvas'
                            : ans !== undefined
                              ? 'border border-border-strong bg-canvas text-textMuted'
                              : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                      }`}
                    >
                      {realIdx + 1}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={safeIndex >= deck.length - 1}
                onClick={() => setCurrentIndex((i) => Math.min(deck.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-on-accent disabled:opacity-40 hover:bg-accent-hover transition-colors"
              >
                <span>Next Question</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <ol className="space-y-4">
            {deck.map((q, idx) => (
              <li key={q.id}>{renderQuestionCard(q, idx, false)}</li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
