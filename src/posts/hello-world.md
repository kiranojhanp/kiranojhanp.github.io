---
title: Hello, world
date: 2026-12-10
summary: Why this site is generated rather than written, and how the build works.
---

This site is not a hand-written HTML file. Content lives in data files and Markdown, presentation lives in Handlebars templates and CSS, and a shell script renders the whole thing before GitHub Actions publishes it.

## Why

A single page is easy to write by hand and painful to maintain. Every new project means editing markup. Every heading change means editing the same block twice.

Now a project is one object:

```json
{
  "name": "Yeti",
  "description": "A small schema language compiler",
  "url": "https://github.com/kiranojhanp/yeti",
  "type": "open source"
}
```

And a post is one file. This one.

## How the build works

`build.sh` cleans the output directory and calls `scripts/build.js`, which loads the data, renders the Markdown, wraps each page in the layout, and writes `_site`.

```bash
npm ci
./build.sh
npm run serve
```

Nothing is committed from `_site`. The workflow on `main` runs the same script and uploads the result.

## What is next

More writing, and probably a feed once there is enough of it to justify one.
