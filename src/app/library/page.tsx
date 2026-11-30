import { Metadata } from 'next';
import { LibraryPageClient } from '@/components/library/LibraryPageClient';

export const metadata: Metadata = {
  title: 'Digital Library (ग्रन्थागार) | Gurukulam',
  description:
    'Comprehensive digital repository featuring Srimad Valmiki Ramayana, Shlok Mala audio recitations, and scholarly Vedic research publications in interactive and PDF formats.',
};

export default function LibraryPage() {
  return <LibraryPageClient />;
}
