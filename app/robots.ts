import type { MetadataRoute } from 'next';
import { SITE_ORIGIN } from '@/config/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/view', '/auth'] },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}
