import type { MetadataRoute } from 'next';
import { getBlogPosts, getLearnCategories } from '@/lib/content';
import { SITE_ORIGIN as BASE_URL } from '@/config/site';

// /about is intentionally noindexed (see app/about/page.tsx), so it does not
// belong in the sitemap.
export default function sitemap(): MetadataRoute.Sitemap {
  const categories = getLearnCategories();
  const blogPosts = getBlogPosts();

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      changeFrequency: 'monthly',
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/learn`,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/sandbox`,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    ...(blogPosts.length > 0 ? [{
      url: `${BASE_URL}/blog`,
      lastModified: blogPosts[0].updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    }] : []),
  ];

  const learnCategoryEntries: MetadataRoute.Sitemap = categories.map((category) => ({
    url: `${BASE_URL}${category.url}`,
    lastModified: category.articles.reduce(
      (latest, article) => (article.updatedAt > latest ? article.updatedAt : latest),
      category.updatedAt,
    ),
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  const learnArticleEntries: MetadataRoute.Sitemap = categories.flatMap((category) =>
    category.articles.map((article) => ({
      url: `${BASE_URL}${article.url}`,
      lastModified: article.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  );

  const blogEntries: MetadataRoute.Sitemap = blogPosts.map((post) => ({
    url: `${BASE_URL}${post.url}`,
    lastModified: post.updatedAt,
    changeFrequency: 'monthly',
    priority: 0.6,
  }));

  return [...staticEntries, ...learnCategoryEntries, ...learnArticleEntries, ...blogEntries];
}
