'use client';

import { createContext, useContext } from 'react';
import { setFetch } from '@zippyra/api-client';
import { createSession, errorMessage } from '@zippyra/auth';

export interface Staff {
  id: string;
  name: string;
  phone: string;
  role: 'MANAGER' | 'CASHIER' | 'STOCK_ASSOCIATE' | 'SECURITY';
  store_id: string;
  chain_id: string;
}

export const retailerSession = createSession<Staff>({
  tokenKey: 'retailer_access_token',
  userKey: 'retailer_staff',
  cookieName: 'staff_session',
  loginPath: '/login',
});

// The hooks in @zippyra/hooks send their requests as the signed-in staff member.
setFetch(retailerSession.fetch);

export const StaffContext = createContext<Staff | null>(null);

/** The signed-in staff member. Use it in pages inside the dashboard layout. */
export function useSignedInStaff(): Staff {
  const staff = useContext(StaffContext);
  if (!staff) throw new Error('useSignedInStaff needs the dashboard layout');
  return staff;
}

async function post(path: string, body: Record<string, string>) {
  const res = await fetch(`/v1/retailer-auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await errorMessage(res, 'Could not reach the login service'));
  return res.json();
}

async function signIn(path: string, phone: string, secret: Record<string, string>) {
  const { access_token, staff } = await post(path, { phone, ...secret, device_id: 'web' });
  retailerSession.save(access_token, { ...staff, phone });
}

export const sendLoginCode = (phone: string) => post('otp/send', { phone });
export const signInWithCode = (phone: string, otp: string) => signIn('otp/verify', phone, { otp });
export const signInWithPin = (phone: string, pin: string) => signIn('pin/login', phone, { pin });
