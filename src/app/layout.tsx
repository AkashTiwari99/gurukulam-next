import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { ScriptProvider } from '@/context/ScriptContext';
import { WorkbenchProvider } from '@/context/WorkbenchContext';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { PwaRegister } from '@/components/pwa/PwaManager';
import '@/styles/globals.css';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

export const metadata: Metadata = {
  metadataBase: new URL('https://akashtiwari99.github.io/gurukulam-next'),
  title: 'Gurukulam | Reviving Ancient Vedic Wisdom & Scriptures',
  description:
    'Digital Vedic Gurukul platform featuring complete Valmiki Ramayana, Shlok Mala, authentic Sanskrit commentaries, and Vedic typing tools.',
  manifest: `${basePath}/manifest.webmanifest`,
  icons: {
    icon: `${basePath}/favicon.ico`,
    apple: `${basePath}/icons/icon-192.png`,
  },
  openGraph: {
    title: 'Gurukulam | Reviving Ancient Vedic Wisdom & Sanskrit Heritage',
    description:
      'Digital Vedic Gurukul platform featuring complete 24,000 verses of Valmiki Ramayana, Shlok Mala, and authentic Sanskrit commentaries.',
    type: 'website',
    locale: 'sa_IN',
    siteName: 'Gurukulam',
    images: [
      {
        url: `${basePath}/images/card4.jpg`,
        width: 1200,
        height: 630,
        alt: 'Gurukulam Vedic Heritage and Scriptures',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Gurukulam | Reviving Ancient Vedic Wisdom',
    description:
      'Digital Vedic Gurukul platform featuring complete Valmiki Ramayana, Shlok Mala, and authentic Sanskrit commentaries.',
    images: [`${basePath}/images/card4.jpg`],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="sa" suppressHydrationWarning>
      <head>
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Gurukulam" />
        <meta name="theme-color" content="#C25E00" />
        <link rel="apple-touch-icon" href={`${basePath}/icons/icon-192.png`} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Serif:ital,wght@0,400;0,600;0,700;1,400&family=Noto+Serif+Bengali:wght@400;600;700&family=Noto+Serif+Devanagari:wght@400;600;700&family=Noto+Serif+Gujarati:wght@400;600;700&family=Noto+Serif+Kannada:wght@400;600;700&family=Noto+Serif+Malayalam:wght@400;600;700&family=Noto+Serif+Telugu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        {/* Anti-FOUC Pre-hydration Theme & Font Size Script */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var stored = localStorage.getItem('theme');
                  var m = (stored === 'light' || stored === 'dark' || stored === 'bhojpatra' || stored === 'system') ? stored : 'system';
                  var isDark = m === 'dark' || (m === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
                  var t = m === 'bhojpatra' ? 'bhojpatra' : (isDark ? 'dark' : 'light');
                  var el = document.documentElement;
                  el.setAttribute('data-theme', t);
                  el.setAttribute('data-theme-mode', m);
                  el.style.colorScheme = t === 'dark' ? 'dark' : 'light';

                  var savedScale = localStorage.getItem('gurukulam_font_scale');
                  if (savedScale) {
                    var parsed = parseInt(savedScale, 10);
                    if (!isNaN(parsed)) {
                      var clamped = Math.max(80, Math.min(115, parsed));
                      el.style.fontSize = clamped + '%';
                      el.setAttribute('data-font-scale', clamped.toString());
                    }
                  }

                  var savedScript = localStorage.getItem('gurukulam_script');
                  if (savedScript) {
                    el.setAttribute('data-script', savedScript);
                    var langMap = { english: 'en', iast: 'en', telugu: 'te', kannada: 'kn', gujarati: 'gu', bengali: 'bn', malayalam: 'ml', devanagari: 'sa' };
                    if (langMap[savedScript]) {
                      el.setAttribute('lang', langMap[savedScript]);
                    }
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="bg-canvas text-textPrimary min-h-screen flex flex-col selection:bg-accent-soft selection:text-accent">
        <ThemeProvider attribute="data-theme" defaultTheme="system" themes={['light', 'dark', 'bhojpatra', 'system']} enableSystem>
          <ScriptProvider>
            <WorkbenchProvider>
              <PwaRegister />
              <Navbar />
              <main id="main-content" className="flex-1 w-full">
                {children}
              </main>
              <Footer />
            </WorkbenchProvider>
          </ScriptProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
