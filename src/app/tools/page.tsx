import type { Metadata } from 'next';
import { ToolsHubClient } from '@/components/tools/ToolsHubClient';

export const metadata: Metadata = {
  title: 'Sanskrit & Shastra Tools | Gurukulam',
  description:
    'Vedic Devanagari virtual keyboard, Chandas & Paninian Vyakarana analyzer, Ashtadhyayi sutra lookup, and multi-script transliterator.',
};

export default function ToolsPage() {
  return (
    <main className="min-h-screen bg-canvas py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="space-y-2 border-b border-border-subtle pb-6">
          <p className="text-xs font-medium text-textMuted">
            संस्कृत-साधन-मञ्चः · Vedic typing and Paninian diagnostics
          </p>
          <h1 className="font-devanagari text-3xl sm:text-4xl font-semibold text-textPrimary">
            Sanskrit &amp; Shastra Tools
          </h1>
          <p className="text-sm text-textSecondary max-w-2xl leading-relaxed">
            Panini Knowledge Studio, Chandas and Vyakarana analyzer, Vedic Devanagari keyboard, and multi-script transliterator.
          </p>
        </header>

        <ToolsHubClient />
      </div>
    </main>
  );
}
