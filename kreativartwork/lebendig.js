/* Lebendig-Schicht: weiches Scrollen (Lenis), Einblendungen und Zeichnen (GSAP + ScrollTrigger).
   Wird im <head> geladen, bevor der Inhalt kommt. Konfiguration über window.LEBENDIG:
   split:    Selektoren, deren Text wortweise einfährt (erste Gruppe beim Laden, Rest beim Scrollen)
   reveal:   Selektoren, die beim Scrollen sanft einblenden (gestaffelt)
   draw:     SVG-Pfade, die sich beim Scrollen zeichnen
   parallax: [{sel, y}] Elemente, die sich beim Scrollen leicht gegenläufig bewegen
   custom:   function(gsap, ScrollTrigger, helpers) für Besonderes einer Seite
   Fällt etwas aus (Bibliothek lädt nicht, "reduzierte Bewegung" am Gerät), bleibt alles sichtbar. */
(function () {
  var cfg = window.LEBENDIG || {};
  var root = document.documentElement;
  var reduce = false;
  try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  if (reduce) return;

  root.classList.add('js');
  window.__leb = 1;

  // Ausgangszustände sofort setzen, damit nichts aufblitzt
  var css = 'html.js .w>span{transform:translateY(105%)}';
  (cfg.reveal || []).forEach(function (s) { css += 'html.js ' + s + '{opacity:0;transform:translateY(26px)}'; });
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  function showAll() {
    root.classList.remove('js');
    try { if (window.gsap) gsap.set('.w>span', { clearProps: 'transform' }); } catch (e) {}
  }
  var failTimer = setTimeout(function () { if (!window.gsap) showAll(); }, 6000);

  function load(src, ok, fail) {
    var s = document.createElement('script');
    s.src = src; s.async = false; s.onload = ok; s.onerror = fail || function () {};
    document.head.appendChild(s);
  }

  function splitWords(el) {
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var nodes = [], n;
    while ((n = walker.nextNode())) { if (n.nodeValue.trim()) nodes.push(n); }
    nodes.forEach(function (t) {
      var frag = document.createDocumentFragment();
      t.nodeValue.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        var w = document.createElement('span'); w.className = 'w';
        var i = document.createElement('span'); i.textContent = part;
        w.appendChild(i); frag.appendChild(w);
      });
      t.parentNode.replaceChild(frag, t);
    });
    return el.querySelectorAll('.w>span');
  }

  function init() {
    clearTimeout(failTimer);
    try {
      gsap.registerPlugin(ScrollTrigger);
      var mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', function () {
        var lenis = null, raf = null, onAnchor = null;
        if (window.Lenis) {
          lenis = new Lenis({ duration: 1.1 });
          lenis.on('scroll', ScrollTrigger.update);
          raf = function (t) { lenis.raf(t * 1000); };
          gsap.ticker.add(raf);
          gsap.ticker.lagSmoothing(0);
          onAnchor = function (e) {
            var a = e.target.closest && e.target.closest('a[href^="#"]');
            if (!a) return;
            var id = a.getAttribute('href');
            if (id.length < 2) return;
            var t = document.querySelector(id);
            if (!t) return;
            e.preventDefault();
            lenis.scrollTo(t, { offset: -(cfg.offset || 60) });
          };
          document.addEventListener('click', onAnchor);
        }

        // Wort-für-Wort-Überschriften: erste Gruppe beim Laden, übrige beim Scrollen
        (cfg.split || []).forEach(function (sel, gi) {
          document.querySelectorAll(sel).forEach(function (el) {
            var words = splitWords(el);
            if (!words.length) return;
            var tw = { yPercent: 0, y: 0, duration: .9, ease: 'power3.out', stagger: .07 };
            if (gi === 0) {
              gsap.set(words, { yPercent: 105 });
              gsap.to(words, Object.assign({ delay: .15 }, tw, { yPercent: 0 }));
            } else {
              gsap.set(words, { yPercent: 105 });
              ScrollTrigger.create({
                trigger: el, start: 'top 88%', once: true,
                onEnter: function () { gsap.to(words, { yPercent: 0, duration: .9, ease: 'power3.out', stagger: .06 }); }
              });
            }
          });
        });
        // CSS-Ausgangszustand durch GSAP ersetzen (sonst kämpfen beide)
        root.classList.add('js-ready');

        // Einblenden beim Scrollen
        (cfg.reveal || []).forEach(function (sel) {
          var els = gsap.utils.toArray(sel);
          if (!els.length) return;
          ScrollTrigger.batch(els, {
            start: 'top 90%', once: true,
            onEnter: function (batch) {
              gsap.to(batch, { opacity: 1, y: 0, duration: .8, ease: 'power3.out', stagger: .09, overwrite: true });
            }
          });
        });

        // Linien zeichnen
        (cfg.draw || []).forEach(function (sel) {
          gsap.utils.toArray(sel).forEach(function (p) {
            if (!p.getTotalLength) return;
            var len = p.getTotalLength();
            gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
            gsap.to(p, {
              strokeDashoffset: 0, ease: 'none',
              scrollTrigger: { trigger: p.closest('section') || p, start: 'top 85%', end: 'bottom 40%', scrub: .6 }
            });
          });
        });

        // Leichte Gegenbewegung
        (cfg.parallax || []).forEach(function (o) {
          gsap.utils.toArray(o.sel).forEach(function (el) {
            gsap.to(el, {
              y: o.y, ease: 'none',
              scrollTrigger: { trigger: el.closest('section') || el, start: 'top bottom', end: 'bottom top', scrub: .8 }
            });
          });
        });

        if (cfg.custom) cfg.custom(gsap, ScrollTrigger, { lenis: lenis });

        window.addEventListener('load', function () { ScrollTrigger.refresh(); });
        return function () {
          if (raf) gsap.ticker.remove(raf);
          if (onAnchor) document.removeEventListener('click', onAnchor);
          if (lenis) lenis.destroy();
          showAll();
        };
      });
      mm.add('(prefers-reduced-motion: reduce)', showAll);
    } catch (err) {
      showAll();
    }
  }

  function start() {
    load('https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js', function () {
      load('https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js', function () {
        load('https://cdn.jsdelivr.net/npm/lenis@1.1.13/dist/lenis.min.js', init, init);
      }, showAll);
    }, showAll);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
