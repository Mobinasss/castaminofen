'use client';

import { useEffect } from 'react';
import { restoreSession } from '@/lib/auth-api';

export function AuthSessionBootstrap() {
  useEffect(() => { void restoreSession(); }, []);
  return null;
}
