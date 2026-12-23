import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import ContentShell from '@/components/content/ContentShell';
import { formatContentDate, getBlogPosts } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Blog',
  description:
    'Articles on protecting educational content, International Humanitarian Law training, and content integrity.',
  alternates: {
    canonical: '/blog',
  },
};

export default function BlogPage() {
  const posts = getBlogPosts();
  if (posts.length === 0) notFound();
  return (
    <ContentShell active="blog">
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 md:py-20">
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gray-600">Blog</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-gray-100 md:text-4xl">
          Notes from the project
        </h1>
        <p className="mt-3 text-base leading-7 text-gray-400">
          Articles on IHL education, content protection, and training integrity.
        </p>

        <div className="mt-12 flex flex-col gap-4">
          {posts.map((post) => (
            <Link
              key={post.slug}
              href={post.url}
              className="group block rounded-xl border border-white/5 bg-white/[0.02] p-5 transition-all duration-200 hover:border-blue-500/25 hover:bg-blue-500/[0.05]"
            >
              <article className="flex flex-col gap-2">
                <div className="flex items-center gap-3 text-sm text-gray-500">
                  <time dateTime={post.publishedAt.toISOString()}>{formatContentDate(post.publishedAt)}</time>
                  <span>&middot;</span>
                  <span>{post.readingTimeMinutes} min read</span>
                </div>
                <h2 className="text-xl font-semibold text-gray-100 transition-colors group-hover:text-white">
                  {post.title}
                </h2>
                <p className="text-base leading-7 text-gray-500">
                  {post.description}
                </p>
              </article>
            </Link>
          ))}
        </div>

        <div className="mt-16 border-t border-white/5 pt-8">
          <Link
            href="/"
            className="text-sm font-medium text-blue-400 hover:text-blue-300 hover:underline"
          >
            &larr; Back to home
          </Link>
        </div>
      </div>
    </ContentShell>
  );
}
