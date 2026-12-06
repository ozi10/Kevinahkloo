// Umami Cloud analytics: cookie-free page views and a few named events. No personal data is ever sent
// (no names, phones, emails or order ids). The website id comes from the server (UMAMI_WEBSITE_ID), so dev and live
// report to different Umami sites. Does nothing on localhost or when no id is set.
(function () {
  var q = [], ready = false;
  function send(name, data) { try { window.umami.track(name, data); } catch (e) {} }
  window.khTrack = function (name, data) { if (ready) send(name, data); else q.push([name, data]); };
  var h = location.hostname;
  if (h === "localhost" || h === "127.0.0.1" || h === "[::1]") return;
  fetch("/api/config", { headers: { Accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (c) {
      if (!c || !c.umami) return;
      var s = document.createElement("script");
      s.defer = true;
      s.src = "https://cloud.umami.is/script.js";
      s.setAttribute("data-website-id", c.umami);
      s.setAttribute("data-do-not-track", "true");
      s.onload = function () { ready = true; q.splice(0).forEach(function (e) { send(e[0], e[1]); }); };
      document.head.appendChild(s);
    })
    .catch(function () {});
})();
