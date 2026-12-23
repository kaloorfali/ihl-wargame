import { describe, expect, it } from 'vitest';
import {
    getAllContentUrls,
    getBlogPosts,
    getLearnCategories,
} from './content';

/**
 * Content quality gate. Every Markdown file under content/ must load with
 * valid frontmatter (the loader throws otherwise), and the checks below catch
 * the mistakes that creep in once content is written at scale: duplicate
 * slugs, broken internal links, and missing structure.
 */

const STATIC_ROUTES = new Set(['/', '/learn', '/blog', '/sandbox', '/about']);

const extractInternalLinks = (markdown: string): string[] => {
    const links: string[] = [];
    const pattern = /\]\((\/[^)\s#]*)(?:#[^)\s]*)?\)/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(markdown)) !== null) {
        links.push(match[1]);
    }
    return links;
};

describe('content pipeline', () => {
    it('loads all learn categories and blog posts with valid frontmatter', () => {
        // The loader throws on any schema violation, so simply loading is the assertion.
        const categories = getLearnCategories();
        expect(() => getBlogPosts()).not.toThrow();

        expect(categories.length).toBeGreaterThan(0);
        categories.forEach(category => {
            expect(category.articles.length).toBeGreaterThan(0);
        });
    });

    // The open-source edition comes without blog posts.
    it.skipIf(getBlogPosts().length === 0)('keeps the original blog post URL stable', () => {
        expect(getBlogPosts().some(post => post.slug === 'protecting-ihl-educational-content-online')).toBe(true);
    });

    it('has globally unique content URLs', () => {
        const urls = getAllContentUrls();
        expect(new Set(urls).size).toBe(urls.length);
    });

    it('only contains internal links that resolve to known routes', () => {
        const knownUrls = new Set([...STATIC_ROUTES, ...getAllContentUrls()]);
        const documents = [
            ...getLearnCategories().flatMap(category => [
                { url: category.url, content: category.content },
                ...category.articles.map(article => ({ url: article.url, content: article.content })),
            ]),
            ...getBlogPosts().map(post => ({ url: post.url, content: post.content })),
        ];

        const brokenLinks = documents.flatMap(document =>
            extractInternalLinks(document.content)
                .filter(link => !knownUrls.has(link.replace(/\/$/, '') || '/'))
                .map(link => `${document.url} -> ${link}`)
        );

        expect(brokenLinks).toEqual([]);
    });

    it('uses h2 or deeper headings in content bodies (the page supplies the h1)', () => {
        const documents = [
            ...getLearnCategories().flatMap(category => [
                category.content,
                ...category.articles.map(article => article.content),
            ]),
            ...getBlogPosts().map(post => post.content),
        ];

        documents.forEach(content => {
            expect(content).not.toMatch(/^#\s+/m);
        });
    });

    it('gives every learn article at least one source citation', () => {
        getLearnCategories().forEach(category => {
            category.articles.forEach(article => {
                expect(article.sources.length, `${article.url} should cite sources`).toBeGreaterThan(0);
            });
        });
    });
});
