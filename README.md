# kiranojhanp.github.io

Personal site. Generated with bash and Handlebars, deployed to GitHub Pages on push to `main`.

## How it is put together

| Concern | Lives in |
| --- | --- |
| Content | `src/data/*.json`, `src/posts/*.md` |
| Templates | `src/layouts`, `src/pages`, `src/partials` |
| Styles | `src/assets/css` |
| Behaviour | `src/assets/js` |
| Build | `build.sh`, `scripts/` |

## Local development

```bash
npm ci
./build.sh        # writes _site/
npm run serve     # http://localhost:8000
```

`_site/` is generated and ignored. Nothing in it is committed.

## Adding a project

Append an object to `src/data/work.json`:

```json
{
  "name": "prapti",
  "description": "A type-safe HTTP client with runtime schema validation",
  "url": "https://github.com/kiranojhanp/prapti",
  "type": "open source",
  "year": "2026"
}
```

`name`, `description` and `url` are required. `type` and `year` are optional.

## Writing a post

Create `src/posts/<slug>.md`. The slug is the filename.

```md
---
title: A title
date: 2026-12-10
summary: One sentence that appears in the list.
draft: false
---

Body in Markdown.
```

`title`, `date` and `summary` are required. Set `draft: true` to keep a post out of the build.

## Deploying

Push to `main`. The workflow installs dependencies, runs `./build.sh`, and publishes `_site`.

## When the build fails

Missing fields, invalid JSON, bad frontmatter, an unparseable date or a duplicate slug exit non-zero with the file and field named, so the Action fails instead of publishing a broken page.
