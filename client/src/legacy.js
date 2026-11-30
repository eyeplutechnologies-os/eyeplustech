/* Original page behaviours (menu, header, marquee, footer dots, hero network, portfolio toggle, chat).
   Run once after the React tree has mounted. */
let started = false;
export function initLegacy() {
  if (started) return; started = true;
  const header = document.querySelector('.site-header');
  const menuButton = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('.primary-nav');
  const form = document.querySelector('#contact-form');
  const formNote = document.querySelector('#form-note');
  
  function setMenu(open) {
    if (!menuButton || !navigation) return;
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    navigation.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
  }
  
  menuButton?.addEventListener('click', () => {
    setMenu(menuButton.getAttribute('aria-expanded') !== 'true');
  });
  
  navigation?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setMenu(false));
  });
  
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setMenu(false);
  });
  
  function updateHeader() {
    header?.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  window.addEventListener('scroll', updateHeader, { passive: true });
  updateHeader();
  
  const year = document.querySelector('#year');
  if (year) year.textContent = String(new Date().getFullYear());
  
  
  /* Partner logo marquee: duplicate the set once so the loop is seamless */
  const logoTrack = document.querySelector('#logo-track');
  if (logoTrack) {
    Array.from(logoTrack.children).forEach((item) => {
      const copy = item.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.removeAttribute('title');
      logoTrack.appendChild(copy);
    });
  }
  
  /* Footer: large EYEPLUS wordmark made of faint dots that brighten near the pointer */
  (function footerDots() {
    const canvas = document.querySelector('#footer-dots');
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const pointer = { x: -9999, y: -9999 };
    const REACH = 150;
    let dots = [], w = 0, h = 0, dpr = 1, raf = 0, busy = false;
  
    function build() {
      const box = canvas.parentElement.getBoundingClientRect();
      w = Math.round(box.width); if (!w) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const step = w < 560 ? 6 : w < 900 ? 8 : 10;
      const family = getComputedStyle(document.documentElement).getPropertyValue('--display') || 'sans-serif';
      const probe = document.createElement('canvas').getContext('2d');
      let size = 200;
      probe.font = `800 ${size}px ${family}`;
      const natural = probe.measureText('EYEPLUS').width;
      size = Math.floor(size * (w * 0.995) / natural);
      h = Math.round(size * 0.86);
      const off = document.createElement('canvas');
      off.width = w; off.height = h;
      const o = off.getContext('2d');
      o.font = `800 ${size}px ${family}`;
      o.textAlign = 'center'; o.textBaseline = 'alphabetic';
      o.fillStyle = '#000';
      o.fillText('EYEPLUS', w / 2, h * 0.84);
      const data = o.getImageData(0, 0, w, h).data;
      dots = [];
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          if (data[((Math.floor(y) * w) + Math.floor(x)) * 4 + 3] > 140) dots.push({ x, y, k: 0 });
        }
      }
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint();
    }
  
    /* k = 0 (faded) .. 1 (bold); eases toward its target so dots fade in and out smoothly */
    function paint() {
      ctx.clearRect(0, 0, w, h);
      let moving = false;
      for (const d of dots) {
        const dist = Math.hypot(d.x - pointer.x, d.y - pointer.y);
        const target = dist < REACH ? Math.pow(1 - dist / REACH, 1.4) : 0;
        d.k += (target - d.k) * 0.16;
        if (Math.abs(target - d.k) > 0.004) moving = true; else d.k = target;
        const r = 1.3 + d.k * 2.6;
        ctx.fillStyle = `rgba(${201 + 39 * d.k | 0},${169 + 51 * d.k | 0},${107 + 59 * d.k | 0},${0.22 + d.k * 0.78})`;
        ctx.beginPath(); ctx.arc(d.x, d.y, r, 0, Math.PI * 2); ctx.fill();
      }
      busy = moving;
      raf = moving ? requestAnimationFrame(paint) : 0;
    }
    function wake() { if (!raf) raf = requestAnimationFrame(paint); }
  
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; wake();
    }, { passive: true });
    canvas.addEventListener('pointerleave', () => { pointer.x = pointer.y = -9999; wake(); });
    window.addEventListener('resize', build, { passive: true });
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(build);
    build();
  })();
  
  /* Dark / light theme toggle (remembered per browser) */
  (function themeToggle() {
    const root = document.documentElement;
    const buttons = document.querySelectorAll('[data-theme-set]');
    function apply(theme) {
      root.dataset.theme = theme;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === theme)));
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme === 'dark' ? '#1B1813' : '#FAF8F3');
    }
    apply(root.dataset.theme === 'dark' ? 'dark' : 'light');
    buttons.forEach((b) => b.addEventListener('click', () => {
      apply(b.dataset.themeSet);
      try { localStorage.setItem('eyeplus-theme', b.dataset.themeSet); } catch (e) {}
    }));
  })();
  
  /* Team tabs: filter the role cards */
  (function teamTabs() {
    const tabs = document.querySelectorAll('.team-tabs button');
    const cards = document.querySelectorAll('.team-card');
    tabs.forEach((tab) => tab.addEventListener('click', () => {
      const filter = tab.dataset.filter;
      tabs.forEach((t) => { const on = t === tab; t.classList.toggle('is-active', on); t.setAttribute('aria-selected', String(on)); });
      cards.forEach((card) => { card.hidden = filter !== 'all' && card.dataset.group !== filter; });
    }));
  })();
  
  /* Hero network: faded Ethiopia map and sparks linking cities across Africa (straight lines, no arcs) */
  (function heroNet() {
    const cv = document.querySelector('#hero-net');
    if (!cv || !cv.getContext) return;
    const ctx = cv.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const HUB = [0.7759, 0.5326];
    const ETH = [[0.6796, 0.5536], [0.6806, 0.5602], [0.688, 0.5702], [0.688, 0.5801], [0.6907, 0.5845], [0.7019, 0.5878], [0.7074, 0.5978], [0.7185, 0.6077], [0.7315, 0.6099], [0.7519, 0.6199], [0.7787, 0.6055], [0.8111, 0.5956], [0.8259, 0.5845], [0.838, 0.5823], [0.8546, 0.568], [0.8556, 0.5569], [0.8639, 0.5381], [0.8593, 0.5326], [0.8343, 0.526], [0.825, 0.505], [0.8176, 0.5039], [0.8056, 0.5105], [0.7907, 0.5094], [0.7861, 0.5028], [0.7852, 0.4851], [0.7741, 0.4729], [0.7704, 0.4586], [0.7333, 0.4564], [0.7139, 0.4652], [0.7093, 0.4829], [0.7019, 0.4917], [0.6963, 0.5116], [0.688, 0.5227]];
    const CITIES = [[0.125, 0.4696], [0.2083, 0.3149], [0.375, 0.263], [0.5046, 0.2895], [0.6528, 0.3227], [0.6389, 0.4751], [0.4861, 0.5028], [0.1991, 0.5028], [0.2083, 0.5691], [0.3102, 0.5801], [0.4907, 0.7072], [0.4537, 0.779], [0.7176, 0.6519], [0.838, 0.5801], [0.7407, 0.7182], [0.6111, 0.8066], [0.6528, 0.9171], [0.838, 0.8729]];
    const links = [];
    CITIES.forEach((c, i) => links.push({ a: HUB, b: c, hub: true, ph: i * 0.37, sp: 0.16 + (i % 5) * 0.025 }));
    CITIES.forEach((c, i) => {
      CITIES.map((d, j) => ({ j, dist: Math.hypot(c[0] - d[0], c[1] - d[1]) })).filter((o) => o.j !== i).sort((p, q) => p.dist - q.dist).slice(0, 2).forEach((o) => {
        if (o.j > i || !links.some((l) => !l.hub && l.a === CITIES[o.j] && l.b === c)) links.push({ a: c, b: CITIES[o.j], hub: false, ph: i * 0.53 + o.j * 0.17, sp: 0.1 + ((i + o.j) % 4) * 0.03 });
      });
    });
    let W = 0, H = 0, dpr = 1, raf = 0, running = false;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(reduce ? 1.6 : performance.now() / 1000);
    }
    const X = (p) => p[0] * W, Y = (p) => p[1] * H;
    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      const hx = X(HUB), hy = Y(HUB), breathe = 0.85 + 0.15 * Math.sin(t * 1.3);
      /* Ethiopia: soft, faded map shape */
      ctx.save();
      ctx.beginPath(); ETH.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p)))); ctx.closePath();
      const fill = ctx.createRadialGradient(hx, hy, 0, hx, hy, W * 0.1);
      fill.addColorStop(0, `rgba(255,176,40,${0.5 * breathe})`); fill.addColorStop(1, `rgba(255,176,40,${0.14 * breathe})`);
      ctx.fillStyle = fill; ctx.fill();
      ctx.shadowColor = 'rgba(255,170,30,.85)'; ctx.shadowBlur = 14;
      ctx.strokeStyle = `rgba(200,130,20,${0.7 * breathe})`; ctx.lineWidth = 1.2; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.restore();
      /* network lines */
      links.forEach((l) => {
        ctx.strokeStyle = l.hub ? 'rgba(176,108,20,.55)' : 'rgba(176,108,20,.28)';
        ctx.lineWidth = l.hub ? 0.9 : 0.7;
        ctx.beginPath(); ctx.moveTo(X(l.a), Y(l.a)); ctx.lineTo(X(l.b), Y(l.b)); ctx.stroke();
      });
      /* sparks travelling along the lines */
      links.forEach((l) => {
        const f = ((t * l.sp + l.ph) % 1 + 1) % 1;
        const ax = X(l.a), ay = Y(l.a), bx = X(l.b), by = Y(l.b);
        const px = ax + (bx - ax) * f, py = ay + (by - ay) * f, tf = Math.max(0, f - 0.07);
        const tx = ax + (bx - ax) * tf, ty = ay + (by - ay) * tf;
        const tail = ctx.createLinearGradient(tx, ty, px, py);
        tail.addColorStop(0, 'rgba(255,170,30,0)'); tail.addColorStop(1, 'rgba(255,190,60,.95)');
        ctx.strokeStyle = tail; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(px, py); ctx.stroke();
        const g = ctx.createRadialGradient(px, py, 0, px, py, 7);
        g.addColorStop(0, 'rgba(255,214,110,.95)'); g.addColorStop(0.4, 'rgba(240,150,20,.55)'); g.addColorStop(1, 'rgba(240,150,20,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill();
      });
      /* city nodes, twinkling */
      CITIES.forEach((c, i) => {
        const x = X(c), y = Y(c), tw = 0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.7);
        const g = ctx.createRadialGradient(x, y, 0, x, y, 11);
        g.addColorStop(0, `rgba(255,190,60,${0.35 + 0.35 * tw})`); g.addColorStop(1, 'rgba(255,190,60,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill();
        ctx.fillStyle = '#FFE3A0'; ctx.strokeStyle = '#8A5A12'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x, y, 2.4 + tw * 0.8, 0, 7); ctx.fill(); ctx.stroke();
      });
      /* Ethiopia hub */
      const gh = ctx.createRadialGradient(hx, hy, 0, hx, hy, 26 + 6 * Math.sin(t * 2));
      gh.addColorStop(0, 'rgba(255,200,70,.9)'); gh.addColorStop(1, 'rgba(255,170,30,0)');
      ctx.fillStyle = gh; ctx.beginPath(); ctx.arc(hx, hy, 32, 0, 7); ctx.fill();
      ctx.fillStyle = '#FFF1C2'; ctx.strokeStyle = '#8A5A12'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(hx, hy, 4.6, 0, 7); ctx.fill(); ctx.stroke();
      ctx.font = '700 9px Inter, Arial, sans-serif'; ctx.fillStyle = '#4A2F08'; ctx.fillText('ETHIOPIA', hx + 10, hy + 18);
    }
    function frame(now) { draw(now / 1000); raf = requestAnimationFrame(frame); }
    function start() { if (!running && !reduce) { running = true; raf = requestAnimationFrame(frame); } }
    function stop() { running = false; cancelAnimationFrame(raf); }
    window.addEventListener('resize', resize, { passive: true });
    if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => (en.isIntersecting ? start() : stop())).observe(cv); else start();
    resize();
  })();
  
  /* Collapsible portfolio */
  (function workToggle() {
    const btn = document.querySelector('#work-toggle'), grid = document.querySelector('#work-grid');
    if (!btn || !grid) return;
    const set = (open) => { grid.classList.toggle('is-collapsed', !open); btn.setAttribute('aria-expanded', String(open)); btn.querySelector('span').textContent = open ? 'Hide concept previews' : 'Show concept previews'; btn.querySelector('i').textContent = open ? '–' : '+'; };
    btn.addEventListener('click', () => set(grid.classList.contains('is-collapsed')));
    document.querySelectorAll('a[href="#work"]').forEach((a) => a.addEventListener('click', () => set(true)));
    if (location.hash === '#work') set(true);
  })();
  
  /* Eyeplus AI chat.
     Works out of the box with a built-in assistant that answers from this site's content.
     To use a real AI model, set AI_ENDPOINT to your own server URL (never put an API key in this file).
     The endpoint receives POST {messages:[{role,content}]} and must return JSON {reply:"…"}. */
  (function aiChat() {
    const AI_ENDPOINT = '';
    const $ = (s) => document.querySelector(s);
    const panel = $('#ai-panel'), launch = $('#ai-launch'), log = $('#ai-log'), input = $('#ai-input');
    if (!panel || !launch) return;
    const history = [];
    const MAIL = '<a href="mailto:info@eyeplustrading.com">info@eyeplustrading.com</a>';
    const KB = [
      { k: ['hello', 'hi', 'hey', 'good morning', 'good afternoon', 'selam'], a: 'Hello! I can tell you about Eyeplus capabilities, our approach, the team or how to reach us. What would you like to know?' },
      { k: ['software', 'app', 'application', 'web', 'mobile', 'integration', 'product development'], a: 'Software: purpose-built digital products and applications shaped around the way your team works. That covers product development, web and mobile, and integration.' },
      { k: ['infrastructure', 'cloud', 'network', 'data', 'server', 'managed'], a: 'Infrastructure: resilient foundations that keep your systems connected, available and ready to grow. That covers cloud and data, networks and managed systems.' },
      { k: ['security', 'cyber', 'protect', 'risk', 'hardening'], a: 'Cybersecurity: practical protection for your people, information and operations. That covers risk and readiness, secure systems and awareness.' },
      { k: ['training', 'skills', 'learn', 'course', 'literacy', 'enablement'], a: 'Digital Skills Training: hands-on learning that gives individuals and teams the confidence to use technology well. That covers digital literacy, team enablement and future skills.' },
      { k: ['service', 'capabilit', 'offer', 'what do you do', 'what can you', 'help'], a: 'We organise our work around four capabilities:\n• Software\n• Infrastructure\n• Cybersecurity\n• Digital Skills Training\nAsk me about any of them for more detail.' },
      { k: ['method', 'process', 'approach', 'how do you work', 'steps'], a: 'Our approach has four steps:\n1. Listen closely: we learn your context, people and priorities.\n2. Make a clear plan: we map the opportunity and choose a practical path.\n3. Build with care: we create, integrate and secure solutions with your team.\n4. Grow together: we transfer knowledge and keep improving.' },
      { k: ['team', 'who', 'people', 'staff', 'engineer', 'architect', 'manager'], a: 'A core team of three leads every engagement (Division Head, Business Development & Partnership Lead, and Systems & Presales Engineer), backed by specialists: project managers, a software architect, a solution and network architect, a systems engineer and a cybersecurity engineer.' },
      { k: ['partner', 'vendor', 'huawei', 'cisco', 'ibm', 'dell', 'hpe', 'lenovo', 'palo alto', 'juniper'], a: 'We work across a partner ecosystem of platforms, security specialists, learning networks and local innovators. The vendor wordmarks on the site are shown for illustration until partnership authorisations are confirmed.' },
      { k: ['portfolio', 'work', 'case', 'project', 'example', 'client'], a: 'The portfolio section shows concept previews of how connected technology could make a difference. They are concepts, not client case studies. Use the "Show concept previews" button in that section to open them.' },
      { k: ['contact', 'email', 'mail', 'phone', 'call', 'reach', 'number', 'talk', 'meet', 'quote', 'price', 'cost', 'proposal'], a: 'The best way to start is a conversation. Email ' + MAIL + ' (general) or <a href="mailto:tech@eyeplustrading.com">tech@eyeplustrading.com</a> (technical), or call <a href="tel:+251986999000">+251 986999000</a>. You can also use the contact form on this page. Pricing depends on the scope, so the team will respond after hearing what you need.' },
      { k: ['perception', 'tagline', 'motto', 'about', 'eyeplus'], a: 'Eyeplus Technologies helps organisations build stronger digital foundations with thoughtful software, dependable infrastructure, practical security and skills that last. Our promise: Perception Beyond Limits.' },
    ];
    function local(q) {
      const t = q.toLowerCase(); let best = null, score = 0;
      KB.forEach((e) => { const n = e.k.filter((w) => t.includes(w)).length; if (n > score) { score = n; best = e; } });
      return best ? best.a : 'I can help with our four capabilities, our approach, the team, partners, and how to contact us. For anything more specific, please write to ' + MAIL + ' and the team will get back to you.';
    }
    async function answer(q) {
      if (!AI_ENDPOINT) { await new Promise((r) => setTimeout(r, 600)); return local(q); }
      try {
        const r = await fetch(AI_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history }) });
        const d = await r.json(); return d.reply || local(q);
      } catch (e) { return local(q); }
    }
    function add(text, who, html) {
      const el = document.createElement('div'); el.className = 'ai-msg ' + who;
      if (html) el.innerHTML = text; else el.textContent = text;
      log.appendChild(el); log.scrollTop = log.scrollHeight; return el;
    }
    async function ask(q) {
      q = q.trim(); if (!q) return;
      add(q, 'me'); history.push({ role: 'user', content: q });
      const dots = add('<span class="ai-typing"><i></i><i></i><i></i></span>', 'bot', true);
      const a = await answer(q); dots.remove();
      add(a, 'bot', true); history.push({ role: 'assistant', content: a.replace(/<[^>]+>/g, '') });
    }
    const chips = ['What do you offer?', 'How do you work?', 'Meet the team', 'Contact us'];
    chips.forEach((c) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = c; b.addEventListener('click', () => ask(c)); $('#ai-chips').appendChild(b); });
    if (AI_ENDPOINT) $('#ai-note').textContent = 'AI-generated answers can contain mistakes. Please confirm important details with the team.';
    function open(on) {
      panel.hidden = !on; launch.setAttribute('aria-expanded', String(on));
      if (on) { if (!log.children.length) add('Hi, I’m the Eyeplus assistant. Ask me about our services, our approach, the team or how to get in touch.', 'bot'); input.focus(); }
    }
    launch.addEventListener('click', () => open(panel.hidden));
    $('#ai-close').addEventListener('click', () => { open(false); launch.focus(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) open(false); });
    $('#ai-form').addEventListener('submit', (e) => { e.preventDefault(); const v = input.value; input.value = ''; ask(v); });
  })();
  
  
}
