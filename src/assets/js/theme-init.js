// Resolves the theme before first paint. Inlined into <head> by the build.
(function () {
  try {
    var stored = localStorage.getItem('theme');
    var theme = stored === 'light' || stored === 'dark'
      ? stored
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
  } catch (error) {
    // Storage blocked: leave data-theme unset and let the CSS media query decide.
  }
})();
