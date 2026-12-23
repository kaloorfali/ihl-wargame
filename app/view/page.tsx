'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import { AppProviders } from '@/contexts';
import ClientOnly from '@/components/common/ClientOnly';

function ViewStatus({ message = 'Connecting to presentation...' }: { message?: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        <p className="text-gray-400 text-sm">{message}</p>
      </div>
    </div>
  );
}

// Dynamic import for AudienceView (heavy, client-only)
const AudienceView = dynamic(() => import('@/components/AudienceView'), {
  ssr: false,
  loading: () => <ViewStatus />,
});

function ViewContent() {
  const searchParams = useSearchParams();
  const channelCode = searchParams.get('channel');

  if (!channelCode) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
        <div className="max-w-sm text-center">
          <h1 className="text-2xl font-bold text-white mb-4">
            No Channel Code Provided
          </h1>
          <p className="text-gray-400 mb-6">
            Please use a valid presentation link with a channel code.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
          >
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AppProviders>
      <ClientOnly fallback={<ViewStatus />}>
        <AudienceView channelCode={channelCode} />
      </ClientOnly>
    </AppProviders>
  );
}

export default function ViewPage() {
  return (
    <>
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
          </div>
        }
      >
        <ViewContent />
      </Suspense>
    </>
  );
}
