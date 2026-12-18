# kiranojhanp.github.io

Personal site. Built with [Hugo](https://gohugo.io/) and deployed to GitHub Pages on push to `main`.

## How it is put together

| Concern | Lives in |
| --- | --- |
| Content | `content/writing/*.md`, `data/*.json` |
| Templates | `layouts/` |
| Styles | `assets/css/` |
| Behaviour | `assets/js/` |
| Static assets | `static/` |
| Build | `hugo.yaml` |

## Local development

Requires Hugo 0.172 or newer.

```bash
hugo server                  # http://localhost:1313/
hugo server -D               # include drafts
hugo --cleanDestinationDir   # writes _site/
```

`_site/` is generated and ignored. Nothing in it is committed.

## Assets

CSS and JavaScript live in `assets/`. Hugo Pipes bundles `tokens.css`, `base.css` and
`components.css` into one minified, fingerprinted stylesheet, and minifies and
fingerprints each script. Page-specific files load only where needed:

- `explainers.css` and `explainers.js`: posts with `explainers: true` in front matter
- `chroma.css`: pages containing fenced code blocks
- `accordion.js`: pages using the `accordion` shortcode
- `work-toggle.js`: the home page
- `toc.js`: posts

## Adding a project

Append an object to `data/work.json`:

```json
{
  "name": "prapti",
  "description": "A type-safe HTTP client with runtime schema validation",
  "url": "https://github.com/kiranojhanp/prapti",
  "type": "open source",
  "year": "2026"
}
```

`name`, `description` and `url` are required. `type`, `year`, `npm`, `brew` and `language` are optional.

## Writing a post

Create `content/writing/<slug>.md`. The slug is the filename and the URL is `/writing/<slug>/`.

```md
---
title: A title
date: 2026-12-10
summary: One sentence that appears in the list.
draft: false
---

Body in Markdown.
```

`title`, `date` and `summary` are required. Set `draft: true` to keep a post out of the build. Posts are listed on the home page. Like Selected work, the list shows three rows until the more button reveals the rest. The old `/writing/` route redirects to `/#writing` for existing links. Renamed posts keep working via `aliases` in their front matter.

## Markdown

Hugo uses Goldmark (CommonMark plus the GFM pieces worth having):

- tables, wrapped in `.table-scroll` for horizontal scrolling, with alignment
- strikethrough, bare-URL autolinks, nested lists, raw HTML
- task lists (`- [ ]` / `- [x]`), rendered as disabled checkboxes
- footnotes (`[^1]` with the definition below), with back-references
- typographer substitutions (curly quotes, dashes, ellipses)
- fenced code highlighted at build time by Chroma in GitHub light and dark themes

Not enabled, by choice: definition lists, `==mark==`, subscript, superscript and math.
Goldmark extras are configured in `hugo.yaml`; highlighting styles live in
`assets/css/chroma.css`. Regenerate that file with:

```bash
hugo gen chromastyles --style=github --mode=light
hugo gen chromastyles --style=github --mode=dark --modeSelector
```

The committed `chroma.css` combines those outputs, scoping the dark rules to the
site's `html[data-theme="dark"]` attribute with a `prefers-color-scheme` fallback to
match the rest of the theme CSS.

Heading ids are generated in `layouts/_markup/render-heading.html` with the same
percent-encoded slugs the old build used, so existing links to headings keep working.
A `#` heading inside the body is demoted to `h2`, because the post title is the page's
only `h1`. Start at `##` and the output is unchanged. The table of contents collects
`h2` and `h3` headings.

### Generated SQL from Yeti

The PostgreSQL block in `stop-letting-your-orm-own-the-schema.md` was generated from
its `yeti blog` schema with the Yeti packages and is checked in as ordinary SQL. It is
not regenerated during the Hugo build (Hugo has no JavaScript plugin step). To change
it, update the schema block and regenerate the SQL with Yeti, then paste the result
into the `sql` fence. Chroma has no Yeti lexer, so `layouts/_markup/render-codeblock.html`
routes `yeti` fences through `layouts/partials/highlight-yeti.html`. The tokenizer
mirrors the Yeti web app's language definition and emits Chroma token classes (`k`,
`nb`, `nd`, `s1`, `mi`, `c1`).

### Accordions

For FAQ-style sections, use the `accordion` and `item` shortcodes from
`layouts/shortcodes/`:

```md
{{< accordion "exclusive" >}}
{{< item "Question?" >}}
Answer in Markdown.
{{< /item >}}
{{< /accordion >}}
```

This renders `<site-accordion>` (the reusable web component in
`assets/js/accordion.js`) around native `<details>` elements. Without
JavaScript the items still open natively; with it, panels animate, `exclusive` keeps
one item open at a time, and keyboard behavior stays native. Add `accordion.js` and
the accordion styles from `components.css` to any other page that needs it.

## Deploying

Push to `main`. The workflow installs Hugo, runs `hugo --cleanDestinationDir`, and
publishes `_site` to GitHub Pages.

## When the build fails

Invalid YAML or JSON and an unparsable date are reported by Hugo with the file named.
`layouts/partials/validate-content.html` also fails the build when a required field
is missing from `data/site.json`, `data/work.json` or a post's front matter.
