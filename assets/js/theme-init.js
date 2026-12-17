// Resolves the theme before first paint. Inlined into <head> by the build.
(function () {
  var CHROME = { light: '#fafafa', dark: '#0d0d0c' };

  var theme;
  try {
    var stored = localStorage.getItem('theme');
    theme = stored === 'light' || stored === 'dark'
      ? stored
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
  } catch (error) {
    // Storage blocked: leave data-theme unset and let the CSS media query decide.
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  var metas = document.querySelectorAll('meta[name="theme-color"]');
  for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', CHROME[theme]);
})();
