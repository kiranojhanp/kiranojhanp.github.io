import MarkdownIt from 'markdown-it';
import { createHighlighter } from 'shiki';

const THEMES = { light: 'github-light', dark: 'github-dark' };

const LANGS = [
  'bash',
  'css',
  'diff',
  'html',
  'javascript',
  'json',
  'markdown',
  'typescript',
  'yaml',
];

const ALIASES = {
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  md: 'markdown',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
};

function resolveLang(highlighter, lang) {
  if (!lang) return null;
  const name = ALIASES[lang] || lang;
  return highlighter.getLoadedLanguages().includes(name) ? name : null;
}

export async function createMarkdown() {
  const highlighter = await createHighlighter({
    themes: Object.values(THEMES),
    langs: LANGS,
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
  });

  return (markdown) => md.render(markdown);
}
