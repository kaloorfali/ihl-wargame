'use client';

import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import { AuthProvider } from '@/contexts/AuthContext';
import ClientOnly from '@/components/common/ClientOnly';

function AuthCallbackStatus({ message = 'Completing authentication...' }: { message?: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        <p className="text-gray-400 text-sm">{message}</p>
      </div>
    </div>
  );
}

// Dynamic import for AuthCallback (client-only, handles OAuth)
const AuthCallback = dynamic(() => import('@/components/AuthCallback'), {
  ssr: false,
  loading: () => <AuthCallbackStatus />,
});

export default function AuthCallbackPage() {
  return (
    <AuthProvider>
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
          </div>
        }
      >
        <ClientOnly fallback={<AuthCallbackStatus />}>
          <AuthCallback />
        </ClientOnly>
      </Suspense>
    </AuthProvider>
  );
}
