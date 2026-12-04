/* Scroll motion: fade-and-rise reveals, image settle, slow hero drift, nav rule.
   Does nothing (and leaves everything visible) for reduced-motion users or without IntersectionObserver. */
(function () {
  var root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  root.classList.add('js');

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

  function register(el, i) {
    if (el.__rv) return; el.__rv = true;
    el.style.setProperty('--d', Math.min(i, 5) * 90 + 'ms');
    io.observe(el);
  }
  function scan(scope) {
    var groups = new Map();
    (scope || document).querySelectorAll('[data-reveal]').forEach(function (el) {
      var p = el.parentElement, n = groups.get(p) || 0; groups.set(p, n + 1); register(el, n);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    scan();
    // Product cards are built by app.js after the page loads: reveal them too.
    var grid = document.getElementById('grid');
    if (grid) new MutationObserver(function () {
      [].forEach.call(grid.children, function (c, i) { if (!c.hasAttribute('data-reveal')) c.setAttribute('data-reveal', ''); register(c, i); });
    }).observe(grid, { childList: true });

    var hero = document.querySelector('.media-hero img.photo'), nav = document.querySelector('.nav'), ticking = false;
    function frame() {
      var y = window.scrollY;
      if (nav) nav.classList.toggle('scrolled', y > 8);
      if (hero && y < window.innerHeight * 1.2) hero.style.setProperty('--py', (y * 0.12).toFixed(1) + 'px');
      ticking = false;
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
    frame();
  });
})();
