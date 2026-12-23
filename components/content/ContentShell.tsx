import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { getBlogPosts } from '@/lib/content';

/**
 * Shared dark shell for content pages (/learn topics, /blog). Mirrors the
 * site's landing/learn header so content reads as the same product, and adds
 * persistent navigation between content areas and the sandbox.
 */
export default function ContentShell({
    children,
    active,
}: {
    children: ReactNode;
    active?: 'learn' | 'blog';
}) {
    const hasBlog = getBlogPosts().length > 0;
    const navLinkClass = (isActive: boolean) =>
        isActive
            ? 'text-gray-100 text-sm font-medium'
            : 'text-gray-400 hover:text-gray-100 text-sm font-medium transition-colors';

    return (
        <div className="min-h-dvh w-full bg-[#0a0a0a]">
            <header
                className="sticky top-0 z-50 border-b border-white/5 bg-[#0a0a0a]/85 px-4 backdrop-blur-md sm:px-6"
                style={{
                    paddingTop: 'calc(0.9rem + var(--safe-top))',
                    paddingBottom: '0.9rem',
                }}
            >
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
                    <Link
                        href="/"
                        className="flex cursor-pointer items-center gap-3 transition-opacity hover:opacity-80"
                    >
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 shadow-lg">
                            <Image
                                src="/favicon.svg"
                                alt="IHL shield"
                                width={28}
                                height={28}
                                priority
                                className="drop-shadow-[0_0_10px_rgba(59,130,246,0.5)]"
                            />
                        </div>
                        <span className="font-sans text-lg font-semibold tracking-tight text-gray-100">
                            IHL Wargame
                        </span>
                    </Link>

                    <nav className="flex items-center gap-5 sm:gap-8">
                        <Link href="/" className="hidden text-sm font-medium text-gray-400 transition-colors hover:text-gray-100 sm:block">
                            Home
                        </Link>
                        <Link href="/learn" className={navLinkClass(active === 'learn')}>
                            Learn
                        </Link>
                        {hasBlog && (
                            <Link href="/blog" className={navLinkClass(active === 'blog')}>
                                Blog
                            </Link>
                        )}
                        <Link
                            href="/sandbox"
                            className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
                        >
                            Open Sandbox
                        </Link>
                    </nav>
                </div>
            </header>

            <main>{children}</main>

            <footer className="border-t border-white/5 px-4 py-10 sm:px-6">
                <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4 text-xs text-gray-600">
                    <span>IHL Wargame &mdash; tactical sandbox for IHL education</span>
                    <div className="flex gap-6">
                        <Link href="/learn" className="transition-colors hover:text-gray-300">Learn</Link>
                        {hasBlog && <Link href="/blog" className="transition-colors hover:text-gray-300">Blog</Link>}
                        <Link href="/sandbox" className="transition-colors hover:text-gray-300">Sandbox</Link>
                    </div>
                </div>
            </footer>
        </div>
    );
}
