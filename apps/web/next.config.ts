import dotenv from 'dotenv';
import { resolve } from 'node:path';
dotenv.config({ path: resolve(process.cwd(), '../../.env') });
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');
const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ['@castaminofen/ui'],
  images: {
    deviceSizes: [640, 750, 828, 1080, 1200, 1400, 1920],
    remotePatterns: [
      { protocol: 'https', hostname: 'assets.pippa.io' },
      { protocol: 'https', hostname: 'img.transistorcdn.com' }
    ]
  },
  async headers() {
    const production = process.env.NODE_ENV === 'production';
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ...(production ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : [])
      ]
    }];
  }
};
export default withNextIntl(nextConfig);
