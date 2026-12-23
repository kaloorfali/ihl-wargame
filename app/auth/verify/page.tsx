'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { AuthProvider } from '@/contexts/AuthContext';
import { useAuth } from '@/contexts';
import EmailVerificationRequired from '@/components/EmailVerificationRequired';
import { DEFAULT_POST_AUTH_REDIRECT, sanitizePostAuthRedirectPath } from '@/utils/authFlow';

function VerificationStatus({ message }: { message: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        <p className="text-gray-400 text-sm">{message}</p>
      </div>
    </div>
  );
}

function VerificationContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading, isEmailVerified } = useAuth();
  const nextPath = sanitizePostAuthRedirectPath(
    searchParams.get('next') || DEFAULT_POST_AUTH_REDIRECT
  );

  useEffect(() => {
    if (loading) {
      return;
    }

    if (!user) {
      router.replace(`/auth?next=${encodeURIComponent(nextPath)}`);
      return;
    }

    if (isEmailVerified) {
      router.replace(nextPath);
    }
  }, [isEmailVerified, loading, nextPath, router, user]);

  if (loading || !user || isEmailVerified) {
    return <VerificationStatus message="Checking verification status..." />;
  }

  return <EmailVerificationRequired email={user.email || ''} />;
}

export default function EmailVerificationPage() {
  return (
    <AuthProvider>
      <Suspense
        fallback={<VerificationStatus message="Loading verification..." />}
      >
        <VerificationContent />
      </Suspense>
    </AuthProvider>
  );
}
