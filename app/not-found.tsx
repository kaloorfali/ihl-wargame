import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#0a0a0a] px-6 text-center text-gray-100">
      <h1 className="text-2xl font-semibold">This page does not exist</h1>
      <p className="text-sm text-gray-400">The link may be old or misspelt.</p>
      <Link href="/sandbox" className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-500">
        Open the sandbox
      </Link>
    </main>
  );
}
