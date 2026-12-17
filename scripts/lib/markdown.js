import fs from 'node:fs';
import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import footnote from 'markdown-it-footnote';
import taskLists from 'markdown-it-task-lists';
import { createHighlighter } from 'shiki';
import { accordionPlugin } from './accordion.js';
import { hydrateYetiCodeBlocks } from './yeti.js';

const THEMES = { light: 'github-light', dark: 'github-dark' };

const LANGS = [
  'bash',
  'c',
  'cpp',
  'csharp',
  'css',
  'diff',
  'dockerfile',
  'go',
  'graphql',
  'html',
  'java',
  'javascript',
  'json',
  'jsx',
  'kotlin',
  'markdown',
  'php',
  'python',
  'ruby',
  'rust',
  'sql',
  'svelte',
  'swift',
  'toml',
  'tsx',
  'typescript',
  'vue',
  'xml',
  'yaml',
];

const ALIASES = {
  js: 'javascript',
  ts: 'typescript',
  md: 'markdown',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
};

// Shiki does not ship a Yeti grammar, so schema blocks use this small local one.
const YETI_GRAMMAR = JSON.parse(
  fs.readFileSync(new URL('./yeti.tmLanguage.json', import.meta.url), 'utf8'),
);

function resolveLang(highlighter, lang) {
  if (!lang) return null;
  const name = ALIASES[lang] || lang;
  return highlighter.getLoadedLanguages().includes(name) ? name : null;
}

function inlineText(token) {
  let text = '';
  for (const child of token.children ?? []) {
    if (child.type === 'text' || child.type === 'code_inline') text += child.content;
    else if (child.type === 'softbreak' || child.type === 'hardbreak') text += ' ';
  }
  return text.trim();
}

export async function createMarkdown() {
  const highlighter = await createHighlighter({
    themes: Object.values(THEMES),
    langs: [...LANGS, YETI_GRAMMAR],
  });

  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: true,
    highlight(code, lang) {
      const name = resolveLang(highlighter, lang);
      if (!name) return null;
      try {
        return highlighter.codeToHtml(code.replace(/\n$/, ''), { lang: name, themes: THEMES });
      } catch {
        return null;
      }
    },
  })
    .use(taskLists, { enabled: false, label: false })
    .use(footnote)
    .use(accordionPlugin);

  // The post page supplies the h1, so a body-level h1 is demoted rather than
  // giving the page two of them. Registered before the anchor plugin so the
  // demoted heading still gets an id.
  md.core.ruler.push('demote-heading-one', (state) => {
    for (const token of state.tokens) {
      if (token.tag === 'h1' && token.type.startsWith('heading_')) token.tag = 'h2';
    }
  });

  md.use(anchor, {
    level: [2, 3],
    permalink: false,
    tabIndex: false,
  });

  // Collect h2/h3 headings for the table of contents. Registered after the
  // anchor plugin so every heading already has its id.
  md.core.ruler.push('collect-toc', (state) => {
    const headings = [];
    for (let i = 0; i < state.tokens.length; i++) {
      const token = state.tokens[i];
      if (token.type !== 'heading_open') continue;
      const level = Number(token.tag.slice(1));
      if (level !== 2 && level !== 3) continue;
      const id = token.attrGet('id');
      const inline = state.tokens[i + 1];
      if (!id || !inline) continue;
      headings.push({ level, id, text: inlineText(inline) });
    }
    state.env.headings = headings;
  });

  // Tables scroll on their own instead of widening the page, which needs a wrapper
  // element that markdown-it does not emit.
  const token = (tokens, index, options, _env, self) => self.renderToken(tokens, index, options);
  md.renderer.rules.table_open = (...args) => `<div class="table-scroll">\n${token(...args)}`;
  md.renderer.rules.table_close = (...args) => `${token(...args)}\n</div>`;

  return (markdown, env = {}) => md.render(hydrateYetiCodeBlocks(markdown), env);
}
