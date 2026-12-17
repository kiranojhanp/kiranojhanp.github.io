import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BuildError, loadContent } from './lib/content.js';
import { createMarkdown } from './lib/markdown.js';
import { createTemplates } from './lib/templates.js';
import { copyTree, readText, write } from './lib/files.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, '_site');

async function build() {
  const { site, work, posts } = loadContent(root);
  const renderBody = await createMarkdown();
  const render = createTemplates(root);

  const themeInit = readText(path.join(root, 'src/assets/js/theme-init.js'));
  const published = posts.map((post) => ({ ...post, html: renderBody(post.body) }));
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
      page('home', { work, latestPosts: published.slice(0, 3), currentSection: 'home' }, {
        title: `${site.name} | AI developer`,
        description: site.description,
        canonical: `${site.url}/`,
        ogType: 'website',
      }),
    ),
  );

  if (hasPosts) {
    written.push(
      write(
        path.join(output, 'writing/index.html'),
        page('writing', { posts: published, currentSection: 'writing' }, {
          title: `Writing | ${site.name}`,
          description: `Notes on software, tools and craft by ${site.name}.`,
          canonical: `${site.url}/writing/`,
          ogType: 'website',
        }),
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
