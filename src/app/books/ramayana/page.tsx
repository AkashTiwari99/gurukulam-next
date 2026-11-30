import fs from 'fs';
import path from 'path';
import { Metadata } from 'next';
import {
  RamayanaGatewayClient,
  MangalaData,
  KandaMeta,
} from '@/components/reader/RamayanaGatewayClient';

export const metadata: Metadata = {
  title: 'मङ्गल श्लोकाः - वाल्मीकि रामायण | Gurukulam',
  description: 'श्रीमद्वाल्मीकिरामायणम् मङ्गल श्लोक एवं सातों काण्डों (बालकाण्ड से उत्तरकाण्ड) का सम्पूर्ण संग्रह।',
};

function getMangalaData(): MangalaData {
  const filePath = path.join(process.cwd(), 'content', 'ramayana', 'mangala_shloka.json');
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw);
}

function getKandasMeta(): KandaMeta[] {
  const filePath = path.join(process.cwd(), 'content', 'ramayana', 'kandas_meta.json');
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw);
}

export default function RamayanaGatewayPage() {
  const mangala = getMangalaData();
  const kandas = getKandasMeta();

  return <RamayanaGatewayClient mangala={mangala} kandas={kandas} />;
}
