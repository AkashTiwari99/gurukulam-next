import type { Metadata } from 'next';
import { ScholarCorrectionBoard } from '@/components/shodhan/ScholarCorrectionBoard';

export const metadata: Metadata = {
  title: 'पाठ-शोधन मञ्च | Gurukulam',
  description:
    'शास्त्रीय छन्द-परीक्षण द्वारा चिह्नित श्लोकों का प्रत्यक्ष विश्लेषण एवं विद्वत्-संशोधन प्रस्ताव।',
};

export default function ShodhanPage() {
  return (
    <main className="min-h-screen bg-canvas py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="space-y-2 border-b border-border-subtle pb-6">
          <p className="text-xs font-medium text-accent">
            शास्त्र-आधारित छन्दः-समीक्षा एवं पाठ-शोधन
          </p>
          <h1 className="font-devanagari text-3xl sm:text-4xl font-semibold text-textPrimary">
            पाठ-शोधन मञ्च
          </h1>
          <p className="text-sm text-textSecondary max-w-2xl leading-relaxed">
            पिङ्गल छन्दःशास्त्र, शिक्षा-नियम एवं आर्ष-प्रयोग के आधार पर परीक्षित श्लोकों में संशोधन कर के समीक्षा हेतु प्रस्ताव प्रस्तुत करें।
          </p>
        </header>

        <ScholarCorrectionBoard />
      </div>
    </main>
  );
}
