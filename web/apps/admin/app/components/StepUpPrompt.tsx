'use client';

import { useEffect, useRef } from 'react';
import { useStepUp } from '../hooks/useStepUp';
import { adminSession } from '../lib/session';

/** Asks for an authenticator code when a service requires one, then the request is sent again. */
export function StepUpPrompt() {
  const { openStepUpModal, StepUpModalComponent } = useStepUp();
  const open = useRef(openStepUpModal);

  useEffect(() => {
    open.current = openStepUpModal;
  });

  useEffect(() => {
    adminSession.onStepUp(
      () => new Promise((resolve) => open.current(() => resolve(true), () => resolve(false)))
    );
    return () => adminSession.onStepUp(null);
  }, []);

  return <StepUpModalComponent />;
}
