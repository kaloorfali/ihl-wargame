'use client';

import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import { AppProviders } from '@/contexts';
import ClientOnly from '@/components/common/ClientOnly';

function SandboxStatus() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        <p className="text-gray-400 text-sm">Opening the sandbox...</p>
      </div>
    </div>
  );
}

// Client-only: it relies on MapLibre maps and browser APIs.
const App = dynamic(() => import('@/App'), {
  ssr: false,
  loading: () => <SandboxStatus />,
});

export default function SandboxPage() {
  return (
    <AppProviders>
      <ClientOnly fallback={<SandboxStatus />}>
        <App />
      </ClientOnly>
    </AppProviders>
  );
}
