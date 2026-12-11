// CDN (XHTML via jsDelivr) helper: the world-map <img> is a plain tag, so load it through the base64 asset loader.
// v0.4.6: only when the map is first opened (or after 90 s of play), so it never competes with the first download.
(function () { var im = document.getElementById('wmapPic'), box = document.getElementById('wmap'); if (!im || !box) return; var done = false, t0 = Date.now();
  function load() { if (done || typeof window.assetURL !== 'function') return; done = true; window.assetURL('assets/v04/worldmap.jpg').then(function (u) { im.src = u; }).catch(function () { done = false; }); }
  var iv = setInterval(function () { if (done) return clearInterval(iv); if (!box.classList.contains('hidden') || (window.game && Date.now() - t0 > 90000)) load(); }, 400); })();
