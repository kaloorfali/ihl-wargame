'use client';

import dynamic from 'next/dynamic';
import { Suspense, useEffect, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AuthProvider, SandboxProviders, useAuth } from '@/contexts';
import { sanitizePostAuthRedirectPath } from '@/utils/authFlow';
import { MobileWarningBanner } from '@/components/MobileWarningBanner';
import ClientOnly from '@/components/common/ClientOnly';

const SANDBOX_STATUS_MESSAGE = 'Checking sandbox access...';

// Dynamic import for the main App component (heavy, client-only)
// Uses ssr: false because it relies on MapLibre maps and browser APIs
const App = dynamic(() => import('@/App'), {
  ssr: false,
  loading: () => <SandboxStatus message={SANDBOX_STATUS_MESSAGE} />,
});

function SandboxStatus({ message }: { message: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        <p className="text-gray-400 text-sm">{message}</p>
      </div>
    </div>
  );
}

function SandboxContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, loading, isEmailVerified, isGuest } = useAuth();

  const nextPath = useMemo(() => {
    const search = searchParams.toString();
    return sanitizePostAuthRedirectPath(
      `${pathname}${search ? `?${search}` : ''}`
    );
  }, [pathname, searchParams]);

  // Guests without a Supabase session may use the sandbox with local-only saves.
  const hasSandboxAccess = user ? isEmailVerified : isGuest;

  useEffect(() => {
    if (loading) {
      return;
    }

    if (!user) {
      if (!isGuest) {
        router.replace(`/auth?next=${encodeURIComponent(nextPath)}`);
      }
      return;
    }

    if (!isEmailVerified) {
      router.replace(`/auth/verify?next=${encodeURIComponent(nextPath)}`);
    }
  }, [isEmailVerified, isGuest, loading, nextPath, router, user]);

  if (loading || !hasSandboxAccess) {
    return <SandboxStatus message={SANDBOX_STATUS_MESSAGE} />;
  }

  return (
    <SandboxProviders>
      <MobileWarningBanner />
      <ClientOnly fallback={<SandboxStatus message={SANDBOX_STATUS_MESSAGE} />}>
        <App />
      </ClientOnly>
    </SandboxProviders>
  );
}

export default function SandboxPage() {
  return (
    <AuthProvider>
      <Suspense
        fallback={<SandboxStatus message={SANDBOX_STATUS_MESSAGE} />}
      >
        <SandboxContent />
      </Suspense>
    </AuthProvider>
  );
}
