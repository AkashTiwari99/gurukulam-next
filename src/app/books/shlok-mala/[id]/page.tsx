import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShlokMalaClient } from '@/components/reader/ShlokMalaClient';
import shlokMala1 from '@/content/shlok_mala/shlok_mala_1.json';
import shlokMala2 from '@/content/shlok_mala/shlok_mala_2.json';
import shlokMala3 from '@/content/shlok_mala/shlok_mala_3.json';

interface PageProps {
  params: {
    id: string;
  };
}

export async function generateStaticParams() {
  return [{ id: '1' }, { id: '2' }, { id: '3' }];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const malaNum = parseInt(params.id, 10);
  if (malaNum === 3) {
    return {
      title: 'गीता के अमूल्य श्लोक - श्रीमद्भगवद्गीता | Gurukulam',
      description:
        'गीता के अमूल्य श्लोक — श्रीमद्भगवद्गीता के १८ अध्यायों के १८२ अद्वितीय श्लोक, हिन्दी भावार्थ एवं आङ्ग्ल अनुवाद सहित।',
    };
  }
  return {
    title: `श्लोक माला ${malaNum} - वाल्मीकि रामायण | Gurukulam`,
    description: `वाल्मीकि रामायण के पवित्र श्लोकों का संग्रह - श्लोक माला ${malaNum} शुद्ध ऑडियो उच्चारण, हिन्दी भावार्थ एवं आङ्ग्ल अनुवाद सहित।`,
  };
}

export default function ShlokMalaPage({ params }: PageProps) {
  const malaNum = parseInt(params.id, 10);
  const data =
    malaNum === 1
      ? shlokMala1
      : malaNum === 2
        ? shlokMala2
        : malaNum === 3
          ? shlokMala3
          : null;

  if (!data) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-canvas py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <ShlokMalaClient data={data} malaNum={malaNum} />
      </div>
    </div>
  );
}
