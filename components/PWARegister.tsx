'use client';

import { useEffect } from 'react';

export function PWARegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let intervalId: any = null;
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        intervalId = setInterval(() => {
          reg.update().catch(() => {});
        }, 5 * 60 * 1000);
      })
      .catch((err) => console.warn('ServiceWorker registration failed:', err));

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, []);

  return null;
}
