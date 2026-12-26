'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BookOpen,
  FileText,
  Download,
  ExternalLink,
  Search,
  ChevronRight,
  Headphones,
  Bookmark,
  X,
  Eye,
} from 'lucide-react';
import { useTranslation } from '@/context/ScriptContext';
import { getScriptFontClass, transliterate } from '@/lib/transliterate';
import { getAssetPath } from '@/lib/assets';
import { useBookmarks } from '@/lib/bookmarks';
import { VyakaranaGranthagaraSection } from '@/components/library/VyakaranaGranthagaraSection';

export interface LibraryItem {
  id: string;
  title: string;
  sanskritTitle?: string;
  category: 'scripture' | 'pdf';
  type: string;
  description: string;
  authorOrSource?: string;
  linkHref: string;
  pdfHref?: string;
  isInteractive?: boolean;
  hasAudio?: boolean;
  totalStats?: string;
  badge?: string;
}

export const LIBRARY_COLLECTION: LibraryItem[] = [
  // 1. Interactive Core Scriptures
  {
    id: 'ramayana',
    title: 'Srimad Valmiki Ramayana',
    sanskritTitle: 'श्रीमद्वाल्मीकिरामायणम्',
    category: 'scripture',
    type: 'आदिकाव्यम् • Epic Sanskrit Scripture',
    description:
      'The foundational epic of Sanatan Dharma in 7 Kandas, 645 Sargas, and 23,358 verses. Features traditional Mangala Shlokas, speaker attribution, and collapsible Sanskrit commentaries.',
    authorOrSource: 'Maharshi Valmiki',
    linkHref: '/books/ramayana',
    isInteractive: true,
    totalStats: '७ काण्ड • ६४५ सर्ग • २३,३५८ श्लोक',
    badge: 'Core Scripture',
  },
  {
    id: 'shlok-mala-1',
    title: 'Shlok Mala — Volume 1 (With Audio)',
    sanskritTitle: 'श्लोक माला — प्रथम भाग',
    category: 'scripture',
    type: 'पवित्र श्लोक संग्रह • Chanting & Recitation',
    description:
      'Handpicked verses from the Valmiki Ramayana with authentic vocal recitations, Hindi bhavartha, and English translations. Complete with floating audio player and speed controls.',
    authorOrSource: 'Valmiki Ramayana Collection',
    linkHref: '/books/shlok-mala/1',
    isInteractive: true,
    hasAudio: true,
    totalStats: '१२० श्लोक • ऑडियो सहित',
    badge: 'Audio Player',
  },
  {
    id: 'shlok-mala-2',
    title: 'Shlok Mala — Volume 2',
    sanskritTitle: 'श्लोक माला — द्वितीय भाग',
    category: 'scripture',
    type: 'नीति एवं दर्शन • Dharmic Maxims',
    description:
      'An inspiring anthology of classical Sanskrit verses focusing on righteous leadership, filial devotion, fortitude, and ethical governance.',
    authorOrSource: 'Valmiki Ramayana Collection',
    linkHref: '/books/shlok-mala/2',
    isInteractive: true,
    totalStats: '२२९ श्लोक संग्रह',
    badge: 'Wisdom Verses',
  },
  {
    id: 'shlok-mala-3',
    title: 'गीता के अमूल्य श्लोक',
    sanskritTitle: 'श्रीमद्भगवद्गीता • Precious Verses of Gita',
    category: 'scripture',
    type: 'गीता दर्शन • 18 Chapters Anthology',
    description:
      'Essential 182 verses from all 18 Adhyayas of Srimad Bhagavad Gita with chapter-wise organization, Hindi bhavartha, and English translations.',
    authorOrSource: 'Mahabharata • Bhagavad Gita',
    linkHref: '/books/shlok-mala/3',
    isInteractive: true,
    totalStats: '१८ अध्याय • १८२ श्लोक',
    badge: 'गीता के अमूल्य श्लोक',
  },
  {
    id: 'shlok-mala-4',
    title: 'मकरन्दसङ्ग्रहम्',
    sanskritTitle: 'श्रीरामचरित्रमकरन्दः • Makaranda Sangraham',
    category: 'scripture',
    type: 'रामचरित्र काव्यम् • 6 Kandas Anthology',
    description:
      'Classical 85-verse Sanskrit poetic anthology celebrating Sri Rama across Balakanda through Yuddhakanda (६ काण्ड · ८५ अद्वितीय श्लोक).',
    authorOrSource: 'Makaranda Sangraham',
    linkHref: '/books/shlok-mala/4',
    isInteractive: true,
    totalStats: '६ काण्ड • ८५ श्लोक',
    badge: 'मकरन्दसङ्ग्रहम्',
  },

  {
    id: 'panini-ashtadhyayi-studio',
    title: 'Aṣṭādhyāyī & Pāṇini Grammar Studio',
    sanskritTitle: 'पाणिनीय अष्टाध्यायी एवं व्याकरण स्टूडियो',
    category: 'scripture',
    type: 'व्याकरण शास्त्र एवं इंटरैक्टिव साधन • Book & Interactive Tool',
    description:
      'महर्षि पाणिनि के सम्पूर्ण ३,९८३ सूत्र, १४ माहेश्वर सूत्र, शब्दरूप, धातुरूप, सन्धि, समास और सिद्धान्तकौमुदी (९१ प्रकरण) — बच्चों से वरिष्ठ जनों तक सरल और इंटरैक्टिव रूप में सीखें।',
    authorOrSource: 'Maharshi Pāṇini • Patañjali • Bhaṭṭoji Dīkṣita',
    linkHref: '/tools',
    isInteractive: true,
    totalStats: '८ अध्याय • ३,९८३ सूत्र • २,२५९ धातु',
    badge: 'Interactive Book & Tool',
  },
  // 2. Downloadable & Online PDF Research Granthas (from legacy website)
  {
    id: 'pratham-shlok-mala-pdf',
    title: 'प्रथम श्लोक माला (सचित्र संग्रह)',
    sanskritTitle: 'प्रथम श्लोक माला',
    category: 'pdf',
    type: 'सचित्र ग्रन्थ • Illustrated Edition',
    description:
      'वाल्मीकि रामायण के चयनित प्रेरक श्लोक, अन्वय, पदच्छेद और सरल हिन्दी-अंग्रेजी भावार्थ सहित सचित्र संकलन।',
    authorOrSource: 'Gurukulam Editorial Board',
    linkHref: getAssetPath('/pdf/pratham-shlok-mala.pdf'),
    pdfHref: getAssetPath('/pdf/pratham-shlok-mala.pdf'),
    totalStats: 'Illustrated PDF',
  },
  {
    id: 'reviving-vedic-knowledge',
    title: 'Reviving Vedic Knowledge',
    sanskritTitle: 'वैदिक ज्ञान पुनरुद्धार',
    category: 'pdf',
    type: 'शोध ग्रन्थ • Research Guide',
    description:
      'A comprehensive scholarly guide exploring the timeless epistemology of the Vedas, traditional forest academies, and their scientific harmony with modern physics.',
    authorOrSource: 'Vedic Research Foundation',
    linkHref: getAssetPath('/pdf/reviving-vedic-knowledge.pdf'),
    pdfHref: getAssetPath('/pdf/reviving-vedic-knowledge.pdf'),
    totalStats: 'Scholarly PDF',
  },
  {
    id: 'ancient-educational-structures',
    title: 'Ancient Educational Structures',
    sanskritTitle: 'प्राचीन शिक्षा प्रणालियाँ',
    category: 'pdf',
    type: 'इतिहास एवं शिक्षाशास्त्र • Pedagogy',
    description:
      'In-depth historical monograph on the residential Gurukul system, Takshashila, Nalanda, and the guru-shishya parampara of ancient Bharat.',
    authorOrSource: 'Gurukulam Academic Press',
    linkHref: getAssetPath('/pdf/ancient-educational-structures.pdf'),
    pdfHref: getAssetPath('/pdf/ancient-educational-structures.pdf'),
    totalStats: 'Academic Monograph',
  },
  {
    id: 'social-entrepreneurship',
    title: 'Social Entrepreneurship with Vedic Wisdom',
    sanskritTitle: 'वैदिक अर्थशास्त्र एवं सामाजिक उद्यम',
    category: 'pdf',
    type: 'अर्थशास्त्र एवं नैतिकता • Dharmic Commerce',
    description:
      'Applying ancient Dharmic principles of Artha, ecological stewardship, and sustainable community wealth to modern corporate governance and social enterprises.',
    authorOrSource: 'Dharmic Studies Circle',
    linkHref: getAssetPath('/pdf/social-entrepreneurship-with-vedic-wisdom.pdf'),
    pdfHref: getAssetPath('/pdf/social-entrepreneurship-with-vedic-wisdom.pdf'),
    totalStats: 'Management Treatise',
  },
  {
    id: 'wisdom-of-hindus',
    title: 'The Wisdom of the Hindus',
    sanskritTitle: 'भारतीय तत्त्वदर्शन',
    category: 'pdf',
    type: 'दार्शनिक वाङ्मय • Classical Philosophy',
    description:
      'Classical anthology of profound insights compiled from the Upanishads, Bhagavad Gita, the six Darshanas, and sacred Itihasas.',
    authorOrSource: 'Indological Compendium',
    linkHref: getAssetPath('/pdf/the-wisdom-of-the-hindus.pdf'),
    pdfHref: getAssetPath('/pdf/the-wisdom-of-the-hindus.pdf'),
    totalStats: '12.7 MB Complete Edition',
  },
  {
    id: 'vedic-wisdom-1',
    title: 'Vedic Wisdom in the 21st Century',
    sanskritTitle: 'आधुनिक परिप्रेक्ष्य में वैदिक दर्शन',
    category: 'pdf',
    type: 'चेतना एवं विज्ञान • Epistemology',
    description:
      'Bridging ancient Vedic cosmology, meditation sciences, and mind-body harmony with contemporary cognitive neuroscience and wellness.',
    authorOrSource: 'Consciousness Studies Group',
    linkHref: getAssetPath('/pdf/vedic-wisdom.pdf'),
    pdfHref: getAssetPath('/pdf/vedic-wisdom.pdf'),
    totalStats: 'Foundation Edition',
  },
  {
    id: 'vedic-wisdom-2',
    title: 'Vedic Wisdom — Volume 2',
    sanskritTitle: 'वैदिक दर्शन — द्वितीय भाग',
    category: 'pdf',
    type: 'उच्चतर तत्त्वमीमांसा • Advanced Metaphysics',
    description:
      'Advanced reflections on the universal principles of Rta, cosmic order, nature reverence, and spiritual transcendence (Moksha).',
    authorOrSource: 'Consciousness Studies Group',
    linkHref: getAssetPath('/pdf/vedic-wisdom-2.pdf'),
    pdfHref: getAssetPath('/pdf/vedic-wisdom-2.pdf'),
    totalStats: 'Advanced Monograph',
  },
];

export function LibraryHub() {
  const { script, t } = useTranslation();
  const fontClass = getScriptFontClass(script);
  const { sortedItems: savedBookmarks, lastRead, remove: removeBookmark, clearAll: clearBookmarks } = useBookmarks();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeCategory, setActiveCategory] = React.useState<'all' | 'scripture' | 'vyakarana' | 'pdf'>('all');
  const [selectedPdf, setSelectedPdf] = React.useState<LibraryItem | null>(null);
  const [bookmarksOpen, setBookmarksOpen] = React.useState(false);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPdf(null);
      }
    };
    if (selectedPdf) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedPdf]);

  React.useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.location.hash === '#saved-bookmarks' &&
      (lastRead || savedBookmarks.length > 0)
    ) {
      document.getElementById('saved-bookmarks')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [lastRead, savedBookmarks.length]);

  const scriptureTotal = React.useMemo(
    () => LIBRARY_COLLECTION.filter((item) => item.category === 'scripture').length,
    [],
  );
  const pdfTotal = React.useMemo(
    () => LIBRARY_COLLECTION.filter((item) => item.category === 'pdf').length,
    [],
  );

  const filteredItems = LIBRARY_COLLECTION.filter((item) => {
    const matchesCategory = activeCategory === 'all' || item.category === activeCategory;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return matchesCategory;
    const matchesQuery =
      item.title.toLowerCase().includes(q) ||
      (item.sanskritTitle && item.sanskritTitle.toLowerCase().includes(q)) ||
      item.description.toLowerCase().includes(q) ||
      item.type.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });

  const scriptures = filteredItems.filter((item) => item.category === 'scripture');
  const pdfs = filteredItems.filter((item) => item.category === 'pdf');

  return (
    <div className="space-y-12">
      {/* Search & Category Filter Controls */}
      <div className="p-4 sm:p-6 rounded-3xl bg-surface border border-border-subtle shadow-subtle space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Search Box */}
          <div className="relative w-full sm:max-w-md">
            <Search className="w-4 h-4 text-textMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="library-search-input"
              name="library-search-input"
              type="text"
              aria-label="Search library items"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('library.searchPlaceholder')}
              className={`w-full pl-10 pr-4 py-2.5 rounded-2xl border border-border-subtle bg-subtle/50 text-textPrimary placeholder-textMuted text-xs sm:text-sm focus:outline-none focus:border-accent transition-colors ${fontClass}`}
            />
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center space-x-1.5 self-start sm:self-auto overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${fontClass} ${
                activeCategory === 'all'
                  ? 'bg-accent text-on-accent shadow-subtle'
                  : 'bg-subtle text-textSecondary hover:text-textPrimary'
              }`}
            >
              {t('library.all')} ({LIBRARY_COLLECTION.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('scripture')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${fontClass} ${
                activeCategory === 'scripture'
                  ? 'bg-accent text-on-accent shadow-subtle'
                  : 'bg-subtle text-textSecondary hover:text-textPrimary'
              }`}
            >
              {t('library.scriptures')} ({scriptureTotal})
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('vyakarana')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${fontClass} ${
                activeCategory === 'vyakarana'
                  ? 'bg-accent text-on-accent shadow-subtle'
                  : 'bg-subtle text-textSecondary hover:text-textPrimary'
              }`}
            >
              Śāstra &amp; Vyākaraṇa (5)
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('pdf')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${fontClass} ${
                activeCategory === 'pdf'
                  ? 'bg-accent text-on-accent shadow-subtle'
                  : 'bg-subtle text-textSecondary hover:text-textPrimary'
              }`}
            >
              {t('library.pdfs')} ({pdfTotal})
            </button>
          </div>
        </div>

        {searchQuery && activeCategory !== 'vyakarana' && (
          <p className="text-xs text-textMuted pt-1">
            खोज परिणाम: <span className="font-semibold text-textPrimary">{filteredItems.length}</span> ग्रन्थ मिले
          </p>
        )}
      </div>

      {/* Saved Bookmarks & Resume Reading (shown only when saved state exists) */}
      {(lastRead || savedBookmarks.length > 0) && (
        <section id="saved-bookmarks" className="p-5 sm:p-6 rounded-3xl bg-surface border border-border-subtle shadow-subtle space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {lastRead ? (
              <div className="flex items-center gap-3 min-w-0">
                <span className="p-2.5 rounded-2xl bg-accent-soft text-accent shrink-0">
                  <BookOpen className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <span className={`text-[11px] font-bold uppercase tracking-wider text-accent block ${fontClass}`}>
                    {t('reader.continueReading')}
                  </span>
                  <Link
                    href={lastRead.href}
                    className={`text-sm font-bold text-textPrimary hover:text-accent transition-colors truncate block ${fontClass}`}
                  >
                    {transliterate(lastRead.title, script)}
                    {lastRead.subtitle ? ` — ${transliterate(lastRead.subtitle, script)}` : ''} →
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-accent fill-current" />
                <span className={`text-sm font-bold text-textPrimary ${fontClass}`}>
                  {t('reader.savedBookmarks')} ({savedBookmarks.length})
                </span>
              </div>
            )}

            <div className="flex items-center gap-2">
              {savedBookmarks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBookmarksOpen((prev) => !prev)}
                  aria-expanded={bookmarksOpen}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-border-subtle bg-subtle/70 hover:bg-accent-soft hover:text-accent text-xs font-semibold transition-colors min-h-[36px] ${fontClass}`}
                >
                  <Bookmark className="w-3.5 h-3.5 text-accent fill-current" />
                  <span>
                    {t('reader.savedBookmarks')} ({savedBookmarks.length})
                  </span>
                </button>
              )}
              {bookmarksOpen && savedBookmarks.length > 0 && (
                <button
                  type="button"
                  onClick={clearBookmarks}
                  className={`px-3 py-1.5 rounded-full border border-border-subtle text-xs text-textMuted hover:text-status-danger transition-colors min-h-[36px] ${fontClass}`}
                >
                  {t('reader.clearBookmarks')}
                </button>
              )}
            </div>
          </div>

          {bookmarksOpen && savedBookmarks.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-border-subtle">
              {savedBookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="p-3.5 rounded-2xl bg-subtle/50 border border-border-subtle flex items-start justify-between gap-3"
                >
                  <Link href={bm.href} className="min-w-0 flex-1 group">
                    <p className={`text-xs font-bold text-accent group-hover:underline truncate ${fontClass}`}>
                      {transliterate(bm.title, script)}
                    </p>
                    {bm.excerpt && (
                      <p className={`text-xs text-textSecondary mt-1 line-clamp-2 ${fontClass}`}>
                        {transliterate(bm.excerpt, script)}
                      </p>
                    )}
                  </Link>
                  <button
                    type="button"
                    onClick={() => removeBookmark(bm.id)}
                    className="p-1.5 rounded-lg text-textMuted hover:text-status-danger hover:bg-surface transition-colors shrink-0"
                    aria-label={`Remove ${bm.title}`}
                    title={t('common.close')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Section 1: Interactive Core Scriptures */}
      {scriptures.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-accent font-mono">
                Interactive Sanskrit Corpus
              </span>
              <h2 className={`${fontClass} text-2xl font-bold text-textPrimary`}>
                {t('library.scriptures')}
              </h2>
            </div>
            <span className="text-xs text-textMuted font-mono">{scriptures.length}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {scriptures.map((item) => (
              <div
                key={item.id}
                className="p-8 rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle hover:shadow-elevated transition-all flex flex-col justify-between group"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-accent-soft text-accent uppercase tracking-wider">
                      {item.badge || item.type}
                    </span>
                    {item.hasAudio && (
                      <span className="p-1 rounded-lg bg-accent-soft text-accent" title="Includes Audio Chanting">
                        <Headphones className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className={`${fontClass} text-xl font-bold text-textPrimary group-hover:text-accent transition-colors`}>
                      {script === 'english'
                        ? item.title
                        : transliterate(item.sanskritTitle || item.title, script)}
                    </h3>
                    <p className="text-xs text-textMuted font-medium mt-0.5">
                      {item.title}
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm text-textSecondary leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="mt-8 pt-4 border-t border-border-subtle flex items-center justify-between">
                  <Link
                    href={item.linkHref}
                    className={`inline-flex items-center space-x-1 px-4 py-2 rounded-full bg-accent hover:bg-accent-hover text-on-accent text-xs font-semibold transition-colors shadow-subtle min-h-[36px] ${fontClass}`}
                  >
                    <span>{t('library.openReader')}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                  {item.totalStats && (
                    <span className={`text-[11px] text-textMuted font-mono ${fontClass}`}>
                      {script === 'english' ? item.totalStats : transliterate(item.totalStats, script)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section 2: Research & Study PDFs */}
      {pdfs.length > 0 && (
        <section id="pdfs" className="space-y-6 pt-4">
          <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-accent font-mono">
                Downloadable & Online Reading
              </span>
              <h2 className="font-devanagari text-2xl font-bold text-textPrimary">
                वैदिक शोध एवं अध्ययन ग्रन्थ (PDFs)
              </h2>
            </div>
            <span className="text-xs text-textMuted font-mono">{pdfs.length} ग्रन्थ उपलब्ध</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {pdfs.map((b) => (
              <div
                key={b.id}
                className="p-6 rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle hover:shadow-elevated transition-all flex flex-col justify-between group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-2xl bg-accent-soft text-accent flex items-center justify-center">
                      <FileText className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-mono font-medium text-textMuted px-2 py-0.5 rounded-md bg-subtle">
                      PDF Edition
                    </span>
                  </div>

                  <div>
                    <h3 className="font-devanagari font-bold text-base text-textPrimary group-hover:text-accent transition-colors leading-snug">
                      {b.title}
                    </h3>
                    {b.sanskritTitle && b.sanskritTitle !== b.title && (
                      <p className="text-xs text-accent font-medium mt-0.5">
                        {b.sanskritTitle}
                      </p>
                    )}
                  </div>

                  <p className="text-xs text-textSecondary leading-relaxed line-clamp-3">
                    {b.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-border-subtle flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPdf(b)}
                      className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-accent text-on-accent text-xs font-semibold hover:bg-accent-hover transition-colors min-h-[44px] ${fontClass}`}
                      title="Open interactive reader"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{t('library.openReader')}</span>
                    </button>

                    <a
                      href={b.linkHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-xl border border-border-subtle text-textSecondary hover:text-accent hover:border-accent transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                      title="Open in new browser tab"
                      aria-label="Open in new tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <a
                    href={b.pdfHref || b.linkHref}
                    download
                    className={`inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-border-subtle bg-subtle hover:bg-accent-soft hover:text-accent text-textPrimary text-xs font-medium transition-colors min-h-[44px] ${fontClass}`}
                    title="Download PDF to device"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t('library.downloadPdf')}</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section 2: Vyākaraṇa & Śāstra Granthāgāra (Mahābhāṣya, Vākyapadīya, Siddhānta Kaumudī) */}
      <div className={activeCategory === 'all' || activeCategory === 'vyakarana' ? 'block' : 'hidden'}>
        <VyakaranaGranthagaraSection />
      </div>

      {/* Interactive PDF Reader Modal */}
      {selectedPdf && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedPdf.title}
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/80 backdrop-blur-sm animate-fadeIn"
          onClick={() => setSelectedPdf(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[92vh] bg-surface rounded-3xl border border-border-strong shadow-elevated flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-4 bg-surface">
              <div className="flex items-center space-x-3 overflow-hidden">
                <span className="p-2 rounded-xl bg-accent-soft text-accent shrink-0">
                  <FileText className="w-5 h-5" />
                </span>
                <div className="truncate">
                  <h3 className="font-devanagari font-bold text-base sm:text-lg text-textPrimary truncate">
                    {selectedPdf.title}
                  </h3>
                  {selectedPdf.sanskritTitle && (
                    <p className="text-xs text-accent truncate">
                      {selectedPdf.sanskritTitle} • {selectedPdf.type}
                    </p>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-2 shrink-0">
                <a
                  href={selectedPdf.linkHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl border border-border-subtle text-textSecondary hover:text-accent hover:border-accent text-xs font-medium transition-colors"
                  title="Open in new tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>New Tab</span>
                </a>

                <a
                  href={selectedPdf.pdfHref || selectedPdf.linkHref}
                  download
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-accent-soft text-accent text-xs font-semibold hover:bg-accent hover:text-on-accent transition-colors"
                  title="Download PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </a>

                <button
                  type="button"
                  onClick={() => setSelectedPdf(null)}
                  className="p-2 rounded-full hover:bg-subtle text-textMuted hover:text-textPrimary transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
                  aria-label="Close reader"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body / Embedded PDF Viewer */}
            <div className="flex-1 bg-subtle/50 relative overflow-hidden flex flex-col">
              <iframe
                src={`${selectedPdf.pdfHref}#toolbar=1&navpanes=0`}
                className="w-full h-full border-0"
                title={selectedPdf.title}
              />
            </div>

            {/* Modal Footer Bar */}
            <div className="px-5 py-3 border-t border-border-subtle bg-surface text-center flex items-center justify-between text-xs text-textSecondary">
              <span className="font-mono">{selectedPdf.totalStats || 'Digital Scripture'}</span>
              <span>
                PDF preview not loading?{' '}
                <a
                  href={selectedPdf.linkHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent underline font-semibold"
                >
                  Click to open directly
                </a>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Extensibility & Contribution Note */}
      <div className="p-8 sm:p-10 rounded-3xl bg-subtle/50 border border-border-subtle text-center space-y-4 max-w-3xl mx-auto">
        <h3 className={`${fontClass} text-2xl font-bold text-textPrimary`}>
          {script === 'english' ? 'Preservation of Manuscripts & New Granthas' : transliterate('नये ग्रन्थ एवं पाण्डुलिपियों का संकलन', script)}
        </h3>
        <p className={`${fontClass} text-xs sm:text-sm text-textSecondary leading-relaxed`}>
          {script === 'english'
            ? 'The Gurukulam repository continues to expand. If you possess rare Vedic manuscripts, classical commentaries, or translations you wish to preserve digitally, connect with our scholarly council.'
            : transliterate('गुरुकुलम ग्रन्थागार निरंतर विस्तारित हो रहा है। यदि आपके पास कोई दुर्लभ वैदिक पाण्डुलिपि, टीका या अनुवाद है जिसे आप डिजिटल रूप में प्रकाशित करना चाहते हैं, तो हमारे शोध संकाय से सम्पर्क करें।', script)}
        </p>
        <div className="pt-2">
          <Link
            href="/contact"
            className={`inline-flex items-center space-x-2 px-6 py-2.5 rounded-full bg-accent text-on-accent text-xs sm:text-sm font-semibold hover:bg-accent-hover transition-colors shadow-subtle ${fontClass}`}
          >
            <span>{script === 'english' ? 'Contribute Manuscripts & Research' : transliterate('ग्रन्थ सहयोग हेतु सम्पर्क करें', script)}</span>
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
