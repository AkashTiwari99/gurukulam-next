import { Metadata } from 'next';
import { HomePageClient } from '@/components/home/HomePageClient';

export const metadata: Metadata = {
  title: 'Gurukulam | Reviving Ancient Vedic Wisdom & Sanskrit Heritage',
  description:
    'A traditional yet modern digital Gurukul featuring the complete 24,000 verses of Valmiki Ramayana, Shlok Mala audio recitations, and Vedic typing tools.',
};

export default function HomePage() {
  return <HomePageClient />;
}
