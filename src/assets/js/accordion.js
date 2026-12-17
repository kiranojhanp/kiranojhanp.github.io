// <site-accordion> — reusable accordion enhancement for native <details>.
//
//   <site-accordion exclusive>
//     <details class="accordion-item">
//       <summary class="accordion-summary">Question</summary>
//       <p>Answer…</p>
//     </details>
//   </site-accordion>
//
// Without JavaScript the native <details> items still open and close. With it,
// panels animate between measured heights, `exclusive` keeps one item open at a
// time, and the light DOM stays untouched so site styles and Markdown content
// inherit normally.

(function () {
  var DURATION = 200;
  var FALLBACK_EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  class SiteAccordion extends HTMLElement {
    constructor() {
      super();
      this._boundClick = this._boundClick.bind(this);
      this.items = [];
    }

    connectedCallback() {
      if (this.items.length === 0) this.enhanceItems();
      this.addEventListener('click', this._boundClick);
    }

    disconnectedCallback() {
      this.removeEventListener('click', this._boundClick);
    }

    enhanceItems() {
      for (var i = 0; i < this.children.length; i += 1) {
        var child = this.children[i];
        if (child.tagName !== 'DETAILS') continue;
        var item = this.enhance(child);
        if (item) this.items.push(item);
      }
    }

    enhance(item) {
      item.classList.add('accordion-item');

      var summary = null;
      for (var i = 0; i < item.children.length; i += 1) {
        if (item.children[i].tagName === 'SUMMARY') {
          summary = item.children[i];
          break;
        }
      }
      if (!summary) return null;
      summary.classList.add('accordion-summary');

      var panel = null;
      for (var j = 0; j < item.children.length; j += 1) {
        if (item.children[j].classList.contains('accordion-panel')) {
          panel = item.children[j];
          break;
        }
      }

      if (!panel) {
        panel = document.createElement('div');
        panel.className = 'accordion-panel';
        var inner = document.createElement('div');
        inner.className = 'accordion-panel-inner';
        while (summary.nextSibling) inner.appendChild(summary.nextSibling);
        panel.appendChild(inner);
        item.appendChild(panel);
      }

      item._panel = panel;
      item._animation = null;
      item._open = item.hasAttribute('open');
      item.classList.toggle('is-open', item._open);
      return item;
    }

    _boundClick(event) {
      if (event.button !== undefined && event.button !== 0) return;
      var summary = event.target.closest ? event.target.closest('summary') : null;
      if (!summary) return;

      var item = summary.parentElement;
      if (!item || item.tagName !== 'DETAILS' || this.items.indexOf(item) === -1) return;

      event.preventDefault();
      this.toggle(item);
    }

    get easeOut() {
      var value = getComputedStyle(this).getPropertyValue('--ease-out').trim();
      return value || FALLBACK_EASE_OUT;
    }

    closeOthers(except) {
      for (var i = 0; i < this.items.length; i += 1) {
        var item = this.items[i];
        if (item !== except && item._open) this.toggle(item, false);
      }
    }

    toggle(item, open) {
      if (open === undefined) open = !item._open;
      if (item._open === open) return;

      var panel = item._panel;
      if (!panel) return;

      if (reduceMotion.matches || !panel.animate) {
        if (item._animation) {
          item._animation.cancel();
          item._animation = null;
        }
        item._open = open;
        item.open = open;
        item.classList.toggle('is-open', open);
        if (open && this.hasAttribute('exclusive')) this.closeOthers(item);
        return;
      }

      var current = item._animation;
      var wasRenderedOpen = item.hasAttribute('open');
      var measuredHeight = panel.getBoundingClientRect().height;
      var measuredOpacity = parseFloat(getComputedStyle(panel).opacity);
      if (Number.isNaN(measuredOpacity)) measuredOpacity = 1;

      if (current) current.cancel();
      item._animation = null;
      item._open = open;

      var fromHeight = (current || wasRenderedOpen) && measuredHeight > 0 ? measuredHeight : 0;
      var fromOpacity = current ? measuredOpacity : open ? 0 : measuredOpacity;
      var animation;

      if (open) {
        if (this.hasAttribute('exclusive')) this.closeOthers(item);
        item.open = true;
        item.classList.add('is-open');

        animation = panel.animate(
          [
            { height: fromHeight + 'px', opacity: fromOpacity },
            { height: panel.scrollHeight + 'px', opacity: 1 },
          ],
          { duration: DURATION, easing: this.easeOut, fill: 'both' },
        );
        item._animation = animation;
        animation.finished
          .then(function () {
            if (item._animation !== animation) return;
            item._animation = null;
            if (item._open) animation.cancel();
          })
          .catch(function () {});
      } else {
        item.classList.remove('is-open');
        var startHeight = measuredHeight > 0 ? measuredHeight : panel.scrollHeight;

        animation = panel.animate(
          [
            { height: startHeight + 'px', opacity: measuredOpacity },
            { height: '0px', opacity: 0 },
          ],
          { duration: DURATION, easing: this.easeOut, fill: 'both' },
        );
        item._animation = animation;
        animation.finished
          .then(function () {
            if (item._animation !== animation) return;
            item._animation = null;
            if (!item._open) {
              item.open = false;
              animation.cancel();
            }
          })
          .catch(function () {});
      }
    }
  }

  if (!customElements.get('site-accordion')) {
    customElements.define('site-accordion', SiteAccordion);
  }
})();
