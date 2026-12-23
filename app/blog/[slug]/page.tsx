import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { formatContentDate, getBlogPost, getBlogPosts } from '@/lib/content';
import ContentShell from '@/components/content/ContentShell';
import MarkdownContent from '@/components/content/MarkdownContent';
import { articleJsonLd, breadcrumbListJsonLd, jsonLdString } from '@/lib/structuredData';

interface Props {
  params: Promise<{ slug: string }>;
}

export const dynamicParams = false;

export async function generateStaticParams() {
  return getBlogPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) return { title: 'Not Found' };
  return {
    title: post.title,
    description: post.description,
    alternates: {
      canonical: post.url,
    },
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.description,
      publishedTime: post.publishedAt.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) notFound();

  const structuredData = [
    articleJsonLd({
      title: post.title,
      description: post.description,
      path: post.url,
      publishedAt: post.publishedAt,
      updatedAt: post.updatedAt,
    }),
    breadcrumbListJsonLd([
      { name: 'Blog', path: '/blog' },
      { name: post.title, path: post.url },
    ]),
  ];

  return (
    <ContentShell active="blog">
      {structuredData.map((data, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(data) }}
        />
      ))}
      <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6 md:py-20">
        {/* Header */}
        <div className="mb-10">
          <nav aria-label="Breadcrumb" className="mb-6 text-sm text-gray-500">
            <Link href="/blog" className="text-blue-400 hover:text-blue-300 hover:underline">Blog</Link>
            <span className="mx-2 text-gray-700">/</span>
            <span className="text-gray-400">{post.title}</span>
          </nav>
          <div className="flex items-center gap-3 text-sm text-gray-500">
            <time dateTime={post.publishedAt.toISOString()}>{formatContentDate(post.publishedAt)}</time>
            <span>&middot;</span>
            <span>{post.readingTimeMinutes} min read</span>
          </div>
          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-gray-100 md:text-4xl">
            {post.title}
          </h1>
          <p className="mt-4 text-lg leading-8 text-gray-400">
            {post.description}
          </p>
        </div>

        {/* Content */}
        <MarkdownContent markdown={post.content} />

        {/* Sources */}
        {post.sources.length > 0 && (
          <div className="mt-12 rounded-xl border border-white/5 bg-white/[0.02] p-6">
            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-gray-500">Sources &amp; further reading</h2>
            <ul className="mt-3 flex flex-col gap-2 text-sm text-gray-400">
              {post.sources.map((source) => (
                <li key={source.name}>
                  {source.url ? (
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 hover:underline">
                      {source.name}
                    </a>
                  ) : (
                    source.name
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Back link */}
        <div className="mt-16 border-t border-white/5 pt-8">
          <Link
            href="/blog"
            className="text-sm font-medium text-blue-400 hover:text-blue-300 hover:underline"
          >
            &larr; All articles
          </Link>
        </div>
      </article>
    </ContentShell>
  );
}
