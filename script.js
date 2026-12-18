/* =========================================================
   Desde 2019 — livro digital de Sávio para Pamella
   Virada de páginas em 3D (CSS) sem dependências externas.
   ========================================================= */
(() => {
  'use strict';

  /* ---------- Configuração ---------- */
  const PW = 480;            // largura de uma página (px de design)
  const PH = 680;            // altura de uma página (px de design)
  const FLIP_MS = 1100;      // duração da virada (igual a --flip)
  const STAGGER = 130;       // intervalo entre viradas em sequência

  /* ---------- Elementos ---------- */
  const $ = (sel) => document.querySelector(sel);
  const stage = $('#stage');
  const bookWrap = $('#bookWrap');
  const bookShift = $('#bookShift');
  const book = $('#book');
  const openBtn = $('#openBtn');
  const prevBtn = $('#prevBtn');
  const nextBtn = $('#nextBtn');
  const restartBtn = $('#restartBtn');
  const indicator = $('#indicator');
  const musicBtn = $('#musicBtn');
  const petalsEl = $('#petals');
  const sources = [...document.querySelectorAll('#source .page')];

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Estado ---------- */
  let mode = '';        // 'spread' (duas páginas) | 'single' (uma página)
  let leaves = [];      // folhas do livro
  let n = 0;            // folhas já viradas
  let maxN = 0;         // maior valor possível de n
  let locked = false;   // trava durante sequências automáticas
  let wasEnd = false;
  let swipedAt = 0;

  /* =========================================================
     Construção
     ========================================================= */
  function computeMode() {
    const w = window.innerWidth, h = window.innerHeight;
    return (w < 780 || w / h < 1.2) ? 'single' : 'spread';
  }

  function makeFace(src, kind, side) {
    const face = document.createElement('div');
    face.className = `face ${kind}`;
    face.dataset.side = side;

    if (src) {
      const page = src.cloneNode(true);
      const index = Number(src.dataset.index);
      page.removeAttribute('data-index');
      if (src.classList.contains('numbered')) {
        const num = document.createElement('div');
        num.className = 'pnum';
        num.textContent = `— ${index} —`;
        page.appendChild(num);
      }
      face.appendChild(page);
    } else {
      face.classList.add('blank');
    }

    const shade = document.createElement('div');
    shade.className = 'shade';
    face.appendChild(shade);
    return face;
  }

  function zFor(i, flipped, count) {
    return flipped ? i + 1 : count - i;
  }

  function build() {
    const prevMode = mode;
    const prevPage = prevMode === 'spread' ? Math.min(n * 2, sources.length - 1) : n;

    mode = computeMode();
    book.innerHTML = '';
    book.dataset.mode = mode;
    leaves = [];

    const count = mode === 'spread'
      ? Math.ceil(sources.length / 2)   // 14 páginas -> 7 folhas
      : sources.length - 1;             // 13 folhas (a contracapa fica de fora)
    maxN = count - 1;

    if (prevMode === '') {
      n = 0;
    } else if (mode === 'spread') {
      n = Math.min(Math.ceil(prevPage / 2), maxN);
    } else {
      n = Math.min(prevPage, maxN);
    }

    for (let i = 0; i < count; i++) {
      const leaf = document.createElement('div');
      leaf.className = 'leaf';
      leaf.dataset.i = i;

      if (mode === 'spread') {
        leaf.appendChild(makeFace(sources[2 * i], 'front', 'right'));
        leaf.appendChild(makeFace(sources[2 * i + 1], 'back', 'left'));
      } else {
        leaf.appendChild(makeFace(sources[i], 'front', 'right'));
        leaf.appendChild(makeFace(null, 'back', 'left'));
      }

      const flipped = i < n;
      leaf.classList.toggle('flipped', flipped);
      leaf.style.zIndex = zFor(i, flipped, count);
      book.appendChild(leaf);
      leaves.push(leaf);
    }

    layout();
    fitText();

    // aplica o estado sem animar
    stage.classList.add('no-anim');
    wasEnd = n === maxN;           // não dispara a celebração ao reconstruir
    updateUI(true);
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('no-anim')));
  }

  /* Ajusta o texto para caber em cada página (fontes diferentes, mesmo layout) */
  function fitText() {
    book.querySelectorAll('.ch-body').forEach((el) => {
      el.style.fontSize = '';
      let fs = parseFloat(getComputedStyle(el).fontSize);
      let guard = 0;
      while (el.scrollHeight > el.clientHeight + 1 && fs > 12 && guard++ < 40) {
        fs -= 0.5;
        el.style.fontSize = fs + 'px';
      }
    });
  }

  /* Escala o livro para caber na janela */
  function layout() {
    const w = window.innerWidth, h = window.innerHeight;
    const bw = mode === 'spread' ? PW * 2 : PW;
    const availW = w - (mode === 'spread' ? 56 : 18);
    const availH = h - (mode === 'spread' ? 150 : 150);
    const s = Math.max(0.2, Math.min(availW / bw, availH / PH, 1.4));
    bookWrap.style.width = bw + 'px';
    bookWrap.style.height = PH + 'px';
    bookWrap.style.transform = `translate(-50%, -50%) scale(${s})`;
  }

  /* =========================================================
     Virada de páginas
     ========================================================= */
  function flip(i, toFlipped) {
    const leaf = leaves[i];
    if (!leaf) return;
    clearTimeout(leaf._t);

    leaf.style.zIndex = 500 + (flip.top = (flip.top || 0) + 1);
    leaf.classList.remove('fwd', 'bwd');
    // reinicia as animações de sombra
    leaf.classList.remove('turning');
    void leaf.offsetWidth;
    leaf.classList.add('turning', toFlipped ? 'fwd' : 'bwd');
    leaf.classList.toggle('flipped', toFlipped);

    leaf._t = setTimeout(() => {
      leaf.classList.remove('turning', 'fwd', 'bwd');
      leaf.style.zIndex = zFor(i, toFlipped, leaves.length);
    }, FLIP_MS + 60);
  }

  function next() {
    if (locked || n >= maxN) return;
    flip(n, true);
    n++;
    updateUI();
  }

  function prev() {
    if (locked || n <= 0) return;
    n--;
    flip(n, false);
    updateUI();
  }

  /* Vai até uma página, virando as folhas em sequência */
  function goTo(target, stagger = STAGGER) {
    target = Math.max(0, Math.min(maxN, target));
    if (locked || target === n) return;
    const dir = target > n ? 1 : -1;
    let steps = Math.abs(target - n);
    locked = true;

    const step = () => {
      if (dir > 0) { flip(n, true); n++; }
      else { n--; flip(n, false); }
      updateUI();
      steps--;
      if (steps > 0) setTimeout(step, stagger);
      else setTimeout(() => { locked = false; }, 80);
    };
    step();
  }

  const restart = () => goTo(0, 90);

  /* =========================================================
     Interface
     ========================================================= */
  function indicatorText() {
    if (n === 0) return 'Capa';
    if (mode === 'single') return n === maxN ? 'Fim' : `${n} / ${maxN}`;
    const left = 2 * n - 1, right = 2 * n;
    return n === maxN ? `${left} – ${right} · Fim` : `${left} – ${right}`;
  }

  function updateUI(instant = false) {
    const open = n > 0;
    document.body.classList.toggle('closed', !open);
    book.classList.toggle('open', open);

    // na capa fechada (modo duas páginas) o livro fica centralizado
    const shift = (mode === 'spread' && n === 0) ? -PW / 2 : 0;
    bookShift.style.transform = `translateX(${shift}px)`;

    prevBtn.disabled = n === 0;
    nextBtn.disabled = n >= maxN;
    indicator.textContent = indicatorText();

    const atEnd = n === maxN;
    book.classList.toggle('finale', atEnd);
    if (atEnd && !wasEnd && !instant) celebrate();
    wasEnd = atEnd;
  }

  /* Chuva de pétalas ao chegar na última página */
  function celebrate() {
    const colors = ['#D9AEB7', '#B7677C', '#C6A46A', '#E8C9CF', '#8d3d56'];
    const total = reducedMotion ? 8 : 30;
    setTimeout(() => {
      for (let i = 0; i < total; i++) {
        const p = document.createElement('span');
        const size = 9 + Math.random() * 11;
        p.className = 'petal';
        p.style.cssText = [
          `left:${Math.random() * 100}%`,
          `width:${size}px`,
          `height:${size * 1.25}px`,
          `background:${colors[i % colors.length]}`,
          `--dx:${(Math.random() - 0.5) * 240}px`,
          `--rot:${(Math.random() < .5 ? -1 : 1) * (240 + Math.random() * 420)}deg`,
          `animation-duration:${7 + Math.random() * 6}s`,
          `animation-delay:${Math.random() * 3.5}s`
        ].join(';');
        petalsEl.appendChild(p);
        setTimeout(() => p.remove(), 17000);
      }
    }, FLIP_MS * 0.6);
  }

  /* =========================================================
     Entrada: botões, teclado, toque
     ========================================================= */
  openBtn.addEventListener('click', next);
  prevBtn.addEventListener('click', prev);
  nextBtn.addEventListener('click', next);
  restartBtn.addEventListener('click', restart);

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-action]');
    if (a && a.dataset.action === 'restart') restart();
  });

  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const onControl = e.target.closest && e.target.closest('button');
    switch (e.key) {
      case 'ArrowRight':
      case 'PageDown':
        e.preventDefault(); next(); break;
      case 'ArrowLeft':
      case 'PageUp':
        e.preventDefault(); prev(); break;
      case 'Home':
        e.preventDefault(); restart(); break;
      case 'End':
        e.preventDefault(); goTo(maxN, 110); break;
      case ' ':
        if (!onControl) { e.preventDefault(); e.shiftKey ? prev() : next(); }
        break;
      case 'Enter':
        if (!onControl && n === 0) next();
        break;
    }
  });

  /* Toque nas páginas: metade direita avança, esquerda volta */
  bookWrap.addEventListener('click', (e) => {
    if (e.target.closest('button, a, [data-action]')) return;
    if (performance.now() - swipedAt < 350) return;
    const r = book.getBoundingClientRect();
    const frac = (e.clientX - r.left) / r.width;
    if (mode === 'spread') {
      if (n === 0) { if (frac > 0.5) next(); }
      else if (frac > 0.5) next();
      else prev();
    } else {
      if (frac > 0.5) next(); else prev();
    }
  });

  /* Deslizar o dedo (ou arrastar o mouse) */
  let sx = 0, sy = 0, tracking = false;
  stage.addEventListener('pointerdown', (e) => {
    tracking = true; sx = e.clientX; sy = e.clientY;
  });
  stage.addEventListener('pointerup', (e) => {
    if (!tracking) return;
    tracking = false;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      swipedAt = performance.now();
      dx < 0 ? next() : prev();
    }
  });
  stage.addEventListener('pointercancel', () => { tracking = false; });

  /* Redimensionamento */
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (computeMode() !== mode) build();
      else { layout(); }
    }, 120);
  });

  /* =========================================================
     Música de fundo opcional (gerada no navegador, sem arquivo)
     Só começa quando a pessoa clica no botão.
     ========================================================= */
  const music = (() => {
    let ctx = null, master = null, timer = null, nextT = 0, bar = 0, on = false;
    const BAR = 6.4;
    // Lá menor · Fá · Dó · Sol
    const chords = [
      { bass: 110.00, arp: [220.00, 261.63, 329.63, 440.00, 329.63, 261.63] },
      { bass: 87.31,  arp: [174.61, 220.00, 261.63, 349.23, 261.63, 220.00] },
      { bass: 130.81, arp: [261.63, 329.63, 392.00, 523.25, 392.00, 329.63] },
      { bass: 98.00,  arp: [196.00, 246.94, 293.66, 392.00, 293.66, 246.94] }
    ];

    function note(freq, t, dur, vol) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(master);
      const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = freq;
      const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = freq * 2;
      const g2 = ctx.createGain(); g2.gain.value = 0.18;
      o1.connect(g); o2.connect(g2); g2.connect(g);
      o1.start(t); o2.start(t); o1.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
    }

    function scheduleBar(t) {
      const c = chords[bar % chords.length];
      note(c.bass, t, BAR + 0.8, 0.16);
      c.arp.forEach((f, i) => note(f, t + i * 0.9, 3.2, 0.11));
      bar++;
    }

    function pump() {
      while (nextT < ctx.currentTime + 3) { scheduleBar(nextT); nextT += BAR; }
    }

    function init() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0;
      const delay = ctx.createDelay(1.5); delay.delayTime.value = 0.45;
      const fb = ctx.createGain(); fb.gain.value = 0.4;
      const wet = ctx.createGain(); wet.gain.value = 0.45;
      master.connect(ctx.destination);
      master.connect(delay); delay.connect(fb); fb.connect(delay);
      delay.connect(wet); wet.connect(ctx.destination);
      return true;
    }

    return {
      get on() { return on; },
      start() {
        if (!ctx && !init()) return false;
        ctx.resume();
        nextT = ctx.currentTime + 0.1;
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 2.5);
        pump();
        timer = setInterval(pump, 1000);
        on = true;
        return true;
      },
      stop() {
        if (!ctx) return;
        clearInterval(timer);
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
        setTimeout(() => { if (!on) ctx.suspend(); }, 1100);
        on = false;
      }
    };
  })();

  musicBtn.addEventListener('click', () => {
    if (music.on) music.stop(); else if (!music.start()) return;
    musicBtn.setAttribute('aria-pressed', String(music.on));
    musicBtn.setAttribute('aria-label', music.on ? 'Desligar música de fundo' : 'Ligar música de fundo');
  });

  /* =========================================================
     Início
     ========================================================= */
  build();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(fitText);
  }
})();
