import fs from 'node:fs';
import path from 'node:path';
import Handlebars from 'handlebars';

const DATES = new Intl.DateTimeFormat('en-AU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function registerPartials(directory) {
  for (const file of fs.readdirSync(directory)) {
    if (!file.endsWith('.hbs')) continue;
    const name = path.basename(file, '.hbs');
    Handlebars.registerPartial(name, fs.readFileSync(path.join(directory, file), 'utf8'));
  }
}

function compilePages(directory) {
  const pages = new Map();
  for (const file of fs.readdirSync(directory)) {
    if (!file.endsWith('.hbs')) continue;
    const name = path.basename(file, '.hbs');
    const source = fs.readFileSync(path.join(directory, file), 'utf8');
    pages.set(name, Handlebars.compile(source, { strict: true }));
  }
  return pages;
}

export function createTemplates(root) {
  Handlebars.registerHelper('asset', (file) => `/assets/${file}`);
  Handlebars.registerHelper('postUrl', (slug) => `/writing/${slug}/`);
  Handlebars.registerHelper('eq', (left, right) => left === right);
  Handlebars.registerHelper('formatDate', (date) => DATES.format(new Date(`${date}T00:00:00Z`)));
  Handlebars.registerHelper('currentYear', () => new Date().getFullYear());

  registerPartials(path.join(root, 'src/partials'));
  const pages = compilePages(path.join(root, 'src/pages'));
  const layout = Handlebars.compile(readLayout(root), { strict: true });

  return function render(pageName, context, meta) {
    const page = pages.get(pageName);
    if (!page) throw new Error(`unknown page template "${pageName}"`);
    return layout({ ...context, ...meta, body: page(context) });
  };
}

function readLayout(root) {
  return fs.readFileSync(path.join(root, 'src/layouts/base.hbs'), 'utf8');
}
