// Collapses Selected work and Writing to the first three rows until "N more" is pressed.
(function () {
  var LIMIT = 3;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var easeOut =
    getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() ||
    'ease-out';

  function reveal(list) {
    if (reduceMotion.matches) return;
    var extra = Array.prototype.slice.call(list.children, LIMIT);
    extra.forEach(function (item, index) {
      if (typeof item.animate !== 'function') return;
      item.animate(
        [
          { opacity: 0, transform: 'translateY(-4px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        {
          duration: 180,
          delay: index * 35,
          easing: easeOut,
          fill: 'backwards',
        }
      );
    });
  }

  function init(list, button, one, many) {
    if (!list || !button) return;

    var hidden = list.children.length - LIMIT;
    if (hidden < 1) return;

    var moreLabel = hidden + ' more';
    var hideLabel = 'hide';
    var moreAria = 'Show ' + hidden + ' more ' + (hidden === 1 ? one : many);
    var hideAria = 'Show fewer ' + many;

    function set(expanded) {
      list.classList.toggle('is-collapsed', !expanded);
      button.textContent = expanded ? hideLabel : moreLabel;
      button.setAttribute('aria-expanded', String(expanded));
      button.setAttribute('aria-label', expanded ? hideAria : moreAria);
    }

    set(false);
    button.hidden = false;

    button.addEventListener('click', function () {
      var expanded = button.getAttribute('aria-expanded') !== 'true';
      set(expanded);
      if (expanded) reveal(list);
    });
  }

  init(
    document.querySelector('[data-work-list]'),
    document.querySelector('[data-work-toggle]'),
    'project',
    'projects'
  );
  init(
    document.querySelector('[data-writing-list]'),
    document.querySelector('[data-writing-toggle]'),
    'post',
    'posts'
  );
})();
