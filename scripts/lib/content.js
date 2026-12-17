import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

export class BuildError extends Error {}

export function fail(file, message) {
  throw new BuildError(`${file}: ${message}`);
}

function readJson(root, relative) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) fail(relative, 'file is missing');

  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (cause) {
    fail(relative, `could not be read — ${cause.message}`);
  }

  try {
    return JSON.parse(raw);
  } catch (cause) {
    fail(relative, `invalid JSON — ${cause.message}`);
  }
}

function requiredString(object, field, relative) {
  const value = object?.[field];
  if (typeof value !== 'string' || value.trim() === '') {
    fail(relative, `"${field}" must be a non-empty string`);
  }
  return value;
}

function optionalString(object, field, relative) {
  const value = object?.[field];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.trim() === '') {
    fail(relative, `"${field}" must be a non-empty string when present`);
  }
  return value;
}

function loadSite(root) {
  const relative = 'src/data/site.json';
  const site = readJson(root, relative);

  const loaded = {
    name: requiredString(site, 'name', relative),
    role: requiredString(site, 'role', relative),
    location: requiredString(site, 'location', relative),
    description: requiredString(site, 'description', relative),
    email: requiredString(site, 'email', relative),
    github: requiredString(site, 'github', relative),
    url: requiredString(site, 'url', relative).replace(/\/+$/, ''),
    intro: site.intro,
    nav: site.nav,
  };

  if (!Array.isArray(loaded.intro) || loaded.intro.length === 0) {
    fail(relative, '"intro" must be a non-empty array of paragraphs');
  }
  loaded.intro.forEach((paragraph, index) => {
    if (typeof paragraph !== 'string' || paragraph.trim() === '') {
      fail(relative, `"intro[${index}]" must be a non-empty string`);
    }
  });

  if (!Array.isArray(loaded.nav)) fail(relative, '"nav" must be an array');
  loaded.nav = loaded.nav.map((link, index) => {
    const where = `${relative} nav[${index}]`;
    requiredString(link, 'label', where);
    requiredString(link, 'href', where);
    const section = link.section ?? null;
    if (section !== null && typeof section !== 'string') {
      fail(where, '"section" must be a string when present');
    }
    const icon = optionalString(link, 'icon', where);
    if (icon !== null && !['github', 'email'].includes(icon)) {
      fail(where, `"icon" must be "github" or "email", got "${icon}"`);
    }
    return { label: link.label, href: link.href, section, icon };
  });

  return loaded;
}

function loadWork(root) {
  const relative = 'src/data/work.json';
  const work = readJson(root, relative);

  if (!Array.isArray(work)) fail(relative, 'must be an array of projects');

  return work.map((project, index) => {
    const where = `${relative} [${index}]`;
    return {
      name: requiredString(project, 'name', where),
      description: requiredString(project, 'description', where),
      url: requiredString(project, 'url', where),
      type: optionalString(project, 'type', where),
      year: optionalString(project, 'year', where),
      npm: optionalString(project, 'npm', where),
      brew: optionalString(project, 'brew', where),
      language: optionalString(project, 'language', where),
    };
  });
}

// YAML coerces unquoted `date: 2026-12-10` into a Date and silently rolls impossible
// values over (2026-13-45 becomes 2027-02-14). Validate the literal text instead.
function literalDate(raw, where) {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw);
  if (!frontmatter) fail(where, 'frontmatter block is missing');

  const line = frontmatter[1].split(/\r?\n/).find((entry) => /^date\s*:/.test(entry));
  if (!line) return null;

  let value = line.slice(line.indexOf(':') + 1).trim();
  if (/^(".*"|'.*')$/.test(value)) value = value.slice(1, -1);
  if (value === '') return null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    fail(where, `"date" must be YYYY-MM-DD, got "${value}"`);
  }

  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    fail(where, `"date" is not a real calendar date: "${value}"`);
  }

  return value;
}

const WORDS_PER_MINUTE = 220;

// Rough count from the Markdown source: code blocks are dropped, link text is
// kept, and syntax characters are not counted as words.
function readingTime(body) {
  const text = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[*_~]{1,3}/g, ' ')
    .trim();

  const words = text === '' ? 0 : text.split(/\s+/).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

function loadPosts(root) {
  const relative = 'src/posts';
  const directory = path.join(root, relative);
  if (!fs.existsSync(directory)) return [];

  const files = fs.readdirSync(directory).filter((file) => file.endsWith('.md')).sort();
  const seen = new Map();
  const posts = [];

  for (const file of files) {
    const where = `${relative}/${file}`;
    const slug = path.basename(file, '.md');

    if (seen.has(slug)) fail(where, `duplicate slug "${slug}" (also ${seen.get(slug)})`);

    const raw = fs.readFileSync(path.join(directory, file), 'utf8');

    let parsed;
    try {
      parsed = matter(raw);
    } catch (cause) {
      fail(where, `invalid frontmatter — ${cause.message}`);
    }
    const { data, content } = parsed;

    seen.set(slug, file);

    const title = requiredString(data, 'title', where);
    const summary = requiredString(data, 'summary', where);
    const date = literalDate(raw, where);
    if (!date) fail(where, '"date" must be a non-empty string');

    if (data.draft !== undefined && typeof data.draft !== 'boolean') {
      fail(where, '"draft" must be true or false');
    }
    if (data.draft === true) continue;

    posts.push({ slug, title, summary, date, body: content.trim(), readingTime: readingTime(content) });
  }

  posts.sort((a, b) => (a.date === b.date ? a.title.localeCompare(b.title) : b.date.localeCompare(a.date)));

  return posts;
}

export function loadContent(root) {
  return { site: loadSite(root), work: loadWork(root), posts: loadPosts(root) };
}
