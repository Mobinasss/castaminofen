'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useEffect, useState } from 'react';
import { login, register } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { useTranslations } from 'next-intl';

type Props = { locale: 'en' | 'fa'; mode: 'login' | 'register' };

const copy = {
  en: {
    accountLabel: 'CASTAMINOFEN ACCOUNT', loginTitle: 'Welcome back', registerTitle: 'Create your account',
    loginText: 'Your next great listen is waiting.', registerText: 'A home for the voices and ideas you love.',
    name: 'Display name', email: 'Email address', password: 'Password',
    login: 'Sign in', register: 'Create account', loading: 'Please wait…',
    noAccount: 'New to Castaminofen?', hasAccount: 'Already have an account?',
    create: 'Create an account', signIn: 'Sign in', passwordHint: 'At least 12 characters',
    genericError: 'Something went wrong. Please try again.', nameError: 'Enter at least 2 characters.', emailError: 'Enter a valid email address.', passwordError: 'Use a password with at least 12 characters.', passwordRequired: 'Enter your password.'
  },
  fa: {
    accountLabel: 'حساب کستامینوفن', loginTitle: 'خوش برگشتی', registerTitle: 'ساخت حساب کاربری',
    loginText: 'شنیدن تجربه بعدی‌ات از همین‌جا شروع می‌شود.', registerText: 'خانه‌ای برای صداها و ایده‌هایی که دوست داری.',
    name: 'نام نمایشی', email: 'نشانی ایمیل', password: 'گذرواژه',
    login: 'ورود به حساب', register: 'ساخت حساب', loading: 'لطفاً صبر کنید…',
    noAccount: 'تازه به کستامینوفن آمده‌ای؟', hasAccount: 'قبلاً حساب ساخته‌ای؟',
    create: 'ساخت حساب', signIn: 'ورود', passwordHint: 'حداقل ۱۲ نویسه',
    genericError: 'مشکلی پیش آمد. دوباره تلاش کنید.', nameError: 'حداقل ۲ نویسه وارد کنید.', emailError: 'یک ایمیل معتبر وارد کنید.', passwordError: 'گذرواژه باید حداقل ۱۲ نویسه داشته باشد.', passwordRequired: 'گذرواژه را وارد کنید.'
  }
} as const;

export function AuthForm({ locale, mode }: Props) {
  const tx = useTranslations('authForm');
  const t = copy[locale];
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const initialized = useAuthStore((state) => state.initialized);
  const currentUser = useAuthStore((state) => state.user);
  useEffect(() => { const invite = new URLSearchParams(window.location.hash.slice(1)).get('invite'); if (invite) setInviteToken(invite); }, []);
  useEffect(() => { if (initialized && currentUser) { const invite = inviteToken || new URLSearchParams(window.location.hash.slice(1)).get('invite'); router.replace(invite ? `/${locale}/groups#invite=${encodeURIComponent(invite)}` : `/${locale}`); } }, [currentUser, initialized, inviteToken, locale, router]);
  const isRegister = mode === 'register';
  const schema = z.object({
    displayName: isRegister ? z.string().trim().min(2).max(80) : z.string().optional(),
    email: z.string().trim().email().max(320),
    password: z.string().min(isRegister ? 12 : 1).max(128)
  });
  type FormValues = z.infer<typeof schema>;
  const { register: bind, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema), defaultValues: { displayName: '', email: '', password: '' }
  });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      if (isRegister) await register(values.email, values.password, values.displayName ?? '', locale);
      else await login(values.email, values.password);
      const invite = inviteToken || new URLSearchParams(window.location.hash.slice(1)).get('invite');
      router.replace(invite ? `/${locale}/groups#invite=${encodeURIComponent(invite)}` : `/${locale}`);
      router.refresh();
    } catch (error) {
      setServerError(error instanceof Error ? error.message : t.genericError);
    }
  };

  return <main className="auth-page">
    <div className="auth-orbit auth-orbit-one" aria-hidden="true" />
    <div className="auth-orbit auth-orbit-two" aria-hidden="true" />
    <section className="auth-card" aria-labelledby="auth-title">
      <Link href={`/${locale}`} className="auth-brand" aria-label="Castaminofen home">
        <Image src="/brand/mobile-logo.png" alt="Castaminofen" width={160} height={160} priority />
        {locale === 'fa' && <span className="auth-brand-fa">کستامینوفن</span>}
      </Link>
      <div className="auth-heading">
        <span className="auth-eyebrow"><span />{t.accountLabel}</span>
        <h1 id="auth-title">{isRegister ? t.registerTitle : t.loginTitle}</h1>
        <p>{isRegister ? t.registerText : t.loginText}</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        {isRegister && <label className="auth-field"><span>{t.name}</span><input autoComplete="name" maxLength={80} required {...bind('displayName')} aria-invalid={Boolean(errors.displayName)} />{errors.displayName && <small>{t.nameError}</small>}</label>}
        <label className="auth-field"><span>{t.email}</span><input type="email" autoComplete="email" inputMode="email" maxLength={320} required {...bind('email')} aria-invalid={Boolean(errors.email)} />{errors.email && <small>{t.emailError}</small>}</label>
        <label className="auth-field"><span>{t.password}</span><input type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={isRegister ? 12 : 1} maxLength={128} required {...bind('password')} aria-invalid={Boolean(errors.password)} />{isRegister && <small className="auth-hint">{t.passwordHint}</small>}{errors.password && <small>{isRegister ? t.passwordError : t.passwordRequired}</small>}</label>
        {serverError && <p className="auth-error" role="alert">{serverError}</p>}
        <button className="auth-submit" type="submit" disabled={isSubmitting || !initialized}>{!initialized || isSubmitting ? t.loading : isRegister ? t.register : t.login}<span aria-hidden="true">↗</span></button>
      </form>
      <p className="auth-switch">{isRegister ? t.hasAccount : t.noAccount} <Link href={`/${locale}/${isRegister ? 'login' : 'register'}${inviteToken ? `#invite=${encodeURIComponent(inviteToken)}` : ''}`}>{isRegister ? t.signIn : t.create}</Link></p>
      <div className="auth-foot"><Image src="/brand/mascot.png" alt="" width={36} height={36} /> <span>{tx('storiesSoundBetterTogether')}</span></div>
    </section>
  </main>;
}
