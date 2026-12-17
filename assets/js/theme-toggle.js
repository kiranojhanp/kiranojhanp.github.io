// Theme toggle behaviour. The markup contract is [data-theme-toggle] with a stable
// label and aria-pressed; the icon shows the theme the press will switch to.
(function () {
  var root = document.documentElement;
  var button = document.querySelector('[data-theme-toggle]');
  if (!button) return;

  var system = window.matchMedia('(prefers-color-scheme: dark)');
  var metas = document.querySelectorAll('meta[name="theme-color"]');
  var CHROME = { light: '#fafafa', dark: '#0d0d0c' };

  function current() {
    return root.dataset.theme || (system.matches ? 'dark' : 'light');
  }

  function stored() {
    try {
      return localStorage.getItem('theme');
    } catch (error) {
      return null;
    }
  }

  function apply(theme) {
    root.dataset.theme = theme;
    button.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', CHROME[theme]);
  }

  button.addEventListener('click', function () {
    var next = current() === 'dark' ? 'light' : 'dark';
    apply(next);
    try {
      localStorage.setItem('theme', next);
    } catch (error) {
      // Keep the choice for this page view only.
    }
  });

  function followSystem(event) {
    if (stored()) return;
    apply(event.matches ? 'dark' : 'light');
  }

  if (system.addEventListener) system.addEventListener('change', followSystem);
  else if (system.addListener) system.addListener(followSystem);

  apply(current());

  // Enable the colour transition only after the first paint.
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      root.classList.add('theme-ready');
    });
  });
})();
