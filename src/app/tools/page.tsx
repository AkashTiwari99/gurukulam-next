import type { Metadata } from 'next';
import { ToolsHubClient } from '@/components/tools/ToolsHubClient';

export const metadata: Metadata = {
  title: 'Sanskrit & Shastra Tools | Gurukulam',
  description:
    'Vedic Devanagari virtual keyboard, Chandas & Paninian Vyakarana analyzer, Ashtadhyayi sutra lookup, and multi-script transliterator.',
};

export default function ToolsPage() {
  return (
    <main className="min-h-screen bg-canvas py-4 sm:py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-4">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle pb-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-textPrimary">
              Sanskrit &amp; Śāstra Studio
            </h1>
            <p className="text-xs sm:text-sm text-textSecondary">
              Pāṇinian morphology, sandhi, sentence anvaya, prosody diagnostics, and Vedic keyboard
            </p>
          </div>
          <p className="font-devanagari text-sm text-textMuted">
            संस्कृत-साधन-मञ्चः
          </p>
        </header>

        <ToolsHubClient />
      </div>
    </main>
  );
}
