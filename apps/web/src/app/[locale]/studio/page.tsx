import { CreatorStudio } from '@/components/creator-studio';

export default async function CreatorStudioPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <CreatorStudio locale={locale === 'fa' ? 'fa' : 'en'} />;
}
