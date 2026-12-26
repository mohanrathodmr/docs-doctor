/* DocsDoctor motion — Anime.js enhancement with a no-library fallback.
   Anime.js (CDN) drives split-text, staggered reveals and spring returns
   when it loads. If the CDN is blocked/offline, IntersectionObserver + CSS
   transitions do the same job. prefers-reduced-motion disables both paths.
   Presentation only: no analysis logic lives here. */
(function () {
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var anime = (!reduce && typeof window.anime === "function") ? window.anime : null;
  var EASE = "cubicBezier(.22,1,.36,1)";
  if (anime) document.documentElement.classList.add("js-anime");

  /* body[data-view] drives cover vs app-page framing */
  function syncView() {
    var active = document.querySelector(".view.is-active");
    if (active) document.body.dataset.view = active.id.replace("view-", "");
  }
  syncView();
  document.querySelectorAll(".nav-item,[data-goto]").forEach(function (el) {
    el.addEventListener("click", function () {
      requestAnimationFrame(function () {
        syncView();
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        observeReveals();
      });
    });
  });
  document.querySelectorAll("[data-goto-link]").forEach(function (el) {
    el.addEventListener("click", function (event) {
      event.preventDefault();
      var target = document.querySelector('.nav-item[data-view="' + el.dataset.gotoLink + '"]');
      if (target) target.click();
    });
  });

  /* ---- animated text: masthead chars + headline lines (Anime.js) ---- */
  if (anime) {
    var masthead = document.querySelector('[data-split="chars"]');
    if (masthead) {
      var dot = masthead.querySelector(".masthead-dot");
      var word = masthead.childNodes[0].textContent;
      masthead.textContent = "";
      word.split("").forEach(function (ch) {
        var span = document.createElement("span");
        span.className = "split-char";
        span.textContent = ch;
        masthead.appendChild(span);
      });
      if (dot) { dot.classList.add("split-char"); masthead.appendChild(dot); }
      anime({
        targets: masthead.querySelectorAll(".split-char"),
        translateY: ["0.55em", 0],
        opacity: [0, 1],
        rotate: [2, 0],
        duration: 950,
        delay: anime.stagger(42),
        easing: EASE
      });
    }
    var lines = document.querySelectorAll('[data-split="lines"] .line-inner');
    if (lines.length) {
      anime({
        targets: lines,
        translateY: ["110%", "0%"],
        duration: 1050,
        delay: anime.stagger(130, { start: 250 }),
        easing: EASE
      });
    }
  }

  /* ---- scroll reveal: staggered groups when Anime.js is present ---- */
  function revealWithAnime(el) {
    var group = el.closest("[data-stagger]");
    var targets = group
      ? Array.prototype.filter.call(
          group.querySelectorAll(".reveal:not(.in)"),
          function (n) { return n.getBoundingClientRect().top < window.innerHeight * 1.05; })
      : [el];
    targets.forEach(function (n) { n.classList.add("in"); });
    anime({
      targets: targets,
      translateY: [36, 0],
      opacity: [0, 1],
      duration: 900,
      delay: anime.stagger(95),
      easing: EASE,
      complete: function () {
        targets.forEach(function (n) { n.style.transform = ""; n.style.opacity = ""; });
      }
    });
    /* count-up inside a revealed tile (e.g. the 100-point mark) */
    targets.forEach(function (n) {
      var counter = n.querySelector("[data-count]");
      if (!counter || counter.dataset.counted) return;
      counter.dataset.counted = "1";
      var end = parseInt(counter.dataset.count, 10) || 0;
      var obj = { value: 0 };
      anime({
        targets: obj,
        value: end,
        round: 1,
        duration: 1300,
        easing: EASE,
        update: function () { counter.textContent = obj.value; }
      });
    });
  }

  var io = ("IntersectionObserver" in window && !reduce)
    ? new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          io.unobserve(entry.target);
          if (anime) revealWithAnime(entry.target);
          else entry.target.classList.add("in");
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" })
    : null;
  function observeReveals() {
    document.querySelectorAll(".reveal:not(.in)").forEach(function (el) {
      if (io) io.observe(el); else el.classList.add("in");
    });
  }
  observeReveals();

  /* hero parallax: image drifts slower than the page */
  var heroImg = document.querySelector(".hero-img");
  if (heroImg && !reduce) {
    var ticking = false;
    function parallax() {
      var y = window.scrollY || 0;
      if (y < window.innerHeight * 1.2) {
        heroImg.style.transform =
          "scale(1.12) translateY(" + Math.min(46, y * 0.07) + "px)";
      }
      ticking = false;
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(parallax); }
    }, { passive: true });
    parallax();
  }

  /* magnetic buttons: gentle pull, spring back (Anime.js spring if present) */
  if (!reduce && window.matchMedia("(pointer: fine)").matches) {
    document.querySelectorAll(".magnetic").forEach(function (btn) {
      btn.addEventListener("pointermove", function (event) {
        var r = btn.getBoundingClientRect();
        var dx = event.clientX - (r.left + r.width / 2);
        var dy = event.clientY - (r.top + r.height / 2);
        if (anime) anime.remove(btn);
        btn.style.transition = "transform .18s ease-out, background .35s, color .35s, box-shadow .45s";
        btn.style.transform =
          "translate(" + dx * 0.16 + "px," + (dy * 0.28 - 2) + "px)";
      });
      btn.addEventListener("pointerleave", function () {
        if (anime) {
          btn.style.transition = "background .35s, color .35s, box-shadow .45s";
          anime({
            targets: btn,
            translateX: 0,
            translateY: 0,
            duration: 750,
            easing: "spring(1, 90, 13, 0)",
            complete: function () { btn.style.transform = ""; }
          });
        } else {
          btn.style.transition = "transform .55s cubic-bezier(.22,1,.36,1), background .35s, color .35s, box-shadow .45s";
          btn.style.transform = "";
        }
      });
    });
  }
})();
