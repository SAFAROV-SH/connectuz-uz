/* ═══════════════════════════════════════════════════════════════════
   Connect Mobile — Onboarding 1-slayd logikasi
   Vue (onBoarding.vue) versiyasidagi xatti-harakat aynan ko'chirildi:
   ripple tugma + o'q bo'ylab qulflanadigan (axis-locked) swipe.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  /* ── Eski brauzerlar uchun zaxira ──
     Container query (cqw/cqh) yoki dvh birliklari yo'q bo'lsa, ramkani
     o'lchab --w/--h ni piksel qilib qo'yamiz. Zamonaviy brauzerlarda
     bu blok umuman ishlamaydi va CSS o'z holicha qoladi. */
  var frame = document.querySelector(".ob-frame");
  var hasCq =
    window.CSS && CSS.supports && CSS.supports("width", "1cqw");
  var hasDvh =
    window.CSS && CSS.supports && CSS.supports("height", "1dvh");

  // offsetWidth/Height — layout o'lchami (scale ta'sir qilmaydi).
  if (frame && !(hasCq || hasDvh)) {
    var applyUnits = function () {
      frame.style.setProperty("--w", frame.offsetWidth / 100 + "px");
      frame.style.setProperty("--h", frame.offsetHeight / 100 + "px");
    };
    applyUnits();
    if (window.ResizeObserver) {
      new ResizeObserver(applyUnits).observe(frame);
    } else {
      window.addEventListener("resize", applyUnits);
      window.addEventListener("orientationchange", applyUnits);
    }
  }

  var track = document.getElementById("obTrack");
  var slidesEl = document.getElementById("obSlides");
  var dotsEl = document.getElementById("obDots");
  var nextBtn = document.getElementById("obNext");

  if (!track || !slidesEl) return;

  var slideCount = slidesEl.children.length;
  var currentSlide = 0;
  var dragX = 0;
  var isDragging = false;
  var touchStartX = 0;
  var touchStartY = 0;
  var lockedAxis = null;

  /* ── Ko'rinishni yangilash ── */
  function render() {
    slidesEl.style.transform =
      "translate3d(calc(" + -currentSlide * 100 + "% + " + dragX + "px), 0, 0)";
    slidesEl.classList.toggle("is-dragging", isDragging);

    if (!dotsEl) return;
    var dots = dotsEl.children;
    for (var i = 0; i < dots.length; i++) {
      dots[i].classList.toggle("is-active", i === currentSlide);
    }
  }

  function goTo(index) {
    currentSlide = Math.max(0, Math.min(slideCount - 1, index));
    render();
  }

  /* ── Swipe (touch) ── */
  function onTouchStart(e) {
    var t = e.touches[0];
    if (!t) return;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    lockedAxis = null;
    isDragging = true;
    dragX = 0;
    render();
  }

  function onTouchMove(e) {
    if (!isDragging) return;
    var t = e.touches[0];
    if (!t) return;

    var dx = t.clientX - touchStartX;
    var dy = t.clientY - touchStartY;

    // Yo'nalish hali aniqlanmagan bo'lsa — 6px dan keyin qulflaymiz.
    if (lockedAxis === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      lockedAxis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (lockedAxis !== "x") return;

    if (e.cancelable) e.preventDefault();

    var delta = dx;
    var atStart = currentSlide === 0 && delta > 0;
    var atEnd = currentSlide === slideCount - 1 && delta < 0;
    if (atStart || atEnd) delta = 0;

    dragX = delta;
    render();
  }

  function onTouchEnd() {
    if (!isDragging) return;
    isDragging = false;

    var width = track.clientWidth || window.innerWidth;
    var threshold = Math.min(80, width * 0.18);
    var delta = dragX;

    dragX = 0;
    lockedAxis = null;

    if (delta <= -threshold && currentSlide < slideCount - 1) {
      goTo(currentSlide + 1);
    } else if (delta >= threshold && currentSlide > 0) {
      goTo(currentSlide - 1);
    } else {
      render();
    }
  }

  var root = document.getElementById("onboarding") || document.body;
  root.addEventListener("touchstart", onTouchStart, { passive: true });
  root.addEventListener("touchmove", onTouchMove, { passive: false });
  root.addEventListener("touchend", onTouchEnd);
  root.addEventListener("touchcancel", onTouchEnd);

  /* ── Ripple effekti (ripple-button.vue dan) ── */
  function ripple(e) {
    var btn = e.currentTarget;

    var old = btn.querySelectorAll(".ripple");
    for (var i = 0; i < old.length; i++) old[i].remove();

    var size = 500;
    // offsetWidth/Height — layout o'lchami, ripple markazi shu bo'yicha.
    var circle = document.createElement("span");

    circle.className = "ripple";
    circle.style.width = size + "px";
    circle.style.height = size + "px";
    circle.style.left = btn.offsetWidth / 2 - size / 2 + "px";
    circle.style.top = btn.offsetHeight / 2 - size / 2 + "px";

    btn.appendChild(circle);
    circle.addEventListener("animationend", function () {
      circle.remove();
    });
  }

  var rippleButtons = document.querySelectorAll(".ripple-button");
  for (var i = 0; i < rippleButtons.length; i++) {
    rippleButtons[i].addEventListener("pointerdown", ripple);
  }

  /* ── CTA tugmasi ──
     Tugma — <button>, shuning uchun o'tish JS orqali bo'ladi; manzil
     HTML'dagi data-href atributidan olinadi. Agar oldinda yana slayd
     bo'lsa, avval keyingi slaydga o'tkazamiz. */
  if (nextBtn) {
    nextBtn.addEventListener("click", function () {
      if (currentSlide < slideCount - 1) {
        goTo(currentSlide + 1);
        return;
      }

      var target = nextBtn.getAttribute("data-href");
      if (target) window.location.href = target;
    });
  }

  render();
})();
