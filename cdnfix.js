// CDN (XHTML via jsDelivr) helper: the world-map <img> is a plain tag, so load it through the base64 asset loader.
// v0.4.5: deferred until the game has booted (keeps the first download small).
(function () { var im = document.getElementById('wmapPic'); if (!im || typeof window.assetURL !== 'function') return; var n = 0;
  (function go() { if (!window.game && n++ < 600) return setTimeout(go, 500); setTimeout(function () { window.assetURL('assets/v04/worldmap.jpg').then(function (u) { im.src = u; }).catch(function () {}); }, 1500); })(); })();
