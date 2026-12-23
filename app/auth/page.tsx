'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import { AuthProvider } from '@/contexts/AuthContext';
import { DEFAULT_POST_AUTH_REDIRECT, sanitizePostAuthRedirectPath } from '@/utils/authFlow';
import { useAuth } from '@/contexts';
import ClientOnly from '@/components/common/ClientOnly';

const AUTH_STATUS_MESSAGE = 'Preparing authentication...';

const AuthPage = dynamic(() => import('@/components/AuthPage'), {
  ssr: false,
  loading: () => <AuthRouteStatus message={AUTH_STATUS_MESSAGE} />,
});

function AuthRouteStatus({ message }: { message: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        <p className="text-gray-400 text-sm">{message}</p>
      </div>
    </div>
  );
}

function AuthPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading, isEmailVerified } = useAuth();
  // Later requests set `loading` too. The form must stay then: it holds what was typed and
  // the "check your email" message.
  const [isReady, setIsReady] = useState(!loading);
  if (!loading && !isReady) setIsReady(true);
  const nextPath = sanitizePostAuthRedirectPath(
    searchParams.get('next') || DEFAULT_POST_AUTH_REDIRECT
  );

  useEffect(() => {
    if (loading || !user) {
      return;
    }

    if (isEmailVerified) {
      router.replace(nextPath);
      return;
    }

    router.replace(`/auth/verify?next=${encodeURIComponent(nextPath)}`);
  }, [isEmailVerified, loading, nextPath, router, user]);

  if (!isReady || user) {
    return <AuthRouteStatus message={AUTH_STATUS_MESSAGE} />;
  }

  return (
    <ClientOnly fallback={<AuthRouteStatus message={AUTH_STATUS_MESSAGE} />}>
      <AuthPage redirectPath={nextPath} />
    </ClientOnly>
  );
}

export default function AuthRoutePage() {
  return (
    <AuthProvider>
      <Suspense
        fallback={<AuthRouteStatus message={AUTH_STATUS_MESSAGE} />}
      >
        <AuthPageContent />
      </Suspense>
    </AuthProvider>
  );
}
