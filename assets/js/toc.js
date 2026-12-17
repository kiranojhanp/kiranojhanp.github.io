// Table of contents: floating minimap, hover/tap disclosure and scroll spy.
(function () {
  var headings = Array.prototype.slice.call(
    document.querySelectorAll('.prose h2[id], .prose h3[id]')
  );
  if (!headings.length) return;

  var toc = document.querySelector('[data-toc]');
  var trigger = toc && toc.querySelector('[data-toc-trigger]');
  var bars = toc ? Array.prototype.slice.call(toc.querySelectorAll('[data-toc-bar]')) : [];
  var links = Array.prototype.slice.call(document.querySelectorAll('[data-toc-link]'));

  function syncTrigger() {
    if (!toc || !trigger) return;
    var open = toc.classList.contains('is-open') || toc.matches(':hover');
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function setPinned(open) {
    if (!toc) return;
    toc.classList.toggle('is-open', open);
    syncTrigger();
  }

  if (toc && trigger) {
    trigger.addEventListener('click', function () {
      setPinned(!toc.classList.contains('is-open'));
    });

    toc.addEventListener('pointerenter', function (event) {
      if (event.pointerType === 'mouse') syncTrigger();
    });

    toc.addEventListener('pointerleave', function (event) {
      if (event.pointerType === 'mouse') syncTrigger();
    });

    toc.addEventListener('focusout', function (event) {
      if (!toc.contains(event.relatedTarget)) setPinned(false);
    });

    document.addEventListener('pointerdown', function (event) {
      if (!toc.contains(event.target)) setPinned(false);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      if (!toc.classList.contains('is-open') && !toc.contains(document.activeElement)) return;
      setPinned(false);
      trigger.focus();
    });
  }

  var activeId = null;
  var ticking = false;
  var OFFSET = 96;

  function flashHeading(id) {
    var heading = document.getElementById(id);
    if (!heading) return;
    heading.classList.remove('is-toc-target');
    // Restart the colour transition when the same link is clicked twice.
    void heading.offsetWidth;
    heading.classList.add('is-toc-target');
    window.setTimeout(function () {
      heading.classList.remove('is-toc-target');
    }, 900);
  }

  function update() {
    ticking = false;
    var current = headings[0];
    var atBottom =
      window.scrollY > 0 &&
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

    if (atBottom) {
      current = headings[headings.length - 1];
    } else {
      for (var i = 0; i < headings.length; i++) {
        if (headings[i].getBoundingClientRect().top <= OFFSET) current = headings[i];
        else break;
      }
    }

    if (current.id === activeId) return;
    activeId = current.id;

    var activeIndex = headings.indexOf(current);
    bars.forEach(function (bar, index) {
      bar.classList.toggle('is-active', index === activeIndex);
    });

    links.forEach(function (link) {
      var active = link.getAttribute('href') === '#' + current.id;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  function requestUpdate() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  links.forEach(function (link) {
    link.addEventListener('click', function (event) {
      var href = link.getAttribute('href') || '';
      if (href.charAt(0) !== '#') return;
      var id = decodeURIComponent(href.slice(1));
      var heading = document.getElementById(id);
      if (!heading) return;

      // Pointer activation can close the floating panel; keyboard users keep it
      // open and can leave with Escape, which returns focus to the trigger.
      if (event.detail > 0) setPinned(false);

      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      heading.scrollIntoView({
        behavior: reduceMotion.matches ? 'auto' : 'smooth',
        block: 'start',
      });
      if (window.history && window.history.pushState) {
        window.history.pushState(null, '', '#' + id);
      }
      flashHeading(id);
      requestUpdate();
    });
  });

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('hashchange', requestUpdate);
  window.addEventListener('popstate', requestUpdate);
  window.addEventListener('load', requestUpdate);
  update();
})();
