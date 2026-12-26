import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/en', scope: '/', name: 'Castaminofen', short_name: 'Castaminofen', description: 'Discover, create, and share podcasts.',
    start_url: '/en', display: 'standalone', background_color: '#060814', theme_color: '#060814',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }
    ]
  };
}
