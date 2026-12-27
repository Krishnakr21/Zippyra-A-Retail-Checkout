'use client';

import React, { useEffect } from 'react';
import * as ReactDOM from 'react-dom';

export function AxeCoreDevInit() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
      import('@axe-core/react')
        .then((axe) => {
          axe.default(React, ReactDOM, 1000);
        })
        .catch(() => {
          // Dev logging fallback
        });
    }
  }, []);

  return null;
}
