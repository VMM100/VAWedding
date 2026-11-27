document.addEventListener('DOMContentLoaded', function () {

  if (window.AOS) {
    AOS.init({
      duration: 800,
      easing: 'ease-out-cubic',
      offset: 60,
      once: true
    });
  }

  var lineEls = document.querySelectorAll('.line-draw');
  var lineIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
        lineIO.unobserve(entry.target);
      }
    });
  }, { threshold: 0.2 });
  lineEls.forEach(function (el) { lineIO.observe(el); });

  var wrapper = document.querySelector('.hero-pin-wrapper');
  var archEl = document.querySelector('.archway-frame');
  var cueEl = document.querySelector('.hero-pin .scroll-cue');

  var heroBusy = false; // true while the tap-to-open animation runs
  function updateHeroZoom() {
    if (!wrapper || heroBusy) return;
    var rect = wrapper.getBoundingClientRect();
    var scrollableDistance = wrapper.offsetHeight - window.innerHeight;
    var progress = scrollableDistance > 0 ? -rect.top / scrollableDistance : 0;
    progress = Math.max(0, Math.min(1, progress));

    if (archEl) {
      archEl.style.opacity = String(1 - progress);
      archEl.style.transform = 'scale(' + (1 + progress * 0.35) + ')';
    }
    if (cueEl) { cueEl.style.opacity = String(Math.max(0, 1 - progress * 6)); }
  }

  var ticking = false;
  function onScrollThrottled() {
    if (!ticking) {
      window.requestAnimationFrame(function () { updateHeroZoom(); ticking = false; });
      ticking = true;
    }
  }

  if (wrapper) {
    window.addEventListener('scroll', onScrollThrottled, { passive: true });
    window.addEventListener('resize', updateHeroZoom);
    updateHeroZoom();
  }

  var bar = document.getElementById('progressBar');
  var onScroll = function () {
    var doc = document.documentElement;
    var scrolled = doc.scrollTop || document.body.scrollTop || 0;
    var height = (doc.scrollHeight || document.body.scrollHeight) - doc.clientHeight;
    var pct = height > 0 ? (scrolled / height) * 100 : 0;
    if (bar) { bar.style.width = pct + '%'; }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var countEl = document.getElementById('countdownNumber');
  // count whole calendar days to the first event (18 Jan); on and after it, say so instead of "0"
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var daysLeft = Math.round((new Date(2027, 0, 18) - today) / 86400000);
  if (countEl && daysLeft <= 0) {
    var row = document.getElementById('countdownRow');
    var msg = document.createElement('p');
    msg.className = 'countdown-done';
    msg.textContent = daysLeft === 0 ? 'The celebrations begin today' :
                      daysLeft === -1 ? 'Today is the wedding day' :
                      'Thank you for celebrating with us';
    if (row) { row.replaceWith(msg); }
    countEl = null;
  }
  if (countEl && daysLeft === 1) { countEl.nextElementSibling.textContent = 'Day To Go'; }
  if (countEl) {
    var target = daysLeft;
    var countIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var start = null;
          var duration = 1200;
          var step = function (ts) {
            if (!start) { start = ts; }
            var progress = Math.min((ts - start) / duration, 1);
            countEl.textContent = Math.floor(progress * target);
            if (progress < 1) { requestAnimationFrame(step); }
            else { countEl.textContent = String(target); }
          };
          requestAnimationFrame(step);
          countIO.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    countIO.observe(countEl);
  }

  var dialog = document.getElementById('eventDialog');
  if (dialog && dialog.showModal) {
    var card = document.getElementById('flipCard');
    var front = document.getElementById('flipFront');
    var dialogImg = document.getElementById('eventDialogImg');
    var missing = document.getElementById('eventDialogMissing');
    var closeBtn = dialog.querySelector('.event-dialog-close');
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var OPEN_MS = 900, CLOSE_MS = 750, EASE = 'cubic-bezier(0.45, 0.05, 0.25, 1)';
    var current = null;   // { btn, win, busy }

    // Largest box with the design's proportions that fits 94% x 92% of the screen
    function finalSize(aspect) {
      var w = Math.min(window.innerWidth * 0.94, window.innerHeight * 0.92 * aspect);
      return { w: w, h: w / aspect };
    }
    function layoutCard(size) {
      card.style.width = size.w + 'px';
      card.style.height = size.h + 'px';
      card.style.marginLeft = (-size.w / 2) + 'px';
      card.style.marginTop = (-size.h / 2) + 'px';
      closeBtn.style.left = Math.min(window.innerWidth - 48, window.innerWidth / 2 + size.w / 2 - 22) + 'px';
      closeBtn.style.top = Math.max(8, window.innerHeight / 2 - size.h / 2 - 18) + 'px';
    }
    // Keyframes from the arch's spot on the page to the centre: the card turns
    // edge-on halfway (lifting slightly toward the viewer) and lands showing the design
    function flipFrames(win, size) {
      var r = win.querySelector('.event-arch').getBoundingClientRect();
      var s = r.height / size.h;
      var dx = r.left + r.width / 2 - window.innerWidth / 2;
      var dy = r.top + r.height / 2 - window.innerHeight / 2;
      var lift = ((s + 1) / 2) * 1.08;
      return [
        { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + s + ') rotateY(0deg)' },
        { transform: 'translate(' + dx / 2 + 'px, ' + dy / 2 + 'px) scale(' + lift + ') rotateY(90deg)', offset: 0.5 },
        { transform: CENTRE }
      ];
    }
    var CENTRE = 'translate(0px, 0px) scale(1) rotateY(180deg)';

    // run fn once when the animation ends, with a timer as a backstop
    function whenDone(anim, ms, fn) {
      var called = false;
      function once() { if (!called) { called = true; fn(); } }
      anim.onfinish = once;
      setTimeout(once, ms + 150);
    }

    function fadeBackdrop(from, to, ms) {
      try { dialog.animate([{ opacity: from }, { opacity: to }], { duration: ms, pseudoElement: '::backdrop', fill: 'forwards' }); } catch (e) {}
    }

    function loadDesign(src) {
      return new Promise(function (resolve) {
        var done = false;
        function finish(ok) { if (!done) { done = true; resolve(ok); } }
        dialogImg.onload = function () { finish(true); };
        dialogImg.onerror = function () { finish(false); };
        dialogImg.src = src;
        if (dialogImg.complete && dialogImg.naturalWidth) { finish(true); }
        setTimeout(function () { finish(dialogImg.naturalWidth > 0); }, 2500);
      });
    }

    // computers and wide screens get the landscape version of the dress-code page
    function pickDesign(btn) {
      var wide = window.innerWidth >= 900 && window.innerWidth > window.innerHeight;
      return (wide && btn.dataset.imgWide) ? btn.dataset.imgWide : btn.dataset.img;
    }

    function openEvent(btn) {
      if (current) { return; }
      var win = btn.closest('.event-window');
      current = { btn: btn, win: win, busy: true, size: null };
      dialogImg.alt = btn.dataset.title + ' — dress code: ' + (btn.dataset.alt || 'theme and wardrobe');

      loadDesign(pickDesign(btn)).then(function (ok) {
        dialogImg.hidden = !ok;
        missing.hidden = ok;
        var aspect = ok ? dialogImg.naturalWidth / dialogImg.naturalHeight : 0.8;
        var size = finalSize(aspect);
        current.size = size;

        // front face = a copy of the tapped arch (without its button)
        front.innerHTML = '';
        var copy = win.cloneNode(true);
        copy.classList.remove('peek', 'aos-init', 'aos-animate');
        copy.removeAttribute('data-aos');
        copy.style.cssText = '';
        var b = copy.querySelector('.event-open'); if (b) { b.remove(); }
        front.appendChild(copy);

        layoutCard(size);
        dialog.classList.remove('is-open');
        dialog.showModal();
        closeBtn.focus({ preventScroll: true });

        if (reduceMotion) {
          card.style.transform = CENTRE;
          dialog.classList.add('is-open');
          current.busy = false;
          return;
        }
        var frames = flipFrames(win, size);
        card.style.transform = frames[0].transform;
        win.style.visibility = 'hidden';
        fadeBackdrop(0, 1, OPEN_MS);
        var anim = card.animate(frames, { duration: OPEN_MS, easing: EASE, fill: 'forwards' });
        whenDone(anim, OPEN_MS, function () {
          card.style.transform = CENTRE;
          anim.cancel();
          dialog.classList.add('is-open');
          if (current) { current.busy = false; }
        });
      });
    }

    function finishClose() {
      var c = current;
      current = null;
      if (dialog.open) { dialog.close(); }
      if (c) {
        c.win.style.visibility = '';
        c.btn.focus({ preventScroll: true });
      }
    }

    function closeEvent() {
      if (!current || current.busy) { return; }
      current.busy = true;
      dialog.classList.remove('is-open');
      if (reduceMotion) { finishClose(); return; }
      var frames = flipFrames(current.win, current.size).reverse();
      frames[1].offset = 0.5;
      fadeBackdrop(1, 0, CLOSE_MS);
      var anim = card.animate(frames, { duration: CLOSE_MS, easing: EASE, fill: 'forwards' });
      whenDone(anim, CLOSE_MS, finishClose);
    }

    document.querySelectorAll('.event-open').forEach(function (btn) {
      btn.addEventListener('click', function () { openEvent(btn); });
    });
    closeBtn.addEventListener('click', closeEvent);
    // a click outside the card lands on the dialog itself
    dialog.addEventListener('click', function (e) { if (e.target === dialog) { closeEvent(); } });
    // Esc: play the flip back instead of closing instantly. Handled on keydown
    // because browsers don't always let a page cancel the dialog's own Esc close.
    dialog.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeEvent(); }
    });
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); closeEvent(); });
    // Safety net: if the dialog closes by any other route, restore the page at once
    dialog.addEventListener('close', function () {
      if (current) {
        card.getAnimations().forEach(function (a) { a.cancel(); });
        finishClose();
      }
    });
    window.addEventListener('resize', function () {
      if (current && current.size && !current.busy) {
        var aspect = current.size.w / current.size.h;
        current.size = finalSize(aspect);
        layoutCard(current.size);
      }
    });
  }

  // One-off "peek" half-turn when each arch first scrolls into view
  var peekIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('peek');
        peekIO.unobserve(entry.target);
      }
    });
  }, { threshold: 0.6 });
  document.querySelectorAll('.event-window').forEach(function (w) { peekIO.observe(w); });


  /* ---------- Falling petals (the bougainvillea on the window and arch) ---------- */
  var petalCanvas = document.getElementById('petals');
  var noMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var petals = null;
  if (petalCanvas && petalCanvas.getContext && !noMotion) {
    petals = (function (cv) {
      var ctx = cv.getContext('2d');
      var W = 0, H = 0, dpr = 1, list = [], ambient = 6, last = 0, running = false;
      // colours sampled from the flowers in the artwork: [base, tip] of each petal, deep crimson to blush
      var PAL = [['#5e0d1a', '#9b2636'], ['#6e1220', '#a8303f'], ['#7f1c2c', '#c04a5a'], ['#8f2438', '#c85a68'],
                 ['#9b2a3e', '#d26a77'], ['#b9505c', '#e9a3a9'], ['#cf7a82', '#f4cfcd']];
      // the kinds of things that fall, as on the window: loose petals, whole blooms, buds, leaves
      var KINDS = [['petal', 46], ['curl', 12], ['bloom', 14], ['bud', 14], ['leaf', 10], ['halfbud', 4]];
      var KTOT = 0; for (var q = 0; q < KINDS.length; q++) KTOT += KINDS[q][1];
      function pickKind() { var r = Math.random() * KTOT; for (var i = 0; i < KINDS.length; i++) { r -= KINDS[i][1]; if (r < 0) return KINDS[i][0]; } return 'petal'; }
      function size() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth; H = window.innerHeight;
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      function rnd(a, b) { return a + Math.random() * (b - a); }
      function make(x, y, vx, vy) {
        var kind = pickKind(), k = W < 600 ? 0.85 : 1;
        var s = (kind === 'bloom' ? rnd(18, 28) : kind === 'leaf' ? rnd(14, 22) : kind === 'bud' || kind === 'halfbud' ? rnd(10, 16) : rnd(9, 17)) * k;
        // the lighter pinks show up as loose petals and the odd blush bloom, like the pale flowers on the sill
        var pal = PAL[(Math.random() * (kind === 'bud' ? 4 : PAL.length)) | 0];
        return { kind: kind, x: x, y: y, vx: vx, vy: vy, s: s, r: rnd(0, 6.28), vr: rnd(-0.04, 0.04) * (kind === 'bloom' ? 0.6 : 1),
          flip: rnd(0, 6.28), vflip: rnd(0.03, 0.08) * (kind === 'bloom' ? 0.5 : 1), sway: rnd(0.4, 1.1), ph: rnd(0, 6.28),
          fall: rnd(0.55, 1.15) * (kind === 'bloom' ? 0.8 : 1), pal: pal, n: Math.random() < 0.6 ? 5 : 6, a: 1 };
      }
      function drop() { list.push(make(rnd(-20, W + 20), rnd(-60, -20), 0, 0)); }
      // a burst from given points (in px), thrown up and out, then left to drift down
      function burst(points, n) {
        for (var i = 0; i < n; i++) {
          var p = points[i % points.length];
          var ang = rnd(-Math.PI * 0.95, -Math.PI * 0.05), sp = rnd(2.5, 8.5);
          list.push(make(p[0] + rnd(-25, 25), p[1] + rnd(-25, 25), Math.cos(ang) * sp, Math.sin(ang) * sp));
        }
        start();
      }
      // watercolour fill: darker at the base, lighter towards the tip
      function wash(pal, len) {
        var g = ctx.createLinearGradient(0, 0, 0, -len);
        g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]);
        return g;
      }
      // one pointed bougainvillea petal, base at the origin, tip pointing up
      function petalPath(len, wid, bend) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(wid * 0.9 + bend, -len * 0.22, wid * 0.75 + bend, -len * 0.62, bend * 1.6, -len);
        ctx.bezierCurveTo(-wid * 0.75 + bend, -len * 0.62, -wid * 0.9 + bend, -len * 0.22, 0, 0);
      }
      function vein(len, col) {
        ctx.save(); ctx.globalAlpha *= 0.35;
        ctx.beginPath(); ctx.moveTo(0, -len * 0.08); ctx.lineTo(0, -len * 0.82);
        ctx.strokeStyle = col; ctx.lineWidth = 0.7; ctx.stroke(); ctx.restore();
      }
      function drawShape(p) {
        var s = p.s;
        if (p.kind === 'petal' || p.kind === 'curl') {
          ctx.translate(0, s * 0.5);
          petalPath(s, s * 0.42, p.kind === 'curl' ? s * 0.18 : 0);
          ctx.fillStyle = wash(p.pal, s); ctx.fill();
          vein(s, '#4a0a14');
        } else if (p.kind === 'bloom') {
          // a whole flower: five or six pointed petals round a cluster of cream stamens
          var len = s * 0.55;
          for (var i = 0; i < p.n; i++) {
            ctx.save(); ctx.rotate(i * Math.PI * 2 / p.n + (i % 2) * 0.12);
            petalPath(len * (i % 2 ? 0.92 : 1), len * 0.5, 0);
            ctx.fillStyle = wash(p.pal, len); ctx.fill();
            vein(len, '#4a0a14');
            ctx.restore();
          }
          ctx.fillStyle = 'rgba(70, 10, 20, 0.35)';
          ctx.beginPath(); ctx.arc(0, 0, s * 0.1, 0, 6.28); ctx.fill();
          ctx.fillStyle = '#f6ead2';
          for (var d = 0; d < 5; d++) {
            var an = d * 1.2566 + 0.3;
            ctx.beginPath(); ctx.arc(Math.cos(an) * s * 0.075, Math.sin(an) * s * 0.075, Math.max(0.9, s * 0.03), 0, 6.28); ctx.fill();
          }
        } else if (p.kind === 'bud' || p.kind === 'halfbud') {
          // a closed bud: two petals folded together, one side in shadow
          ctx.translate(0, s * 0.45);
          var open = p.kind === 'halfbud' ? s * 0.22 : 0;
          ctx.save(); ctx.rotate(-0.08 - open / s);
          petalPath(s, s * 0.3, 0); ctx.fillStyle = wash([p.pal[0], p.pal[0]], s); ctx.fill(); ctx.restore();
          ctx.save(); ctx.rotate(0.1 + open / s);
          petalPath(s * 0.94, s * 0.27, 0); ctx.fillStyle = wash(p.pal, s); ctx.fill(); ctx.restore();
          // a scrap of green stem at the base
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, s * 0.22);
          ctx.strokeStyle = '#5c6440'; ctx.lineWidth = 1.2; ctx.stroke();
        } else {
          // olive leaf with a pointed tip
          ctx.translate(0, s * 0.5);
          petalPath(s, s * 0.34, s * 0.05);
          ctx.fillStyle = wash(['#55603a', '#8a9160'], s); ctx.fill();
          vein(s, '#38401f');
        }
      }
      function draw(p) {
        var tilt = Math.cos(p.flip); // turning over in the air
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(Math.max(p.kind === 'bloom' ? 0.45 : 0.12, Math.abs(tilt)), 1);
        ctx.globalAlpha = p.a * (tilt < 0 ? 0.82 : 0.95);
        drawShape(p);
        ctx.restore();
      }
      function frame(ts) {
        if (!running) return;
        var dt = last ? Math.min((ts - last) / 16.7, 3) : 1; last = ts;
        ctx.clearRect(0, 0, W, H);
        var settled = 0;
        for (var i = list.length - 1; i >= 0; i--) {
          var p = list[i];
          p.ph += 0.02 * dt;
          p.vx *= Math.pow(0.97, dt);
          p.vy += (p.fall - p.vy) * 0.03 * dt; // drag towards a gentle falling speed
          p.x += (p.vx + Math.sin(p.ph) * p.sway) * dt;
          p.y += p.vy * dt;
          p.r += p.vr * dt; p.flip += p.vflip * dt;
          if (p.y > H + 30 || p.x < -60 || p.x > W + 60) { list.splice(i, 1); continue; }
          if (Math.abs(p.vx) < 0.6) settled++;
          draw(p);
        }
        // keep a few drifting down while the top of the invitation is in view
        if (settled < ambient && Math.random() < 0.025 * dt) drop();
        if (!list.length && !ambient) { running = false; ctx.clearRect(0, 0, W, H); return; }
        requestAnimationFrame(frame);
      }
      function start() { if (!running && !document.hidden) { running = true; last = 0; requestAnimationFrame(frame); } }
      size();
      window.addEventListener('resize', size);
      document.addEventListener('visibilitychange', function () { if (document.hidden) running = false; else start(); });
      for (var k = 0; k < 3; k++) list.push(make(rnd(0, W), rnd(-40, H * 0.6), 0, 0));
      start();
      return { burst: burst, setAmbient: function (n) { ambient = n; if (n) start(); } };
    })(petalCanvas);
  }

  /* only drift petals around the opening of the invitation, not over the event details */
  var noteEl = document.querySelector('.note');
  if (petals && noteEl) {
    var amb = function () {
      var r = noteEl.getBoundingClientRect();
      petals.setAmbient(!document.body.classList.contains('is-inside') || r.bottom > 0 ? 6 : 0);
    };
    window.addEventListener('scroll', amb, { passive: true });
    amb();
  }

  /* ---------- Cover and inside page ----------
     The window is the cover. Tapping it bursts petals, flies through the window and
     opens the inside page (Shreenathji's arch at the very top). The back button, or the
     phone's back gesture, returns to the cover. */
  var openBtn = document.getElementById('heroOpen');
  var backBtn = document.getElementById('backToCover');
  var crownEl = document.querySelector('.pp-crown');
  var body = document.body;
  var inside = false;
  function toTop() { try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } }
  function showInside() {
    inside = true;
    body.classList.add('is-inside');
    toTop();
    if (window.AOS) { AOS.refresh(); }
    if (petals) petals.setAmbient(6);
  }
  function showCover() {
    inside = false;
    body.classList.remove('is-inside');
    toTop();
    if (petals) petals.setAmbient(6);
  }
  function openInvite(fromHistory) {
    if (heroBusy || inside) return;
    if (!fromHistory && window.history && history.pushState) { history.pushState({ invite: 1 }, '', '#invite'); }
    if (noMotion || !archEl.animate) { showInside(); return; }
    heroBusy = true;
    var ar = document.querySelector('.hero-arch').getBoundingClientRect();
    var at = function (fx, fy) { return [ar.left + ar.width * fx, ar.top + ar.height * fy]; };
    if (petals) petals.burst([at(0.25, 0.24), at(0.14, 0.4), at(0.7, 0.74), at(0.5, 0.5)], W_BURST());
    if (cueEl) cueEl.style.opacity = '0';
    archEl.style.transformOrigin = '50% 54%';
    var fly = archEl.animate([
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(1.35)', opacity: 1, offset: 0.35 },
      { transform: 'scale(3.2)', opacity: 0 }
    ], { duration: 1300, easing: 'cubic-bezier(0.55, 0, 0.35, 1)', fill: 'forwards' });
    fly.onfinish = function () {
      showInside();
      fly.cancel();
      archEl.style.transformOrigin = '';
      if (cueEl) cueEl.style.opacity = '';
      heroBusy = false;
      var page = document.querySelector('.palace-page');
      if (page.animate) {
        page.animate([{ opacity: 0, transform: 'scale(1.04)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 900, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
      }
    };
  }
  function closeInvite() {
    if (heroBusy || !inside) return;
    var page = document.querySelector('.palace-page');
    if (noMotion || !archEl.animate) { showCover(); return; }
    heroBusy = true;
    var fade = page.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
    fade.onfinish = function () {
      showCover();
      fade.cancel();
      archEl.style.transformOrigin = '50% 54%';
      // the window comes back towards you, the reverse of opening it
      var back = archEl.animate([
        { transform: 'scale(2.4)', opacity: 0 },
        { transform: 'scale(1)', opacity: 1 }
      ], { duration: 900, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
      back.onfinish = function () { archEl.style.transformOrigin = ''; heroBusy = false; };
    };
  }
  if (openBtn && archEl) {
    openBtn.addEventListener('click', function () { openInvite(false); });
    if (backBtn) {
      backBtn.addEventListener('click', function () {
        if (history.state && history.state.invite) { history.back(); } else { closeInvite(); }
      });
    }
    window.addEventListener('popstate', function () {
      if (location.hash === '#invite') { openInvite(true); } else { closeInvite(); }
    });
    // a link or reload straight to #invite opens the inside page without the animation
    if (location.hash === '#invite') { showInside(); }
  }
  function W_BURST() { return window.innerWidth < 600 ? 55 : 80; }
});
