import type { ReactNode } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Stable anchor ids for headings so TOCs and deep links work. */
export const slugifyHeading = (text: string): string =>
    text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');

const headingText = (children: ReactNode): string => {
    if (typeof children === 'string') return children;
    if (Array.isArray(children)) return children.map(headingText).join('');
    if (children && typeof children === 'object' && 'props' in children) {
        return headingText((children as { props: { children?: ReactNode } }).props.children);
    }
    return '';
};

const isExternalHref = (href: string): boolean => /^https?:\/\//.test(href);

/**
 * Server-rendered Markdown for content pages (learn articles, blog posts).
 * Internal links use Next's Link; external links open in a new tab with
 * rel protection. Styling comes from the shared `.blog-content` prose class.
 */
export default function MarkdownContent({ markdown }: { markdown: string }) {
    return (
        <div className="blog-content blog-content-dark">
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                    h2: ({ children }) => <h2 id={slugifyHeading(headingText(children))}>{children}</h2>,
                    h3: ({ children }) => <h3 id={slugifyHeading(headingText(children))}>{children}</h3>,
                    a: ({ href, children }) => {
                        const url = href ?? '#';
                        if (isExternalHref(url)) {
                            return <a href={url} target="_blank" rel="noopener noreferrer">{children}</a>;
                        }
                        return <Link href={url}>{children}</Link>;
                    },
                }}
            >
                {markdown}
            </ReactMarkdown>
        </div>
    );
}

/** Extract h2 headings for a table of contents. */
export function extractTableOfContents(markdown: string): Array<{ id: string; label: string }> {
    return markdown
        .split('\n')
        .filter(line => /^##\s+/.test(line))
        .map(line => {
            const label = line.replace(/^##\s+/, '').trim();
            return { id: slugifyHeading(label), label };
        });
}
