import { AbhyasaClient } from '@/components/workbench/AbhyasaClient';

export const metadata = {
  title: 'Abhyasa SRS & Pratyahara Lab | Gurukulam',
  description: 'Zero-login SM-2 spaced repetition flashcards, interactive Maheshvara Sutra pratyahara visualizer, and portable workspace export.',
};

export default function AbhyasaPage() {
  return <AbhyasaClient />;
}
