import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { formatContentDate, getLearnArticle, getLearnCategories, getLearnCategory } from '@/lib/content';
import ContentShell from '@/components/content/ContentShell';
import MarkdownContent, { extractTableOfContents } from '@/components/content/MarkdownContent';
import { breadcrumbListJsonLd, jsonLdString, learningResourceJsonLd } from '@/lib/structuredData';

interface Props {
  params: Promise<{ category: string; slug: string }>;
}

export const dynamicParams = false;

export async function generateStaticParams() {
  return getLearnCategories().flatMap((category) =>
    category.articles.map((article) => ({
      category: category.slug,
      slug: article.slug,
    })),
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: categorySlug, slug } = await params;
  const article = getLearnArticle(categorySlug, slug);
  if (!article) return { title: 'Not Found' };
  return {
    title: article.title,
    description: article.description,
    keywords: article.tags,
    alternates: {
      canonical: article.url,
    },
    openGraph: {
      type: 'article',
      title: article.title,
      description: article.description,
      publishedTime: article.publishedAt.toISOString(),
      modifiedTime: article.updatedAt.toISOString(),
    },
  };
}

export default async function LearnArticlePage({ params }: Props) {
  const { category: categorySlug, slug } = await params;
  const category = getLearnCategory(categorySlug);
  const article = getLearnArticle(categorySlug, slug);
  if (!category || !article) notFound();

  const articleIndex = category.articles.findIndex((item) => item.slug === article.slug);
  const previousArticle = articleIndex > 0 ? category.articles[articleIndex - 1] : null;
  const nextArticle = articleIndex < category.articles.length - 1 ? category.articles[articleIndex + 1] : null;
  const tableOfContents = extractTableOfContents(article.content);

  const structuredData = [
    learningResourceJsonLd({
      title: article.title,
      description: article.description,
      path: article.url,
      publishedAt: article.publishedAt,
      updatedAt: article.updatedAt,
      tags: article.tags,
    }),
    breadcrumbListJsonLd([
      { name: 'Learn', path: '/learn' },
      { name: category.title, path: category.url },
      { name: article.title, path: article.url },
    ]),
  ];

  return (
    <ContentShell active="learn">
      {structuredData.map((data, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(data) }}
        />
      ))}
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20 lg:flex lg:gap-12">
        {/* Topic sidebar (desktop) */}
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-28">
            <Link
              href={category.url}
              className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500 transition-colors hover:text-gray-300"
            >
              {category.title}
            </Link>
            <nav aria-label="Pages in this topic" className="mt-4 flex flex-col gap-1 border-l border-white/5">
              {category.articles.map((item) => (
                <Link
                  key={item.slug}
                  href={item.url}
                  aria-current={item.slug === article.slug ? 'page' : undefined}
                  className={`-ml-px border-l py-1.5 pl-4 text-sm leading-5 transition-colors ${
                    item.slug === article.slug
                      ? 'border-blue-500 font-medium text-gray-100'
                      : 'border-transparent text-gray-500 hover:border-white/20 hover:text-gray-300'
                  }`}
                >
                  {item.title}
                </Link>
              ))}
            </nav>
          </div>
        </aside>

        <article className="min-w-0 max-w-3xl flex-1">
          {/* Header */}
          <div className="mb-10">
            <nav aria-label="Breadcrumb" className="mb-6 text-sm text-gray-500">
              <Link href="/learn" className="text-blue-400 hover:text-blue-300 hover:underline">Learn</Link>
              <span className="mx-2 text-gray-700">/</span>
              <Link href={category.url} className="text-blue-400 hover:text-blue-300 hover:underline">{category.title}</Link>
              <span className="mx-2 text-gray-700">/</span>
              <span className="text-gray-400">{article.title}</span>
            </nav>
            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500">
              <span>{article.readingTimeMinutes} min read</span>
              <span>&middot;</span>
              <time dateTime={article.updatedAt.toISOString()}>Updated {formatContentDate(article.updatedAt)}</time>
            </div>
            <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-gray-100 md:text-4xl">
              {article.title}
            </h1>
            <p className="mt-4 text-lg leading-8 text-gray-400">
              {article.description}
            </p>
          </div>

          {/* Table of contents (compact, mobile-friendly) */}
          {tableOfContents.length >= 3 && (
            <nav aria-label="On this page" className="mb-10 rounded-xl border border-white/5 bg-white/[0.02] p-6">
              <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-gray-500">On this page</h2>
              <ul className="mt-3 flex flex-col gap-1.5 text-sm">
                {tableOfContents.map((entry) => (
                  <li key={entry.id}>
                    <a href={`#${entry.id}`} className="text-blue-400 hover:text-blue-300 hover:underline">{entry.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {/* Content */}
          <MarkdownContent markdown={article.content} />

          {/* Sandbox CTA */}
          <div className="mt-12 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-6">
            <h2 className="text-base font-semibold text-gray-100">Put it into practice</h2>
            <p className="mt-1 text-sm leading-6 text-gray-400">
              The fastest way to internalize this principle is to apply it. Open the tactical
              sandbox, build a scenario, and let the AI legal advisor walk through the analysis with you.
            </p>
            <Link
              href="/sandbox"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
            >
              Open the sandbox &rarr;
            </Link>
          </div>

          {/* Sources */}
          {article.sources.length > 0 && (
            <div className="mt-8 rounded-xl border border-white/5 bg-white/[0.02] p-6">
              <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-gray-500">Sources &amp; further reading</h2>
              <ul className="mt-3 flex flex-col gap-2 text-sm text-gray-400">
                {article.sources.map((source) => (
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

          {/* Previous / next */}
          <nav aria-label="More in this topic" className="mt-16 grid gap-4 border-t border-white/5 pt-8 sm:grid-cols-2">
            {previousArticle ? (
              <Link href={previousArticle.url} className="group rounded-xl border border-white/5 bg-white/[0.02] p-4 transition-colors hover:border-blue-500/25">
                <div className="text-xs uppercase tracking-wide text-gray-600">Previous</div>
                <div className="mt-1 text-sm font-semibold text-gray-200 group-hover:text-white">{previousArticle.title}</div>
              </Link>
            ) : <span />}
            {nextArticle ? (
              <Link href={nextArticle.url} className="group rounded-xl border border-white/5 bg-white/[0.02] p-4 text-right transition-colors hover:border-blue-500/25">
                <div className="text-xs uppercase tracking-wide text-gray-600">Next</div>
                <div className="mt-1 text-sm font-semibold text-gray-200 group-hover:text-white">{nextArticle.title}</div>
              </Link>
            ) : <span />}
          </nav>

          <div className="mt-8">
            <Link href={category.url} className="text-sm font-medium text-blue-400 hover:text-blue-300 hover:underline">
              &larr; All pages in {category.title}
            </Link>
          </div>
        </article>
      </div>
    </ContentShell>
  );
}
