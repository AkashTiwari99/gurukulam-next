import { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

  return {
    name: 'Gurukulam | Vedic Scriptures & Sanskrit Heritage',
    short_name: 'Gurukulam',
    description:
      'Digital Vedic Gurukul featuring complete Valmiki Ramayana (24,000 verses), 8-script transliteration, Shlok Mala audio, and Vedic Unicode keyboard.',
    start_url: `${basePath}/`,
    scope: `${basePath}/`,
    id: `${basePath}/`,
    display: 'standalone',
    background_color: '#FAFAF7',
    theme_color: '#C25E00',
    orientation: 'any',
    lang: 'sa',
    dir: 'ltr',
    categories: ['education', 'books', 'reference'],
    icons: [
      {
        src: `${basePath}/icons/icon-192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${basePath}/icons/icon-maskable-192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: `${basePath}/icons/icon-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${basePath}/icons/icon-maskable-512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: `${basePath}/icons/apple-touch-icon.png`,
        sizes: '180x180',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
