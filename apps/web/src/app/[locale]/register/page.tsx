import { notFound } from 'next/navigation';
import { AuthForm } from '@/components/auth-form';

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale !== 'en' && locale !== 'fa') notFound();
  return <AuthForm locale={locale} mode="register" />;
}
