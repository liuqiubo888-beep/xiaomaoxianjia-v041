// CDN (XHTML via jsDelivr) helper: the world-map <img> is a plain tag, so load it through the base64 asset loader.
(function () { var im = document.getElementById('wmapPic'); if (im && typeof window.assetURL === 'function') window.assetURL('assets/v04/worldmap.jpg').then(function (u) { im.src = u; }).catch(function () {}); })();
