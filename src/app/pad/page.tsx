import { ReadingPadClient } from '@/components/workbench/ReadingPadClient';

export const metadata = {
  title: 'Unified Reading Pad | Gurukulam',
  description: 'Deterministic Sanskrit prose and verse analyzer: chandas, grammar audit, sandhi, karaka, 13-script conversion, and rule-verified AI explanations.',
};

export default function PadPage() {
  return <ReadingPadClient />;
}
