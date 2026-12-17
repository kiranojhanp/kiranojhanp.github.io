// Collapses Selected work and Writing to the first three rows until "N more" is pressed.
(function () {
  var LIMIT = 3;

  function init(list, button) {
    if (!list || !button) return;

    var hidden = list.children.length - LIMIT;
    if (hidden < 1) return;

    var moreLabel = hidden + ' more';
    var hideLabel = 'hide';

    function set(expanded) {
      list.classList.toggle('is-collapsed', !expanded);
      button.textContent = expanded ? hideLabel : moreLabel;
      button.setAttribute('aria-expanded', String(expanded));
    }

    set(false);
    button.hidden = false;

    button.addEventListener('click', function () {
      set(button.getAttribute('aria-expanded') !== 'true');
    });
  }

  init(document.querySelector('[data-work-list]'), document.querySelector('[data-work-toggle]'));
  init(document.querySelector('[data-writing-list]'), document.querySelector('[data-writing-toggle]'));
})();
