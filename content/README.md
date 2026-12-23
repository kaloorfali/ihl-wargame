# Content authoring guide

All `/learn` and `/blog` pages are Markdown files in this directory. Pages are
statically generated at build time; frontmatter is validated by `lib/content.ts`
(Zod) and the quality gate in `lib/content.test.ts`. Invalid content fails the
build and CI.

## Layout

```
content/
├── learn/<category>/index.md     → /learn/<category>     (category hub)
├── learn/<category>/<slug>.md    → /learn/<category>/<slug>
└── blog/<slug>.md                → /blog/<slug>
```

- Slugs come from filenames and must be kebab-case (`a-z0-9-`). Slugs are
  permanent — never rename a published file without adding a redirect.
- Every learn category needs an `index.md` hub page.

## Frontmatter

```yaml
---
title: "Page Title"                 # 8-120 chars; used for <title> and h1
description: "..."                  # 50-200 chars; meta description — unique per page
publishedAt: 2026-06-12
updatedAt: 2026-06-20               # optional; bump when content materially changes
order: 2                            # learn pages only; position within the category
tags: [distinction, article-52]     # max 12
sources:                            # learn articles must cite at least one source
  - name: "Additional Protocol I (1977), Art. 52"
    url: "https://ihl-databases.icrc.org/en/ihl-treaties/api-1977"
draft: true                         # excluded from routes, hubs, and the sitemap
---
```

## Body conventions

- Start headings at `##` — the page template renders the `h1` from `title`.
- Internal links use root-relative paths (`/learn/distinction/...`); the
  content test fails on links that don't resolve.
- Each learn article should target one search query cluster, link to sibling
  pages and its category hub, and end near a sandbox tie-in (the template adds
  the CTA automatically).
- IHL claims need a primary source (treaty article, customary rule, ICRC
  guidance) in `sources`. Keep the training/education framing; no operational
  advice.

## Publishing checklist

1. `npx vitest run lib/content.test.ts` — frontmatter, slugs, and links.
2. `npm run build` — pages and sitemap generate.
3. Review for legal accuracy before merging — this is educational legal
   content; wrong citations are worse than no page.
