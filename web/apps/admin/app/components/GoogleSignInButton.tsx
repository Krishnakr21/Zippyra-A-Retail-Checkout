'use client';

import React, { useEffect, useRef, useState } from 'react';

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}

const googleIdentity = () => (window as any).google?.accounts?.id as GoogleIdentity | undefined;

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (googleIdentity()) return resolve();
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_URL}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('blocked')));
  });
}

/** Google's own button. Gives back an ID token that admin-auth-service checks. */
export function GoogleSignInButton({ onToken }: { onToken: (idToken: string) => void }) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID;
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef(onToken);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    latest.current = onToken;
  });

  useEffect(() => {
    if (!clientId) return;
    let active = true;
    loadScript()
      .then(() => {
        if (!active || !container.current) return;
        googleIdentity()?.initialize({ client_id: clientId, callback: (r) => latest.current(r.credential) });
        googleIdentity()?.renderButton(container.current, { theme: 'filled_blue', size: 'large', width: 320 });
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [clientId]);

  if (!clientId || failed) {
    return (
      <p role="status" style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', textAlign: 'center' }}>
        {failed
          ? 'Google sign-in could not load. Check your connection and reload the page.'
          : 'Google sign-in is not set up. Set NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID and rebuild.'}
      </p>
    );
  }
  return <div ref={container} data-testid="google-sign-in" style={{ display: 'flex', justifyContent: 'center', minHeight: 44 }} />;
}
