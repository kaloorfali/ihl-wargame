/**
 * File-based content pipeline for /learn and /blog.
 *
 * Content lives in `content/` as Markdown files with YAML frontmatter:
 *
 *   content/
 *   ├── learn/<category>/index.md     → /learn/<category>   (category hub)
 *   ├── learn/<category>/<slug>.md    → /learn/<category>/<slug>
 *   └── blog/<slug>.md                → /blog/<slug>
 *
 * Frontmatter is validated with Zod at load time, so malformed content fails
 * the build (and the content validation test) instead of shipping broken
 * metadata. Server-side only — uses Node fs.
 */

import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { z } from 'zod';

const CONTENT_ROOT = path.join(process.cwd(), 'content');
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const WORDS_PER_MINUTE = 200;

const slugSchema = z.string().regex(SLUG_PATTERN, 'slugs must be kebab-case');

const sourceSchema = z.object({
    name: z.string().min(2),
    url: z.url().optional(),
});

// Description bounds follow what search engines actually display.
const baseFrontmatterSchema = z.object({
    title: z.string().min(8).max(120),
    description: z.string().min(50).max(200),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date().optional(),
    tags: z.array(z.string().min(2).max(40)).max(12).default([]),
    sources: z.array(sourceSchema).default([]),
    draft: z.boolean().default(false),
});

const learnArticleFrontmatterSchema = baseFrontmatterSchema.extend({
    order: z.number().int().min(0).default(0),
});

const learnCategoryFrontmatterSchema = baseFrontmatterSchema.extend({
    order: z.number().int().min(0).default(0),
});

export interface ContentSource {
    name: string;
    url?: string;
}

export interface LearnArticle {
    category: string;
    slug: string;
    url: string;
    title: string;
    description: string;
    publishedAt: Date;
    updatedAt: Date;
    tags: string[];
    sources: ContentSource[];
    order: number;
    content: string;
    readingTimeMinutes: number;
}

export interface LearnCategory {
    slug: string;
    url: string;
    title: string;
    description: string;
    publishedAt: Date;
    updatedAt: Date;
    order: number;
    content: string;
    articles: LearnArticle[];
}

export interface BlogPost {
    slug: string;
    url: string;
    title: string;
    description: string;
    publishedAt: Date;
    updatedAt: Date;
    tags: string[];
    sources: ContentSource[];
    content: string;
    readingTimeMinutes: number;
}

const estimateReadingTimeMinutes = (markdown: string): number => {
    const words = markdown
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/[#>*_`[\]()!-]/g, ' ')
        .split(/\s+/)
        .filter(Boolean).length;
    return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
};

const readMarkdownFile = (filePath: string): { data: unknown; content: string } => {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = matter(raw);
    return { data: parsed.data, content: parsed.content.trim() };
};

const parseOrThrow = <S extends z.ZodTypeAny>(schema: S, data: unknown, filePath: string): z.output<S> => {
    const result = schema.safeParse(data);
    if (!result.success) {
        const issues = result.error.issues
            .map(issue => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
            .join('; ');
        throw new Error(`Invalid frontmatter in ${path.relative(process.cwd(), filePath)}: ${issues}`);
    }
    return result.data;
};

const assertSlug = (slug: string, filePath: string): string =>
    parseOrThrow(slugSchema, slug, filePath);

const listMarkdownFiles = (dir: string): string[] => {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true })
        .filter(entry => entry.isFile() && /\.mdx?$/.test(entry.name))
        .map(entry => path.join(dir, entry.name));
};

const listDirectories = (dir: string): string[] => {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(entry => path.join(dir, entry.name));
};

const fileSlug = (filePath: string): string => path.basename(filePath).replace(/\.mdx?$/, '');

function loadLearnCategories(): LearnCategory[] {
    const learnRoot = path.join(CONTENT_ROOT, 'learn');

    const categories = listDirectories(learnRoot).map((categoryDir) => {
        const categorySlug = assertSlug(path.basename(categoryDir), categoryDir);
        const indexPath = listMarkdownFiles(categoryDir).find(file => fileSlug(file) === 'index');
        if (!indexPath) {
            throw new Error(`Learn category "${categorySlug}" is missing an index.md hub page`);
        }

        const indexFile = readMarkdownFile(indexPath);
        const categoryMeta = parseOrThrow(learnCategoryFrontmatterSchema, indexFile.data, indexPath);

        const articles = listMarkdownFiles(categoryDir)
            .filter(file => fileSlug(file) !== 'index')
            .map((file) => ({
                file,
                slug: assertSlug(fileSlug(file), file),
                parsed: readMarkdownFile(file),
            }))
            .map((entry) => ({
                ...entry,
                meta: parseOrThrow(learnArticleFrontmatterSchema, entry.parsed.data, entry.file),
            }))
            .filter(entry => !entry.meta.draft)
            .map(({ slug, parsed, meta }): LearnArticle => ({
                category: categorySlug,
                slug,
                url: `/learn/${categorySlug}/${slug}`,
                title: meta.title,
                description: meta.description,
                publishedAt: meta.publishedAt,
                updatedAt: meta.updatedAt ?? meta.publishedAt,
                tags: meta.tags,
                sources: meta.sources,
                order: meta.order,
                content: parsed.content,
                readingTimeMinutes: estimateReadingTimeMinutes(parsed.content),
            }))
            .sort((left, right) => left.order - right.order || left.title.localeCompare(right.title));

        return {
            slug: categorySlug,
            url: `/learn/${categorySlug}`,
            title: categoryMeta.title,
            description: categoryMeta.description,
            publishedAt: categoryMeta.publishedAt,
            updatedAt: categoryMeta.updatedAt ?? categoryMeta.publishedAt,
            order: categoryMeta.order,
            content: indexFile.content,
            articles,
        };
    });

    return categories.sort((left, right) => left.order - right.order || left.title.localeCompare(right.title));
}

function loadBlogPosts(): BlogPost[] {
    const blogRoot = path.join(CONTENT_ROOT, 'blog');

    return listMarkdownFiles(blogRoot)
        .map((file) => ({
            file,
            slug: assertSlug(fileSlug(file), file),
            parsed: readMarkdownFile(file),
        }))
        .map((entry) => ({
            ...entry,
            meta: parseOrThrow(baseFrontmatterSchema, entry.parsed.data, entry.file),
        }))
        .filter(entry => !entry.meta.draft)
        .map(({ slug, parsed, meta }): BlogPost => ({
            slug,
            url: `/blog/${slug}`,
            title: meta.title,
            description: meta.description,
            publishedAt: meta.publishedAt,
            updatedAt: meta.updatedAt ?? meta.publishedAt,
            tags: meta.tags,
            sources: meta.sources,
            content: parsed.content,
            readingTimeMinutes: estimateReadingTimeMinutes(parsed.content),
        }))
        .sort((left, right) => right.publishedAt.getTime() - left.publishedAt.getTime());
}

// Content is immutable at runtime in production; re-read in dev so authors see
// edits without restarting the server.
let learnCache: LearnCategory[] | null = null;
let blogCache: BlogPost[] | null = null;
const useCache = process.env.NODE_ENV === 'production';

export function getLearnCategories(): LearnCategory[] {
    if (useCache && learnCache) return learnCache;
    const categories = loadLearnCategories();
    if (useCache) learnCache = categories;
    return categories;
}

export function getLearnCategory(categorySlug: string): LearnCategory | null {
    return getLearnCategories().find(category => category.slug === categorySlug) ?? null;
}

export function getLearnArticle(categorySlug: string, articleSlug: string): LearnArticle | null {
    return getLearnCategory(categorySlug)?.articles.find(article => article.slug === articleSlug) ?? null;
}

export function getBlogPosts(): BlogPost[] {
    if (useCache && blogCache) return blogCache;
    const posts = loadBlogPosts();
    if (useCache) blogCache = posts;
    return posts;
}

export function getBlogPost(slug: string): BlogPost | null {
    return getBlogPosts().find(post => post.slug === slug) ?? null;
}

/** Every indexable content URL — used by the sitemap and link validation. */
export function getAllContentUrls(): string[] {
    const categories = getLearnCategories();
    return [
        ...categories.map(category => category.url),
        ...categories.flatMap(category => category.articles.map(article => article.url)),
        ...getBlogPosts().map(post => post.url),
    ];
}

export const formatContentDate = (date: Date): string =>
    new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
