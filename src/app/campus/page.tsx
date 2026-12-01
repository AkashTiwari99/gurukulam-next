import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Home,
  BookOpen,
  Utensils,
  Sun,
  Flame,
  Heart,
  MapPin,
  Car,
  Clock,
  ArrowRight,
  Camera,
  type LucideIcon,
} from 'lucide-react';
import { getAssetPath } from '@/lib/assets';

export const metadata: Metadata = {
  title: 'Campus & Sacred Environment | Gurukulam',
  description:
    'Experience the serene Vedic Gurukul campus nestled in natural harmony, featuring traditional Vastu architecture, Yajnashala, Granthalaya, and our complete daily Dinacharya schedule from 4:45 AM to 9:30 PM.',
};

interface FacilityItem {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
}

interface DinacharyaItem {
  readonly time: string;
  readonly title: string;
  readonly description: string;
}

const FACILITIES: readonly FacilityItem[] = [
  {
    icon: Home,
    title: 'Residential Quarters',
    subtitle: 'आश्रम आवास',
    description:
      'Simple, dignified living quarters designed for focus, inner stillness, and quiet contemplation. Each residence houses 4–6 Brahmacharis with shared study spaces, cultivating brotherhood, self-reliance, and sattvic discipline.',
  },
  {
    icon: Sun,
    title: 'Learning Halls (Shalas)',
    subtitle: 'विद्या मण्डपम्',
    description:
      'Traditional open-air Mandapams where students sit at the feet of Acharyas in the authentic Guru-Shishya Parampara. Built with natural daylight, cross-ventilation, and sacred Vastu proportions to sustain sharp cognitive vitality.',
  },
  {
    icon: Flame,
    title: 'Meditation & Yajnashala',
    subtitle: 'यज्ञशाला एवं ध्यान कक्ष',
    description:
      'Dedicated consecrated spaces for daily Pratah and Sayam Sandhya, Samidhadhana, Vedic Havans, and silent Dhyana. The unbroken resonance of Vedic mantras infuses the entire campus with profound serenity.',
  },
  {
    icon: Heart,
    title: 'Organic Herb Gardens',
    subtitle: 'औषध वन एवं वाटिका',
    description:
      'Lush gardens cultivated with sacred Tulsi, Bilva, Neem, Ashwagandha, and indigenous medicinal flora where students practice sustainable stewardship and learn practical Ayurvedic botany.',
  },
  {
    icon: Utensils,
    title: 'Sattvic Kitchen',
    subtitle: 'अन्नपूर्णा शाला',
    description:
      'Pure, freshly prepared sattvic meals cooked daily according to classical Ayurvedic dietary principles, using organic produce from our campus gardens and pure milk from our Gaushala.',
  },
  {
    icon: BookOpen,
    title: 'Ancient Library (Granthalaya)',
    subtitle: 'ग्रन्थालय एवं पाण्डुलिपि कक्ष',
    description:
      'A quiet scholarly sanctuary housing thousands of classical Sanskrit commentaries, palm-leaf manuscript facsimiles, critical editions of the Valmiki Ramayana and Mahabharata, and Indological research archives.',
  },
];

const DINACHARYA: readonly DinacharyaItem[] = [
  {
    time: '4:45 AM – 5:30 AM',
    title: 'Prabodhah, Shaucham & Snanam (प्रबोधः, शौच एवं स्नान)',
    description:
      'The day begins in the sacred stillness of Brahma Muhurta with Karadarshana (contemplating the palms), Bhoomi Vandana (seeking forgiveness from Mother Earth), and Pratah Smarana of the Divine and Acharyas. Students then attend to personal hygiene, Dantadhavana (oral cleansing), and a purifying bath accompanied by sacred river invocation mantras (Gange cha Yamune) to awaken both body and intellect.',
  },
  {
    time: '5:30 AM – 6:00 AM',
    title: 'Yoga & Pranayama (योगाभ्यास एवं प्राणायाम)',
    description:
      'A disciplined morning session in the open courtyard featuring Suryanamaskar, foundational Hatha Yoga asanas, and breath regulation practices such as Nadi Shodhana and Bhramari Pranayama. This builds physical endurance, aligns posture for long hours of seated study, and stabilizes the mind in sattvic clarity before Vedic rituals.',
  },
  {
    time: '6:00 AM – 7:00 AM',
    title: 'Pratah Sandhya & Agnikaryani (प्रातः सन्ध्या, समिदाधान एवं अग्निकार्याणि)',
    description:
      'Students gather at dawn for collective Pratah Sandhyavandanam, Achamana, Pranayama, Arghya offering to the rising Sun, and focused Gayatri Mantra japa. This is followed by morning Samidhadhana (offering consecrated samidha sticks into the sacred fire), invoking Medha (sharp intellect), Tejas (vitality), and a spirit of selfless discipline.',
  },
  {
    time: '7:00 AM – 8:00 AM',
    title: 'Devapuja (देवपूजा)',
    description:
      'Reverent morning worship of the presiding deities in the Gurukul shrine using authentic Vedic mantras and traditional Shodashopachara or Panchopachara offerings. Students participate in collective Purusha Sukta, Sri Sukta, and Stotra recitation, culminating in Mangala Arati to cultivate Bhakti (devotion), humility, and gratitude.',
  },
  {
    time: '8:00 AM – 8:30 AM',
    title: 'Pratarashah (प्रातराशः / प्रातः उपहारः)',
    description:
      'A freshly prepared, wholesome sattvic breakfast—such as sprouted grains, seasonal fruits, or warm traditional preparations—served in the dining hall. Preceded by the Bhojana Mantra and eaten mindfully without waste, it provides steady, clean energy for the intensive morning Veda Patha.',
  },
  {
    time: '8:30 AM – 10:00 AM',
    title: 'Morning Veda Patha (प्रातःकालीन वेदपाठः)',
    description:
      'The primary, Acharya-led Vedic recitation session conducted in the traditional Guru-Shishya oral lineage (Shruti Parampara). Students practice Santha (word-by-word repetition) with strict attention to Swara (udatta, anudatta, svarita intonations), Matra (syllable duration), and Shiksha (Vedic phonetics) for flawless memorization.',
  },
  {
    time: '10:00 AM – 10:15 AM',
    title: 'Kshiraprashanam (क्षीरप्राशनम्)',
    description:
      'A brief, restorative mid-morning nourishment break where students are served warm, pure sattvic milk (Kshira) from the Gurukul Gaushala. This traditional pause refreshes vocal cords strained from chanting and sustains mental alertness for the next academic block.',
  },
  {
    time: '10:15 AM – 11:30 AM',
    title: 'Veda Patha & Svadhyaya (वेदपाठः एवं स्वाध्यायः)',
    description:
      'Continuation of morning Vedic lessons paired with structured Svadhyaya (independent revision). Students consolidate newly learned Anuvakas and Suktas, cross-check pronunciation with senior peers, and commit foundational Sutras and Subhashitas to long-term memory.',
  },
  {
    time: '11:30 AM – 12:00 PM',
    title: 'Madhyahna Sandhya (मध्याह्नसन्ध्या)',
    description:
      'Midday Sandhyavandanam performed at the solar zenith, featuring Mitra-Upasthana, Gayatri japa, and brief contemplative silence. This sacred pause anchors the middle of the day in spiritual awareness before taking the midday meal.',
  },
  {
    time: '12:00 PM – 1:00 PM',
    title: 'Madhyahna Bhojanam & Vishrama (मध्याह्नभोजनम् एवं विश्रामः)',
    description:
      'A balanced, nutritious Ayurvedic lunch served in the Annapurna hall while seated on the floor in Pangat, preceded by Anna-Sukta or Brahmarpanam and eaten in peaceful silence. Afterward, students take a brief restorative pause (Vamakukshi) to aid digestion and recharge for afternoon studies.',
  },
  {
    time: '1:00 PM – 4:00 PM',
    title: 'Afternoon Veda Patha & Shastra Adhyayana (अपराह्ण वेदपाठः एवं शास्त्राध्ययनम्)',
    description:
      'An extended afternoon academic session combining Veda Patha revision with structured study of Vedangas and Shastras—including Paninian grammar (Ashtadhyayi), Nirukta, Chandas, Darshanas, and Itihasa (Ramayana and Mahabharata). Interactive Q&A and Shastrartha exercises sharpen analytical reasoning and scriptural comprehension.',
  },
  {
    time: '4:00 PM – 4:30 PM',
    title: 'Alpaharah (अल्पाहारः / सायं उपहारः)',
    description:
      'A light, wholesome afternoon refreshment—such as roasted grains, seasonal fruit, or herbal infusion—designed to replenish physical energy without causing lethargy ahead of evening sports and duties.',
  },
  {
    time: '4:30 PM – 5:30 PM',
    title: 'Krida & Vyayama (क्रीडा एवं व्यायामः)',
    description:
      'Energetic outdoor recreation and physical conditioning on the Gurukul grounds, featuring traditional Indian sports (such as Kabaddi, Kho-Kho, Mallakhamb, or Archery) alongside bodyweight exercises. This fosters physical strength, agility, camaraderie, and a healthy balance between intellectual and bodily rigor.',
  },
  {
    time: '5:30 PM – 6:30 PM',
    title: 'Sayam Sandhya & Samidhadhana (सायंसन्ध्या एवं समिदाधान)',
    description:
      'Students wash up at dusk, change into fresh traditional attire, and assemble for evening Sandhyavandanam and sunset Samidhadhana. Offering oblations into the consecrated fire at the twilight junction transitions the mind from outward activity to inward stillness.',
  },
  {
    time: '6:30 PM – 7:30 PM',
    title: 'Sayam Puja & Arati (सायंपूजा एवं आरती)',
    description:
      'Evening temple worship beginning with Deepa Prajvalana (lighting of earthen lamps), followed by collective chanting of Vishnu Sahasranama, Shiva Stotras, Devi Mahatmyam, or Shanti Mantras. The hour concludes with Sandhya Arati and devotional singing (Bhajans).',
  },
  {
    time: '7:30 PM – 8:30 PM',
    title: 'Samskrita Kaksha (संस्कृत कक्षा)',
    description:
      'A dedicated evening Sanskrit language session emphasizing fluent spoken Samskritam (Sambhashanam), practical grammar drills, Vakya-rachana (sentence construction), and appreciation of classical Kavya and Subhashitas so Sanskrit becomes a living medium of thought.',
  },
  {
    time: '8:30 PM – 9:30 PM',
    title: 'Ratribhojanam & Punarchintanam (रात्रिभोजनम् एवं पुनश्चिन्तनम्)',
    description:
      'An early, light, and easily digestible sattvic dinner (such as khichdi, dal, vegetables, and warm milk) to promote sound digestion and restful sleep. Afterward, students spend quiet time in Punarchintanam—reviewing the day’s lessons, journaling reflections, and arranging their books and attire for the next morning.',
  },
  {
    time: '9:30 PM – 4:45 AM',
    title: 'Nidra (निद्रा एवं शान्ति)',
    description:
      'The day concludes with bedtime prayers (Shayana Mantra), complete silence (Mauna), and lights out. Timely, deep, and uninterrupted sleep restores physical and cognitive vitality, ensuring students rise naturally and refreshed at Brahma Muhurta.',
  },
];

export default function CampusPage() {
  return (
    <div className="min-h-screen bg-canvas py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-20">
        {/* Hero Section */}
        <header className="text-center space-y-4 max-w-3xl mx-auto">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-accent-soft text-accent">
            गुरुकुल परिसर • Sacred Environment
          </span>
          <h1 className="font-devanagari text-4xl sm:text-5xl font-bold text-textPrimary tracking-tight">
            Our Sacred Learning Space
          </h1>
          <p className="text-base sm:text-lg text-textSecondary leading-relaxed">
            A serene sanctuary where nature, ancient Vedic Vastu architecture, and
            traditional Gurukul discipline converge to nurture noble minds.
          </p>
        </header>

        {/* Feature Split Box with Real Photography */}
        <section
          aria-labelledby="vastu-harmony-heading"
          className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center p-8 sm:p-12 rounded-3xl bg-surface border border-border-subtle shadow-subtle"
        >
          <div className="space-y-6">
            <span className="text-xs font-bold uppercase tracking-wider text-accent font-mono">
              Vastu &amp; Natural Harmony
            </span>
            <h2
              id="vastu-harmony-heading"
              className="font-devanagari text-3xl font-bold text-textPrimary leading-snug"
            >
              प्राकृतिक एवं शान्त वातावरण
            </h2>
            <p className="text-sm sm:text-base text-textSecondary leading-relaxed">
              Designed according to classical Indian Vastu Shastra, our Gurukul
              campus fosters deep meditative focus and undisturbed scholarship.
              Surrounded by native medicinal flora, open-air Mandapams, and sacred
              Yajnashalas, students experience a lifestyle untouched by the chaotic
              noise of urban life.
            </p>
            <p className="text-sm sm:text-base text-textSecondary leading-relaxed">
              Every building is oriented to capture natural daylight and morning
              breezes, creating an organic environment where learning feels natural
              and uplifting.
            </p>
            <div className="pt-2">
              <Link
                href="/gallery"
                className="inline-flex items-center space-x-2 text-sm font-semibold text-accent hover:text-accent-hover transition-colors"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>Explore Campus Photo Gallery</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <figure className="rounded-2xl overflow-hidden border border-border-subtle bg-subtle aspect-[4/3] shadow-md relative group">
            <img
              src={getAssetPath('/images/fire_2_opt.webp')}
              alt="Daily morning Agnihotra ceremony in the consecrated Gurukulam Yajnashala"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              loading="lazy"
            />
            <figcaption className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent flex items-end p-6">
              <span className="text-white text-xs font-medium">
                Daily morning Agnihotra in the consecrated campus Yajnashala
              </span>
            </figcaption>
          </figure>
        </section>

        {/* Campus Facilities (Full 6 Grid) */}
        <section aria-labelledby="facilities-heading" className="space-y-8">
          <div className="text-center space-y-2">
            <h2
              id="facilities-heading"
              className="font-devanagari text-3xl font-bold text-textPrimary"
            >
              परिसर की प्रमुख सुविधाएं (Our Facilities)
            </h2>
            <p className="text-sm text-textSecondary max-w-xl mx-auto">
              Every facility on campus is purposefully created to support authentic
              Vedic scholarship, mental clarity, and sattvic living.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FACILITIES.map((facility) => {
              const IconComponent = facility.icon;
              return (
                <article
                  key={facility.title}
                  className="p-8 rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle hover:shadow-elevated transition-all flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent flex items-center justify-center">
                      <IconComponent className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <div>
                      <span className="text-[11px] font-devanagari text-accent font-semibold block">
                        {facility.subtitle}
                      </span>
                      <h3 className="font-bold text-lg text-textPrimary mt-0.5">
                        {facility.title}
                      </h3>
                    </div>
                    <p className="text-xs sm:text-sm text-textSecondary leading-relaxed">
                      {facility.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Life at Gurukulam — Daily Gurukul Dinacharya */}
        <section
          aria-labelledby="dinacharya-heading"
          className="p-8 sm:p-12 rounded-3xl bg-surface border border-border-subtle shadow-subtle space-y-10"
        >
          <div className="text-center space-y-3 max-w-2xl mx-auto">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-accent-soft text-accent">
              दिनचर्या • Daily Rhythm (4:45 AM – 9:30 PM)
            </span>
            <h2
              id="dinacharya-heading"
              className="font-devanagari text-3xl font-bold text-textPrimary"
            >
              Life at Gurukulam (दैनिक दिनचर्या)
            </h2>
            <p className="text-sm text-textSecondary leading-relaxed">
              A structured, time-tested daily rhythm aligning human biological
              cycles with nature—balancing Vedic recitation, Shastra study,
              Devapuja, physical vigor, and contemplative stillness.
            </p>
          </div>

          {/* Chronological Timeline List */}
          <ol className="relative border-l-2 border-accent/30 ml-4 sm:ml-8 space-y-8 pl-6 sm:pl-8">
            {DINACHARYA.map((step) => (
              <li key={step.time} className="relative group">
                {/* Decorative timeline marker */}
                <span
                  aria-hidden="true"
                  className="absolute -left-[31px] sm:-left-[39px] top-1.5 w-4 h-4 rounded-full bg-accent border-4 border-surface shadow-sm group-hover:scale-125 transition-transform"
                />

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <time className="px-2.5 py-0.5 rounded-md bg-accent-soft text-accent text-xs font-mono font-bold whitespace-nowrap">
                      {step.time}
                    </time>
                    <h3 className="font-devanagari text-base sm:text-lg font-bold text-textPrimary">
                      {step.title}
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-textSecondary leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Finding Us & Campus Visits */}
        <section
          aria-labelledby="visiting-heading"
          className="p-8 sm:p-10 rounded-3xl bg-subtle/50 border border-border-subtle space-y-6"
        >
          <div className="space-y-2">
            <h2
              id="visiting-heading"
              className="font-devanagari text-2xl font-bold text-textPrimary"
            >
              Visiting the Campus (परिसर दर्शन)
            </h2>
            <p className="text-sm text-textSecondary max-w-2xl leading-relaxed">
              We warmly welcome sincere seekers, prospective students, and scholars.
              Please notify us prior to your arrival so that arrangements for
              boarding and personal guidance can be prepared.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
            <div className="p-5 rounded-2xl bg-surface border border-border-subtle space-y-2">
              <MapPin className="w-5 h-5 text-accent" aria-hidden="true" />
              <h3 className="font-bold text-sm text-textPrimary">Address</h3>
              <p className="text-xs text-textSecondary leading-relaxed">
                Gurukulam Ashram, Himalayan Foothills, Rishikesh-Haridwar Highway,
                Uttarakhand, India.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-surface border border-border-subtle space-y-2">
              <Car className="w-5 h-5 text-accent" aria-hidden="true" />
              <h3 className="font-bold text-sm text-textPrimary">Getting Here</h3>
              <p className="text-xs text-textSecondary leading-relaxed">
                Easily accessible via Dehradun Jolly Grant Airport (40 km) or
                Haridwar Junction Railway Station (25 km).
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-surface border border-border-subtle space-y-2">
              <Clock className="w-5 h-5 text-accent" aria-hidden="true" />
              <h3 className="font-bold text-sm text-textPrimary">
                Visiting Hours
              </h3>
              <p className="text-xs text-textSecondary leading-relaxed">
                Monday to Saturday: 9:00 AM – 5:00 PM. Sunday: Open for public
                Satsang &amp; Yajnas.
              </p>
            </div>
          </div>

          <div className="pt-2 text-center">
            <Link
              href="/contact"
              className="inline-flex items-center space-x-2 px-6 py-3 rounded-full bg-accent text-on-accent text-sm font-semibold hover:bg-accent-hover transition-colors shadow-subtle"
            >
              <span>Schedule a Campus Visit</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
