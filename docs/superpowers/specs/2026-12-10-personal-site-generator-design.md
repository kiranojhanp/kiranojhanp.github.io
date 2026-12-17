# Personal site generator — design

2026-12-10 · status: awaiting approval · supersedes the earlier single-page draft

## Intent

`index.html` is hand-written: content, styles and markup in one 139-line file. Replace it
with a generated site so that content is data, presentation is templates and styles,
and the build is one script. Selected work comes from a JSON file; writing comes from
Markdown files. The existing GitHub Actions workflow builds and deploys to Pages.

The page is also redesigned in Emil Kowalski's design-engineering style, with light and
dark themes.

## Goals

- `./build.sh` renders the whole site into `_site/`.
- Adding a project = one entry in `work.json`. Adding a post = one `.md` file. Nothing else.
- A push to `main` builds and deploys. `_site/` is never committed.
- Light and dark themes: follows the OS, toggle overrides and is remembered, no flash on load.
- Each concern lives in its own file: content, templates, styles, scripts, build logic.
  Nothing is concatenated by hand or duplicated between pages.

## Non-goals

- Tags, archives by year, search, comments, analytics, a CMS, server-side code.
- RSS and sitemap. Both are cheap to add later; neither ships in v1.
- Splitting the build into an npm package or a published generator.
- Preserving the current markup. The copy is preserved; the CSS is rewritten.

## Anti-goals

- A framework, bundler or dev-server dependency.
- A dark mode that flashes light, or that needs JavaScript to render.
- Prose set in monospace.
- Build logic that grows a second copy of a template or a URL.

## Constraints

- GitHub Pages through the existing `actions/upload-pages-artifact` flow.
- Node 22 on the runner.
- The site is a user page at the domain root, so absolute paths (`/styles/main.css`)
  are correct and there is no base path to thread through templates.
- Must degrade cleanly with JavaScript disabled: correct colours for the OS preference,
  all content readable, only the toggle absent.

## Separation of concerns

This is the organising rule for the repo. One file, one job.

| Layer | Lives in | Knows about | Must not |
| --- | --- | --- | --- |
| Content | `src/data/*.json`, `src/posts/*.md` | its own subject | markup, URLs, styling |
| Templates | `src/layouts`, `src/pages`, `src/partials` | the data shape | files, JSON parsing, dates |
| Styles | `src/assets/css` | class names and tokens | content, page identity |
| Behaviour | `src/assets/js` | the DOM contract | content, styles |
| Build | `scripts/` | files, the data shape | markup strings, CSS values |

Consequences:

- CSS is a linked file, not inlined. `build.sh` copies `src/assets` to `_site/assets`.
- The theme toggle is its own JS file, loaded with `defer`.
- The one inline script is `theme-init.js`, which must run before first paint. Its source
  still lives in `src/assets/js/theme-init.js`; the build reads that file and inlines it
  into `<head>`. It is the single documented exception, and it exists for one reason:
  no flash.
- `scripts/build.js` orchestrates; it contains no template text and no HTML.

## Architecture

```
build.sh                        clean, run build.js, report
package.json / lock             handlebars, markdown-it, shiki, gray-matter
scripts/
  build.js                      orchestration only
  lib/content.js                read + validate JSON, read + parse posts, sort by date
  lib/markdown.js               markdown -> HTML, syntax highlighting
  lib/templates.js              handlebars env, register partials, compile + write
  lib/files.js                  mkdir, copy assets, copy static, read css/js
src/
  data/site.json                identity, nav, intro, footer
  data/work.json                selected work
  posts/*.md                    one file per post, frontmatter + markdown body
  layouts/base.hbs              <html> shell, head, meta, inline theme-init
  pages/home.hbs                intro + selected work + latest writing
  pages/writing.hbs             the full post list
  pages/post.hbs                one post
  partials/header.hbs           wordmark, nav, theme toggle
  partials/footer.hbs
  partials/work-item.hbs
  partials/post-item.hbs        shared by home and writing list
  partials/theme-toggle.hbs
  assets/css/tokens.css         custom properties, both themes
  assets/css/base.css           reset, type, links, focus, selection
  assets/css/components.css     header, work rows, post list, prose, code
  assets/js/theme-init.js       pre-paint theme resolution (inlined)
  assets/js/theme-toggle.js     toggle behaviour (deferred)
  static/favicon.svg
  static/robots.txt
_site/                          build output, gitignored
```

Deleted from the repo root: `index.html`.

## Data contracts

`src/data/site.json`

| field | type | used for |
| --- | --- | --- |
| `name` | string | wordmark, `<title>`, `og:title` |
| `role` | string | `<title>` suffix |
| `location` | string | footer |
| `description` | string | meta description, `og:description` |
| `email` | string | mailto links |
| `github` | string | nav link |
| `intro` | string[] | paragraphs, in order |
| `nav` | `{label, href}[]` | header links |

`src/data/work.json` — array, rendered in order.

| field | type | required | used for |
| --- | --- | --- | --- |
| `name` | string | yes | link text |
| `description` | string | yes | secondary line |
| `url` | string | yes | `href` |
| `type` | string | no | right-hand metadata |
| `year` | string | no | right-hand metadata, before `type` |

`src/posts/*.md` — frontmatter, then a Markdown body.

```md
---
title: Building a static site generator
date: 2026-12-10
summary: One sentence that appears in the list.
draft: false
---

Body in Markdown.
```

| field | type | required | notes |
| --- | --- | --- | --- |
| `title` | string | yes | heading, `<title>`, list |
| `date` | `YYYY-MM-DD` | yes | drives sort order and display |
| `summary` | string | yes | list line, meta description |
| `draft` | boolean | no | `true` omits the post from the build entirely |

The slug is the filename without `.md`. Duplicate slugs fail the build.

Empty `work.json` hides the Selected Work section. Zero published posts hides the
Writing section on the home page; `/writing/` then renders an empty-state line instead
of an empty list. A missing required field, unparseable JSON, bad frontmatter, an
unparseable date or a duplicate slug exits non-zero with the file and field named, so
the Action fails loudly instead of deploying a broken page.

## Routes

| URL | Template | Content |
| --- | --- | --- |
| `/` | `home.hbs` | intro, selected work, latest 3 posts |
| `/writing/` | `writing.hbs` | all published posts, newest first |
| `/writing/<slug>/` | `post.hbs` | one post |

Urls are produced by one helper, so no page hand-writes a post link.

## Build

`build.sh` (`set -euo pipefail`): `rm -rf _site`, `mkdir -p _site`, `node scripts/build.js`,
print written paths. `npm ci` is the Action's job, not the script's.

`scripts/build.js`:

1. `content.load()` → `{ site, work, posts }`, validated and sorted.
2. `markdown.render()` → HTML per post body, highlighted at build time.
3. `templates.create()` → a Handlebars environment with all partials registered.
4. Render each page, write to `_site`.
5. `files.copy()` → `assets/`, `static/`.

No runtime JavaScript is needed for content. The only shipped behaviour is the toggle.

## Markdown and code

`markdown-it` renders CommonMark. `shiki` highlights fenced code at build time using
dual light/dark themes, so a code block carries both colours as CSS variables and
switches with the theme without a second render or any client JS. Only the languages
actually used are loaded; unknown languages fall back to plain escaped text rather
than failing the build. Shiki is the heaviest dependency here and the most droppable:
swapping to plain `<pre>` is a one-file change in `lib/markdown.js`.

## Theme

- `tokens.css` defines `--bg`, `--fg`, `--muted`, `--rule`, `--accent`, `--accent-soft`,
  `--code-bg` on `:root`; `html[data-theme="dark"]` overrides them.
- `theme-init.js` runs in `<head>`: reads `localStorage.theme`; absent, uses
  `matchMedia("(prefers-color-scheme: dark)")`. Sets `data-theme` and `color-scheme`
  on the document element before paint.
- `theme-toggle.js` wires the button: flips `data-theme`, writes `localStorage` inside
  `try/catch`, keeps `aria-pressed` in sync behind a fixed "Dark theme" label, and
  follows OS changes live only while no stored preference exists.
- Without JS no `data-theme` is set, and a `@media (prefers-color-scheme: dark)` block
  re-declares the dark tokens for `html:not([data-theme])`.
- Storage key `theme`; values `light` and `dark`; system is the absence of both.

## Motion

- Easing `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`.
- Hover: colour only, 150ms. Press: `scale(0.97)` at 160ms on the toggle and rows.
- Theme change fades background and colour over 200ms, enabled by a `.theme-ready`
  class added after first paint so the initial render never animates.
- No scroll reveals, no entrance animations, nothing on keyboard actions.
- Hover rules wrapped in `@media (hover: hover) and (pointer: fine)`.
- `prefers-reduced-motion: reduce` drops the press transform and the fade, keeps colour
  changes instant.

## Accessibility

- AA contrast for every pair in both themes. The dark accent is a lighter tint, not the
  light hex.
- `:focus-visible` ring on all links, the toggle, and inside prose.
- Landmarks: `header`, `nav[aria-label]`, `main`, `footer`.
- Work rows and post rows are one full-width `<a>` inside `<li>`, so the whole row is
  the target.
- Prose headings keep their order (`h1` once per page, `h2`/`h3` inside posts).
- The toggle is a `<button>` with a text-hidden label; icon is `aria-hidden`.

## Files to change

- Add: `build.sh`, `scripts/**`, `package.json`, `package-lock.json`, `README.md`, `src/**`.
- Modify: `.github/workflows/deploy.yml` — `actions/setup-node`, `npm ci`, `./build.sh`,
  upload `_site`.
- Delete: `index.html`.
- Unchanged: `.gitignore` already ignores `_site/`.

## Verification

- `./build.sh` writes `_site/index.html`, `_site/writing/index.html`, and one directory
  per post.
- Adding a fifth entry to `work.json` adds a fifth row; an empty array removes the section.
- A new `.md` file appears in the list and gets its own page; a `draft: true` file appears nowhere.
- Malformed JSON, bad frontmatter, duplicate slug and an unparseable date each exit non-zero.
- `python3 -m http.server -d _site`: toggle dark, reload, it persists; clear storage under
  an OS dark preference, no flash; disable JS, both OS preferences render correctly; a post
  page's code block follows the theme.
- Contrast checked on the final token values.

## Left to the builder

Spacing scale, type sizes, dark palette values, and how much of the intro the home page
carries once writing sits below it.

## Calls made in this document

- CSS linked, not inlined, per separation of concerns. Only the pre-paint theme script is inlined.
- `/writing/` archive page added, because three posts on the home page would otherwise strand the rest.
- Latest three posts on home; all of them on `/writing/`.
- Posts are Markdown with frontmatter; the body is the only free-form field.
- Shiki for build-time dual-theme highlighting. Droppable, and the heaviest dependency.
- Work section hidden when empty; writing list shows an empty state.
- Sans prose, mono for the wordmark, labels and metadata. Flagged for your veto.
