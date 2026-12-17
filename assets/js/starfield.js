// Fixed background layers: a static starfield and a generated grain tile.
(function () {
  var canvas = document.querySelector('[data-starfield]');
  var grain = document.querySelector('[data-grain]');

  if (grain) {
    var grainCanvas = document.createElement('canvas');
    var size = 256;
    grainCanvas.width = size;
    grainCanvas.height = size;
    var grainContext = grainCanvas.getContext('2d');

    if (grainContext) {
      var image = grainContext.createImageData(size, size);
      var pixels = image.data;

      for (var i = 0; i < pixels.length; i += 4) {
        var value = Math.floor(Math.random() * 255);
        pixels[i] = value;
        pixels[i + 1] = value;
        pixels[i + 2] = value;
        pixels[i + 3] = 255;
      }

      grainContext.putImageData(image, 0, 0);
      grain.style.backgroundImage = 'url("' + grainCanvas.toDataURL('image/png') + '")';
    }
  }

  if (!canvas) return;
  var context = canvas.getContext('2d');
  if (!context) return;

  var COUNT = 80;
  var MIN_RADIUS = 0.3;
  var MAX_RADIUS = 1.5;
  var stars = [];
  var width = 0;
  var height = 0;
  var frame = 0;

  function createStars() {
    for (var i = 0; i < COUNT; i += 1) {
      stars.push({
        x: Math.random(),
        y: Math.random(),
        radius: Math.random() * (MAX_RADIUS - MIN_RADIUS) + MIN_RADIUS,
        opacity: 0.7 * Math.random() + 0.1,
      });
    }
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#ffffff';

    for (var i = 0; i < stars.length; i += 1) {
      var star = stars[i];
      context.globalAlpha = star.opacity;
      context.beginPath();
      context.arc(star.x * width, star.y * height, star.radius, 0, Math.PI * 2);
      context.fill();
    }

    context.globalAlpha = 1;
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    if (rect.width === width && rect.height === height) return;

    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  function onResize() {
    if (frame) return;
    frame = window.requestAnimationFrame(function () {
      frame = 0;
      resize();
    });
  }

  createStars();
  resize();
  window.addEventListener('resize', onResize);
})();
