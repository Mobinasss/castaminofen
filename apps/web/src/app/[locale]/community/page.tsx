import type { Metadata } from 'next';
import { CommunityFeed } from '@/components/community-feed';
import { PageSectionSlot } from '@/components/page-section-slot';
export const metadata: Metadata = { title: 'Community | Castaminofen', description: 'Listen, share and discuss podcasts with the Castaminofen community.' };
export default async function CommunityPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const loc = locale === 'fa' ? 'fa' : 'en';
  return <><PageSectionSlot locale={loc} pageKey="community" slot="top" /><CommunityFeed locale={loc} /><PageSectionSlot locale={loc} pageKey="community" slot="bottom" /></>;
}
