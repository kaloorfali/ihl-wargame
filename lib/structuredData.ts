/**
 * JSON-LD helpers for content pages. Objects are serialized with `<`
 * escaped so embedded strings can never break out of the script tag.
 */

import { SITE_ORIGIN as SITE_URL } from '../config/site';

const ORGANIZATION = {
    '@type': 'Organization',
    name: 'IHL Wargame',
    url: SITE_URL,
};

export interface BreadcrumbItem {
    name: string;
    /** Path beginning with `/`, e.g. `/learn/distinction`. */
    path: string;
}

export function breadcrumbListJsonLd(items: BreadcrumbItem[]): Record<string, unknown> {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.name,
            item: `${SITE_URL}${item.path}`,
        })),
    };
}

interface ArticleJsonLdInput {
    title: string;
    description: string;
    path: string;
    publishedAt: Date;
    updatedAt: Date;
}

export function articleJsonLd(input: ArticleJsonLdInput): Record<string, unknown> {
    return {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: input.title,
        description: input.description,
        url: `${SITE_URL}${input.path}`,
        datePublished: input.publishedAt.toISOString(),
        dateModified: input.updatedAt.toISOString(),
        author: ORGANIZATION,
        publisher: ORGANIZATION,
        mainEntityOfPage: `${SITE_URL}${input.path}`,
    };
}

export function learningResourceJsonLd(input: ArticleJsonLdInput & { tags: string[] }): Record<string, unknown> {
    return {
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: input.title,
        description: input.description,
        url: `${SITE_URL}${input.path}`,
        datePublished: input.publishedAt.toISOString(),
        dateModified: input.updatedAt.toISOString(),
        educationalLevel: 'Professional',
        learningResourceType: 'Reading',
        teaches: input.tags.join(', '),
        inLanguage: 'en',
        author: ORGANIZATION,
        publisher: ORGANIZATION,
    };
}

/** Serialize for a `<script type="application/ld+json">` tag. */
export function jsonLdString(data: Record<string, unknown>): string {
    return JSON.stringify(data).replace(/</g, '\\u003c');
}
