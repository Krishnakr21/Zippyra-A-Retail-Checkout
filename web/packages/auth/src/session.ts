import { parseJwt } from './jwt';

export interface SessionConfig {
  tokenKey: string;
  userKey: string;
  /** Marker cookie the app's middleware looks for. It never holds the token. */
  cookieName: string;
  loginPath: string;
}

/** Confirms the user again and saves a fresh token. Resolves to false if they cancel. */
export type StepUpHandler = () => Promise<boolean>;

const isBrowser = () => typeof window !== 'undefined';

async function needsStepUp(res: Response): Promise<boolean> {
  if (res.status !== 403) return false;
  const body = await res.clone().json().catch(() => null);
  return (body?.error?.code ?? body?.code) === 'STEP_UP_REQUIRED';
}

/** Keeps the token a login service issued and sends it with every request. */
export function createSession<User>({ tokenKey, userKey, cookieName, loginPath }: SessionConfig) {
  let stepUp: StepUpHandler | null = null;
  let stepUpInProgress: Promise<boolean> | null = null;

  const token = () => (isBrowser() ? localStorage.getItem(tokenKey) : null);

  const user = (): User | null => {
    if (!isBrowser()) return null;
    try {
      return JSON.parse(localStorage.getItem(userKey) || 'null');
    } catch {
      return null;
    }
  };

  const setCookie = (value: string, maxAge: number) => {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${cookieName}=${value}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
  };

  /** Replaces the token. The cookie ends when the token does. */
  const setToken = (value: string) => {
    localStorage.setItem(tokenKey, value);
    const expiresAt = Number(parseJwt(value)?.exp) || 0;
    setCookie('1', Math.max(0, Math.floor(expiresAt - Date.now() / 1000)));
  };

  const save = (value: string, signedInUser: User) => {
    localStorage.setItem(userKey, JSON.stringify(signedInUser));
    setToken(value);
  };

  const clear = () => {
    localStorage.removeItem(tokenKey);
    localStorage.removeItem(userKey);
    setCookie('', 0);
  };

  const send = (input: string, init: RequestInit) => {
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, name) => {
      headers[name] = value;
    });
    const current = token();
    if (current) headers.Authorization = `Bearer ${current}`;
    return fetch(input, { ...init, headers });
  };

  // Requests that fail together share one prompt.
  const askStepUp = (handler: StepUpHandler) => {
    stepUpInProgress ??= handler().finally(() => {
      stepUpInProgress = null;
    });
    return stepUpInProgress;
  };

  /** Like fetch, but signed in. An expired session returns to the login page. */
  const sessionFetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    let res = await send(input, init);
    if (stepUp && (await needsStepUp(res)) && (await askStepUp(stepUp))) {
      res = await send(input, init);
    }
    if (res.status === 401) {
      clear();
      window.location.assign(loginPath);
    }
    return res;
  };

  const onStepUp = (handler: StepUpHandler | null) => {
    stepUp = handler;
  };

  return { token, user, save, setToken, clear, fetch: sessionFetch, onStepUp };
}

/** Reads a service's error message, whatever shape the service uses. */
export async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null);
  return body?.error?.message || body?.message || (typeof body?.error === 'string' ? body.error : '') || fallback;
}
