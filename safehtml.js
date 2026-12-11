// v0.4.6 root-cause fix for the "shop/NPC UI freezes": the game is served as XHTML (index.xhtml) so Chinese CDNs serve it with a
// proper content type, but in an XML document innerHTML throws on HTML-only markup such as <br> or &nbsp;. The exception fired
// after R.ui had been set, leaving an invisible UI that blocked all input. This makes innerHTML tolerant in XML documents.
(function () {
  if (!/xml/i.test(document.contentType || '')) return;
  var d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML'); if (!d || !d.set) return;
  var VOID = /<(br|hr|img|input|meta|link|wbr|col|area|source)(\s[^<>]*?)?\s*\/?>/gi;
  function fix(h) { return h.replace(/&nbsp;/g, '&#160;').replace(VOID, function (m, t, a) { return '<' + t + (a || '').replace(/\s*\/$/, '') + ' />'; }).replace(/&(?![a-zA-Z]+;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;'); }
  Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, enumerable: d.enumerable, get: d.get, set: function (h) {
    h = h == null ? '' : String(h);
    try { d.set.call(this, h); return; } catch (e) {}
    try { d.set.call(this, fix(h)); return; } catch (e) {}
    try { var doc = new DOMParser().parseFromString('<!DOCTYPE html><html><body>' + h + '</body></html>', 'text/html'); while (this.firstChild) this.removeChild(this.firstChild);
      var b = doc.body; while (b.firstChild) { this.appendChild(document.importNode(b.firstChild, true)); b.removeChild(b.firstChild); } return; } catch (e) {}
    this.textContent = h.replace(/<[^>]*>/g, '');
  } });
})();
