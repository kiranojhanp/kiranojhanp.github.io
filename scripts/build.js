import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BuildError, loadContent } from './lib/content.js';
import { createMarkdown } from './lib/markdown.js';
import { createTemplates } from './lib/templates.js';
import { copyTree, readText, write } from './lib/files.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, '_site');

// Renamed posts keep their old URLs working.
const POST_REDIRECTS = {
  'why-i-built-pgbuddy': 'you-probably-dont-need-an-orm-in-2026',
  'why-i-built-signalry': 'signals-are-all-you-need',
  'let-the-schema-be-the-source': 'stop-letting-your-orm-own-the-schema',
};

async function build() {
  const { site, work, posts } = loadContent(root);
  const renderBody = await createMarkdown();
  const render = createTemplates(root);

  const themeInit = readText(path.join(root, 'src/assets/js/theme-init.js'));
  const published = posts.map((post) => {
    const env = {};
    const html = renderBody(post.body, env);
    return { ...post, html, headings: env.headings ?? [] };
  });
  const written = [];

  // A section with nothing in it should not appear in the navigation, and its
  // page should not be written at all.
  const hasPosts = published.length > 0;
  const nav = site.nav.filter((link) => link.section !== 'writing' || hasPosts);
  const siteData = { ...site, nav };

  const page = (name, context, meta) =>
    render(name, { site: siteData, themeInit, ...context }, meta);

  written.push(
    write(
      path.join(output, 'index.html'),
      page('home', { work, posts: published, currentSection: 'home' }, {
        title: `${site.name} | ${site.role}`,
        description: site.description,
        canonical: `${site.url}/`,
        ogType: 'website',
      }),
    ),
  );

  if (hasPosts) {
    // Keep the old writing index URL working without keeping a second post list.
    written.push(
      write(
        path.join(output, 'writing', 'index.html'),
        `<!doctype html>
<html lang="en-AU">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <meta http-equiv="refresh" content="0; url=/#writing">
    <link rel="canonical" href="${site.url}/#writing">
    <title>Writing | ${site.name}</title>
    <script>location.replace("/#writing");</script>
  </head>
  <body>
    <p>Writing has moved to <a href="/#writing">the home page</a>.</p>
  </body>
</html>
`,
      ),
    );
  }

  for (const post of published) {
    written.push(
      write(
        path.join(output, 'writing', post.slug, 'index.html'),
        page('post', { post, currentSection: 'writing' }, {
          title: `${post.title} | ${site.name}`,
          description: post.summary,
          canonical: `${site.url}/writing/${post.slug}/`,
          ogType: 'article',
        }),
      ),
    );
  }

  for (const [from, to] of Object.entries(POST_REDIRECTS)) {
    if (!published.some((post) => post.slug === to)) {
      throw new BuildError(`redirect target "${to}" is missing for "${from}"`);
    }
    const target = `/writing/${to}/`;
    written.push(
      write(
        path.join(output, 'writing', from, 'index.html'),
        `<!doctype html>
<html lang="en-AU">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <meta http-equiv="refresh" content="0; url=${target}">
    <link rel="canonical" href="${site.url}${target}">
    <title>Redirecting | ${site.name}</title>
    <script>location.replace(${JSON.stringify(target)} + location.hash);</script>
  </head>
  <body>
    <p>This post has moved to <a href="${target}">${target}</a>.</p>
  </body>
</html>
`,
      ),
    );
  }

  copyTree(path.join(root, 'src/assets'), path.join(output, 'assets'));
  copyTree(path.join(root, 'src/static'), output);

  console.log(`  ${published.length} post${published.length === 1 ? '' : 's'}, ${work.length} project${work.length === 1 ? '' : 's'}`);
  for (const file of written) console.log(`  ${path.relative(root, file)}`);
}

build().catch((error) => {
  if (error instanceof BuildError) {
    console.error(`build failed — ${error.message}`);
  } else {
    console.error('build failed —', error);
  }
  process.exit(1);
});
