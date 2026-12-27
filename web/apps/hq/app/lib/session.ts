'use client';

import { useEffect, useState } from 'react';
import { createSession } from '@zippyra/auth';

export interface HqUser {
  id: string;
  chain_id: string;
  phone: string;
  name: string;
  role: 'OWNER' | 'FINANCE' | 'OPERATIONS';
}

export const hqSession = createSession<HqUser>({
  tokenKey: 'hq_access_token',
  userKey: 'hq_user',
  cookieName: 'hq_session',
  loginPath: '/login',
});

/** The signed-in user. Null until the page has loaded in the browser. */
export function useHqUser(): HqUser | null {
  const [user, setUser] = useState<HqUser | null>(null);
  useEffect(() => setUser(hqSession.user()), []);
  return user;
}
