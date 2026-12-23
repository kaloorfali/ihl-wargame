'use client';

import { useEffect, useState } from 'react';
import { Monitor, X } from 'lucide-react';

const DISMISS_KEY = 'ihl-mobile-warning-dismissed';
const BREAKPOINT_PX = 1024;

export function MobileWarningBanner() {
  const [isNarrow, setIsNarrow] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const stored = window.localStorage.getItem(DISMISS_KEY);
    setDismissed(stored === '1');

    const mql = window.matchMedia(`(max-width: ${BREAKPOINT_PX - 1}px)`);
    const update = () => setIsNarrow(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);

  if (!isNarrow || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DISMISS_KEY, '1');
    }
  };

  return (
    <div
      role="alert"
      className="fixed inset-x-0 top-0 z-[10000] flex items-start gap-3 border-b border-amber-500/30 bg-amber-500/95 px-4 py-3 text-sm text-amber-950 shadow-lg backdrop-blur-sm"
    >
      <Monitor className="mt-0.5 h-5 w-5 flex-shrink-0" aria-hidden="true" />
      <div className="flex-1">
        <p className="font-semibold">Best viewed on desktop</p>
        <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
          The IHL Wargame editor uses precise pointer interactions and a wide
          map canvas. Some tools may be hard to use on a phone or small
          tablet. For the full experience, switch to a laptop or desktop.
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss mobile warning"
        className="flex-shrink-0 rounded-md p-1 text-amber-900 transition hover:bg-amber-600/30"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
