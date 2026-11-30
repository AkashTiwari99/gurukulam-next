'use client';

import * as React from 'react';
import { Ear, Brain, Compass, Sparkles } from 'lucide-react';
import { useTranslation } from '@/context/ScriptContext';
import { transliterate, getScriptFontClass } from '@/lib/transliterate';

interface Pillar {
  id: string;
  stepNumber: string;
  nameSanskrit: string;
  nameEnglish: string;
  subTitle: string;
  icon: React.ElementType;
  definition: string;
  explanation: string;
  explanationHindi: string;
  modernParallel: string;
  modernParallelHindi: string;
  quote: string;
}

const PILLARS: Pillar[] = [
  {
    id: 'shravana',
    stepNumber: 'सोपान १',
    nameSanskrit: 'श्रवणम् (Shravanam)',
    nameEnglish: 'Attentive Listening & Absorption',
    subTitle: 'The Genesis of Perception',
    icon: Ear,
    definition: 'वेदान्तवाक्यानां तात्पर्यनिर्णयानुकूलमानसिकव्यापारः श्रवणम् ।',
    explanation:
      'The foundational art of receptive listening. In traditional Gurukula pedagogy, the student suspends personal prejudices to receive scriptural wisdom and acoustic vibrations directly from the living voice of the Acharya.',
    explanationHindi:
      'ग्रहणशील श्रवण की आधारभूत कला। पारम्परिक गुरुकुल पद्धति में शिष्य अपने पूर्वाग्रहों को त्यागकर आचार्य के मुख से प्रत्यक्ष रूप में शास्त्र ज्ञान एवं वैदिक ध्वनि-तरंगों को ग्रहण करता है।',
    modernParallel:
      'Cognitive Psychology: Deep Focused Attention, Active Auditory Processing, and overcoming cognitive bias.',
    modernParallelHindi:
      'संज्ञानात्मक मनोविज्ञान: गहन एकाग्रता, सक्रिय श्रवण प्रक्रिया एवं संज्ञानात्मक पूर्वाग्रहों से मुक्ति।',
    quote: 'श्रोतव्यः खल्वरे द्रष्टव्यः मन्तव्यो निदिध्यासितव्यः — बृहदारण्यकोपनिषद्',
  },
  {
    id: 'manana',
    stepNumber: 'सोपान २',
    nameSanskrit: 'मननम् (Mananam)',
    nameEnglish: 'Critical Inquiry & Rational Deliberation',
    subTitle: 'The Furnace of Logic',
    icon: Brain,
    definition: 'युक्त्या सम्भावितदोषनिराकरणपूर्वकं वस्तुस्थिरीकरणं मननम् ।',
    explanation:
      'Rigorous intellectual interrogation. Knowledge is never blindly accepted. Disciples employ Nyaya logic, formulate counter-arguments (Purvapaksha), and resolve apparent contradictions through unsparing intellectual debate.',
    explanationHindi:
      'गहन बौद्धिक विचार एवं मीमांसा। यहाँ ज्ञान को बिना परखे स्वीकार नहीं किया जाता। शिष्य न्याय तर्क के माध्यम से पूर्वपक्ष स्थापित कर शंकाओं का समाधान करते हैं।',
    modernParallel:
      'Modern Science: Dialectical Reasoning, Socratic Method, and Hypothesis Falsification.',
    modernParallelHindi:
      'आधुनिक विज्ञान: द्वंद्वात्मक तर्क, सुकराती पद्धति एवं परिकल्पना परीक्षण।',
    quote: 'तर्कप्रतिष्ठानादपि अन्यथानुमेयमिति चेत् — ब्रह्मसूत्र',
  },
  {
    id: 'nididhyasana',
    stepNumber: 'सोपान ३',
    nameSanskrit: 'निदिध्यासनम् (Nididhyasanam)',
    nameEnglish: 'Meditative Internalization & Assimilation',
    subTitle: 'The Flow of Unbroken Awareness',
    icon: Compass,
    definition: 'विजातीयप्रत्ययतिरस्कारपूर्वक-सजातीयप्रत्ययप्रवाहीकरणं निदिध्यासनम् ।',
    explanation:
      'Continuous meditative contemplation. The intellectual conclusion reached during Manana is steadily stabilized in the heart through silent contemplation until the mind flows unbrokenly in that truth like a stream of poured oil (Tailadharavat).',
    explanationHindi:
      'निरन्तर ध्यानमय आत्मीकरण। मनन द्वारा प्राप्त बौद्धिक निष्कर्ष को हृदय में इस प्रकार स्थिर किया जाता है कि चित्त तैलधारावत् अखण्ड रूप से उसी सत्य में प्रवाहित हो।',
    modernParallel:
      'Neurobiology: Synaptic Consolidation, Neural Repatterning, and Deep Flow States.',
    modernParallelHindi:
      'तंत्रिका जीवविज्ञान: सिनैप्टिक समेकन, न्यूरल रीपैटर्निंग एवं डीप फ्लो स्टेट।',
    quote: 'यतो वाचो निवर्तन्ते अप्राप्य मनसा सह — तैत्तिरीयोपनिषद्',
  },
  {
    id: 'sakshatkara',
    stepNumber: 'सोपान ४',
    nameSanskrit: 'साक्षात्कारः (Sakshatkara)',
    nameEnglish: 'Direct Experiential Realization',
    subTitle: 'Embodied Living Truth',
    icon: Sparkles,
    definition: 'अपरोक्षानुभूतिरूपं अखण्डसत्यज्ञानमेव साक्षात्कारः ।',
    explanation:
      'The ultimate culmination of Vedic education. Wisdom ceases to be an external theory, concept, or memory. It becomes living, immediate self-realization (Aparokshanubhuti) radiating through every action, decision, and breath.',
    explanationHindi:
      'वैदिक शिक्षा की पराकाष्ठा। ज्ञान अब केवल बाह्य सिद्धान्त या स्मृति नहीं रह जाता, बल्कि प्रत्यक्ष अपरोक्षानुभूति बन जाता है जो प्रत्येक कर्म में प्रतिबिम्बित होता है।',
    modernParallel:
      'Humanistic Science: Self-Actualization, Transpersonal Consciousness, and Embodied Wisdom.',
    modernParallelHindi:
      'मानवतावादी विज्ञान: आत्म-साक्षात्कार, ट्रांसपर्सनल चेतना एवं साक्षात् प्रज्ञा।',
    quote: 'भिद्यते हृदयग्रन्थिश्छिद्यन्ते सर्वसंशयाः — मुण्डकोपनिषद्',
  },
];

export function InteractivePillars() {
  const { script, t } = useTranslation();
  const fontClass = getScriptFontClass(script);
  const [activeId, setActiveId] = React.useState('shravana');
  const activePillar = PILLARS.find((p) => p.id === activeId) || PILLARS[0];
  const Icon = activePillar.icon;

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Section Header */}
      <div className="text-center space-y-2 mb-10">
        <span className={`px-3 py-1 rounded-full text-xs font-semibold bg-accent-soft text-accent ${fontClass}`}>
          {t('home.pillarsBadge')}
        </span>
        <h2 className={`${fontClass} text-2xl sm:text-3xl md:text-4xl font-bold text-textPrimary`}>
          {t('home.pillarsTitle')}
        </h2>
        <p className={`${fontClass} text-xs sm:text-sm text-textMuted max-w-xl mx-auto`}>
          {t('home.pillarsDesc')}
        </p>
      </div>

      {/* 4 Interactive Selector Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {PILLARS.map((pillar) => {
          const PIcon = pillar.icon;
          const isCurrent = pillar.id === activeId;
          return (
            <button
              key={pillar.id}
              type="button"
              onClick={() => setActiveId(pillar.id)}
              className={`p-4 sm:p-5 rounded-2xl sm:rounded-3xl border text-left transition-all duration-200 flex flex-col justify-between min-h-[110px] ${
                isCurrent
                  ? 'bg-surface border-accent shadow-subtle ring-2 ring-accent/20 scale-102'
                  : 'bg-surface/60 border-border-subtle hover:border-border-strong hover:bg-surface'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-2">
                <span className={`text-[10px] font-mono font-bold text-accent uppercase ${fontClass}`}>
                  {script === 'english' ? pillar.id.toUpperCase() : transliterate(pillar.stepNumber, script)}
                </span>
                <PIcon
                  className={`w-4 h-4 ${
                    isCurrent ? 'text-accent' : 'text-textMuted'
                  }`}
                />
              </div>

              <div>
                <h3 className={`font-bold text-sm sm:text-base text-textPrimary truncate ${fontClass}`}>
                  {transliterate(pillar.nameSanskrit.split(' ')[0], script)}
                </h3>
                <p className="text-[11px] text-textMuted truncate mt-0.5">
                  {pillar.nameEnglish.split(' ')[0]}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Pillar Expanded View */}
      <div className="p-6 sm:p-10 rounded-3xl bg-surface border border-border-strong shadow-subtle hover:shadow-elevated transition-all duration-300">
        <div className="flex flex-col lg:flex-row gap-8 items-start justify-between">
          <div className="space-y-4 flex-1">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent flex items-center justify-center shadow-subtle flex-shrink-0">
                <Icon className="w-6 h-6" />
              </div>
              <div>
                <span className={`text-[10px] font-mono uppercase tracking-wider text-accent font-bold ${fontClass}`}>
                  {script === 'english' ? activePillar.id.toUpperCase() : transliterate(activePillar.stepNumber, script)} • {activePillar.subTitle}
                </span>
                <h3 className={`${fontClass} text-xl sm:text-2xl font-bold text-textPrimary`}>
                  {transliterate(activePillar.nameSanskrit, script)}
                </h3>
              </div>
            </div>

            {/* Classical Definition */}
            <div className="p-4 rounded-2xl bg-subtle/70 border border-border-subtle space-y-1">
              <span className={`text-[10px] font-bold text-accent uppercase tracking-wider block ${fontClass}`}>
                {script === 'english' ? 'Classical Definition (Śāstrīya Lakṣaṇa):' : transliterate('पारिभाषिक लक्षणम्:', script)}
              </span>
              <p className={`${fontClass} text-xs sm:text-sm text-textPrimary font-semibold leading-relaxed`}>
                {transliterate(activePillar.definition, script)}
              </p>
            </div>

            <p className={`${fontClass} text-xs sm:text-sm text-textSecondary leading-relaxed`}>
              {script === 'english'
                ? activePillar.explanation
                : transliterate(activePillar.explanationHindi, script)}
            </p>
          </div>

          {/* Side Insight Box */}
          <div className="lg:w-80 flex-shrink-0 space-y-4">
            <div className="p-5 rounded-2xl bg-subtle/50 border border-border-subtle space-y-2">
              <span className={`text-[10px] font-bold text-accent uppercase tracking-wider block ${fontClass}`}>
                {script === 'english' ? 'Relevance in Modern Science:' : transliterate('आधुनिक विज्ञान में प्रासंगिकता:', script)}
              </span>
              <p className={`${fontClass} text-xs text-textSecondary leading-relaxed`}>
                {script === 'english'
                  ? activePillar.modernParallel
                  : transliterate(activePillar.modernParallelHindi, script)}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-accent-soft/30 border border-accent/20">
              <span className={`text-[10px] font-bold text-accent uppercase tracking-wider block mb-1 ${fontClass}`}>
                {script === 'english' ? 'Upanishadic Verse:' : transliterate('उपनिषद् वाक्य:', script)}
              </span>
              <p className={`${fontClass} text-xs text-textPrimary italic`}>
                "{transliterate(activePillar.quote, script)}"
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
