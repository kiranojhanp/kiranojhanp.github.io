// Markdown-it plugin for accordion groups rendered by the <site-accordion>
// web component. Authoring syntax:
//
//   ::::accordion exclusive
//   :::item Question text with *inline markdown*
//   Answer paragraphs, lists, links, and code blocks.
//   :::
//   ::::
//
// The outer marker uses four colons and items use three, so nested items and
// code fences cannot close the wrong block.

const ACCORDION_OPEN = /^::::accordion(?:\s+(.*))?$/;
const ACCORDION_CLOSE = /^:{4,}$/;
const ITEM_OPEN = /^:::item(?:\s+(.*))?$/;
const ITEM_CLOSE = /^:::$/;
const FENCE_OPEN = /^(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^(`{3,}|~{3,})\s*$/;

function findClosingLine(state, startLine, endLine, closePattern) {
  let fence = null;

  for (let line = startLine + 1; line < endLine; line += 1) {
    if (state.sCount[line] < state.blkIndent) {
      return -1;
    }

    const pos = state.bMarks[line] + state.tShift[line];
    const max = state.eMarks[line];
    if (pos >= max) continue;

    const text = state.src.slice(pos, max).trim();

    if (fence) {
      const close = FENCE_CLOSE.exec(text);
      if (close && close[1][0] === fence.char && close[1].length >= fence.length) {
        fence = null;
      }
      continue;
    }

    if (state.sCount[line] - state.blkIndent >= 4) continue;

    const open = FENCE_OPEN.exec(text);
    if (open) {
      fence = { char: open[1][0], length: open[1].length };
      continue;
    }

    if (closePattern.test(text)) {
      return line;
    }
  }

  return -1;
}

function makeRule(mode) {
  const isAccordion = mode === 'accordion';
  const openPattern = isAccordion ? ACCORDION_OPEN : ITEM_OPEN;
  const closePattern = isAccordion ? ACCORDION_CLOSE : ITEM_CLOSE;

  return function accordionRule(state, startLine, endLine, silent) {
    if (state.sCount[startLine] - state.blkIndent >= 4) return false;

    const start = state.bMarks[startLine] + state.tShift[startLine];
    const max = state.eMarks[startLine];
    if (state.src.charCodeAt(start) !== 0x3a) return false;

    const firstLine = state.src.slice(start, max).trim();
    const open = openPattern.exec(firstLine);
    if (!open) return false;
    if (silent) return true;

    const params = (open[1] || '').trim();
    const closeLine = findClosingLine(state, startLine, endLine, closePattern);
    const closed = closeLine !== -1;
    const nextLine = closed ? closeLine : endLine;

    const oldParent = state.parentType;
    const oldLineMax = state.lineMax;
    state.parentType = isAccordion ? 'accordion' : 'accordion_item';
    state.lineMax = nextLine;

    if (isAccordion) {
      const openToken = state.push('accordion_open', 'site-accordion', 1);
      openToken.block = true;
      openToken.markup = '::::';
      openToken.info = params;
      openToken.map = [startLine, nextLine];

      state.md.block.tokenize(state, startLine + 1, nextLine);

      const closeToken = state.push('accordion_close', 'site-accordion', -1);
      closeToken.block = true;
      closeToken.markup = '::::';
      closeToken.map = [startLine + 1, nextLine];
    } else {
      const openToken = state.push('accordion_item_open', 'details', 1);
      openToken.block = true;
      openToken.markup = ':::';
      openToken.map = [startLine, nextLine];

      const summaryOpen = state.push('accordion_summary_open', 'summary', 1);
      summaryOpen.block = true;

      if (params) {
        const inlineToken = state.push('inline', '', 0);
        inlineToken.content = params;
        inlineToken.map = [startLine, startLine + 1];
        inlineToken.children = [];
      }

      const summaryClose = state.push('accordion_summary_close', 'summary', -1);
      summaryClose.block = true;

      state.md.block.tokenize(state, startLine + 1, nextLine);

      const closeToken = state.push('accordion_item_close', 'details', -1);
      closeToken.block = true;
      closeToken.markup = ':::';
      closeToken.map = [startLine + 1, nextLine];
    }

    state.parentType = oldParent;
    state.lineMax = oldLineMax;
    state.line = nextLine + (closed ? 1 : 0);
    return true;
  };
}

export function accordionPlugin(md) {
  const alt = ['paragraph', 'reference', 'blockquote', 'list'];
  md.block.ruler.before('fence', 'accordion', makeRule('accordion'), { alt });
  md.block.ruler.before('fence', 'accordion_item', makeRule('item'), { alt });

  md.renderer.rules.accordion_open = (tokens, index) => {
    const exclusive = /\bexclusive\b/.test(tokens[index].info || '');
    return `<site-accordion class="accordion"${exclusive ? ' exclusive' : ''}>\n`;
  };
  md.renderer.rules.accordion_close = () => '</site-accordion>\n';
  md.renderer.rules.accordion_item_open = () => '<details class="accordion-item">\n';
  md.renderer.rules.accordion_summary_open = () => '<summary class="accordion-summary">';
  md.renderer.rules.accordion_summary_close = () => '</summary>\n';
  md.renderer.rules.accordion_item_close = () => '</details>\n';
}
