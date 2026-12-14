// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 lorisilbagnino — Fluxy, https://github.com/lorisilbagnino/fluxy (see ADDITIONAL-TERMS.md)
// Popup/popunder ad blocker. Runs in the page's own world (MAIN), at document_start, in every frame,
// registered by the background worker only while the "Block ads and popups" setting is on.
//
// Streaming sites load ad networks such as Monetag/PropellerAds with a tiny inline loader:
//   s.dataset.zone = '10184232'; s.src = 'https://spbgc.com/tag.min.js'
// The tag (obfuscated, rotating domains) opens a new tab on the first click anywhere on the page.
// Stopping the loader is enough: without the tag nothing opens. A script is an ad tag when its host is
// a known ad host, or when it carries data-zone (the zone id of these networks) and comes from another site.
(() => {
  const AD_HOSTS = /(^|\.)(spbgc\.com)$/i;   // keep in step with AD_DOMAINS in background.js

  const isAdTag = (script, url) => {
    let u;
    try { u = new URL(String(url), document.baseURI); } catch { return false; }
    if (AD_HOSTS.test(u.hostname)) return true;
    return script.hasAttribute('data-zone') && u.hostname !== location.hostname;
  };

  let told = false;
  const neutralise = (script, url) => {
    script.type = 'text/plain';   // never runs, even if something sets src later
    script.dataset.fluxyBlocked = '';
    if (!told) { told = true; console.info('[Fluxy] ad tag blocked:', String(url)); }
  };

  // Loaders that build the <script> in JavaScript: the src never reaches the element.
  const src = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
  Object.defineProperty(HTMLScriptElement.prototype, 'src', {
    ...src,
    set(v) { if (isAdTag(this, v)) neutralise(this, v); else src.set.call(this, v); },
  });
  const setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (this instanceof HTMLScriptElement && String(name).toLowerCase() === 'src' && isAdTag(this, value)) {
      neutralise(this, value);
      return;
    }
    return setAttribute.call(this, name, value);
  };

  // Tags written in the HTML: switched off before they run (an external script runs only once downloaded).
  new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) {
        if (n instanceof HTMLScriptElement && n.hasAttribute('src') && isAdTag(n, n.getAttribute('src'))) {
          neutralise(n, n.getAttribute('src'));
          n.remove();
        }
      }
    }
  }).observe(document, { childList: true, subtree: true });
})();
