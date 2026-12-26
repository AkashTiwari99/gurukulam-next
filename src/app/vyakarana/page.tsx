import type { Metadata } from 'next';
import { VyakaranaHubClient } from '@/components/vyakarana/VyakaranaHubClient';

export const metadata: Metadata = {
  title: 'Pāṇinian Vyākaraṇa & Aṣṭādhyāyī | Gurukulam',
  description:
    'Unified Sanskrit & Pāṇinian Vyākaraṇa workspace reachable from the Digital Library: morphology, 10-gaṇa dhātu, Aṣṭādhyāyī, Mahābhāṣya, Siddhānta Kaumudī, rule teacher, chandas, SM-2 flashcards, Vedic keyboard, and script converter.',
};

export default function VyakaranaPage() {
  return <VyakaranaHubClient />;
}
