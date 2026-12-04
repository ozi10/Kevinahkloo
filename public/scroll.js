/* Scroll motion helper.
   Browsers with scroll-linked animations (animation-timeline: view()) animate entirely in CSS and replay on
   every scroll pass; this script then only marks the shop's product cards (built by app.js after load) so
   they join the same animation. Without that support it toggles .in as items enter and leave the viewport,
   so the reveal still replays. Reduced motion: no animation anywhere. */
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var native = !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: view()'));
  var fallback = !reduce && !native && 'IntersectionObserver' in window;
  var io = null;
  if (fallback) {
    document.documentElement.classList.add('js');
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('in', e.isIntersecting); });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  }
  function watch(el, i) {
    if (!io || el.__rv) return; el.__rv = true;
    el.style.transitionDelay = Math.min(i, 3) * 80 + 'ms';
    io.observe(el);
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (io) {
      var n = new Map();
      document.querySelectorAll('[data-reveal]').forEach(function (el) { var p = el.parentElement, k = n.get(p) || 0; n.set(p, k + 1); watch(el, k); });
    }
    var grid = document.getElementById('grid');
    if (grid && !reduce) new MutationObserver(function () {
      [].forEach.call(grid.children, function (c, i) { c.setAttribute('data-reveal', ''); watch(c, i); });
    }).observe(grid, { childList: true });
  });
})();
