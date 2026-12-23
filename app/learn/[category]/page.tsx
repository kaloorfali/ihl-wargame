import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { formatContentDate, getLearnCategories, getLearnCategory } from '@/lib/content';
import ContentShell from '@/components/content/ContentShell';
import MarkdownContent from '@/components/content/MarkdownContent';
import { breadcrumbListJsonLd, jsonLdString } from '@/lib/structuredData';

interface Props {
  params: Promise<{ category: string }>;
}

export const dynamicParams = false;

export async function generateStaticParams() {
  return getLearnCategories().map((category) => ({ category: category.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: categorySlug } = await params;
  const category = getLearnCategory(categorySlug);
  if (!category) return { title: 'Not Found' };
  return {
    title: category.title,
    description: category.description,
    alternates: {
      canonical: category.url,
    },
    openGraph: {
      title: `${category.title} | IHL Wargame`,
      description: category.description,
    },
  };
}

export default async function LearnCategoryPage({ params }: Props) {
  const { category: categorySlug } = await params;
  const category = getLearnCategory(categorySlug);
  if (!category) notFound();

  const breadcrumbs = breadcrumbListJsonLd([
    { name: 'Learn', path: '/learn' },
    { name: category.title, path: category.url },
  ]);

  return (
    <ContentShell active="learn">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbs) }}
      />
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 md:py-20">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-gray-500">
          <Link href="/learn" className="text-blue-400 hover:text-blue-300 hover:underline">Learn</Link>
          <span className="mx-2 text-gray-700">/</span>
          <span>{category.title}</span>
        </nav>

        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gray-600">Topic Guide</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-gray-100 md:text-4xl">
          {category.title}
        </h1>
        <p className="mt-3 text-base leading-7 text-gray-400">{category.description}</p>

        <div className="mt-8">
          <MarkdownContent markdown={category.content} />
        </div>

        <h2 className="mt-12 text-xs font-bold uppercase tracking-[0.2em] text-gray-500">
          In this topic
        </h2>
        <div className="mt-4 flex flex-col gap-4">
          {category.articles.map((article, index) => (
            <Link
              key={article.slug}
              href={article.url}
              className="group block rounded-xl border border-white/5 bg-white/[0.02] p-5 transition-all duration-200 hover:border-blue-500/25 hover:bg-blue-500/[0.05]"
            >
              <article className="flex flex-col gap-1.5">
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  <span className="font-mono text-blue-400/70">{String(index + 1).padStart(2, '0')}</span>
                  <span>&middot;</span>
                  <span>{article.readingTimeMinutes} min read</span>
                  <span>&middot;</span>
                  <time dateTime={article.updatedAt.toISOString()}>Updated {formatContentDate(article.updatedAt)}</time>
                </div>
                <h3 className="text-lg font-semibold text-gray-100 transition-colors group-hover:text-white">
                  {article.title}
                </h3>
                <p className="text-sm leading-6 text-gray-500">{article.description}</p>
              </article>
            </Link>
          ))}
        </div>

        <div className="mt-16 border-t border-white/5 pt-8">
          <Link href="/learn" className="text-sm font-medium text-blue-400 hover:text-blue-300 hover:underline">
            &larr; Learn IHL &amp; Wargaming
          </Link>
        </div>
      </div>
    </ContentShell>
  );
}
