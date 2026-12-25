import fs from 'fs';
import path from 'path';

const CONTENT_ROOT = path.join(process.cwd(), 'content');

/** Every Markdown file in `content/`, by its path in there with forward slashes. */
export function getContentFiles(): Record<string, string> {
    return Object.fromEntries(
        fs.readdirSync(CONTENT_ROOT, { recursive: true, encoding: 'utf8' })
            .filter((file) => /\.mdx?$/.test(file))
            .sort()
            .map((file) => [file.replace(/\\/g, '/'), fs.readFileSync(path.join(CONTENT_ROOT, file), 'utf8')])
    );
}
