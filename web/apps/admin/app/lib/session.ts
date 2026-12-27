import { setFetch } from '@zippyra/api-client';
import { createSession } from '@zippyra/auth';

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'PLATFORM_ADMIN' | 'SUPPORT';
}

export const adminSession = createSession<AdminUser>({
  tokenKey: 'admin_token',
  userKey: 'admin_user',
  cookieName: 'admin_session',
  loginPath: '/login',
});

// Shared hooks such as useSystemOps send their requests signed in too.
setFetch(adminSession.fetch);
