/* Anonymous interaction tracking: page views, navigation clicks, CTA clicks, section views and scroll depth.
   No cookies and no personal data. Respects the browser's Do Not Track setting. */
const store = (s, k) => { try { let v = s.getItem(k); if (!v) { v = (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 16); s.setItem(k, v); } return v; } catch { return 'anon' + Math.random().toString(36).slice(2, 10); } };
const visitor = () => store(localStorage, 'eyeplus-vid');
const session = () => store(sessionStorage, 'eyeplus-sid');
const device = () => (innerWidth < 700 ? 'mobile' : innerWidth < 1100 ? 'tablet' : 'desktop');
const off = () => navigator.doNotTrack === '1' || location.pathname.startsWith('/admin');

export function track(type, label = '') {
  if (off()) return;
  let ref = ''; try { ref = document.referrer ? new URL(document.referrer).host : ''; } catch { /* ignore */ }
  const body = JSON.stringify({ type, label: String(label).replace(/\s+/g, ' ').trim().slice(0, 120), path: location.pathname, visitor: visitor(), session: session(), ref: ref === location.host ? '' : ref, device: device() });
  const blob = new Blob([body], { type: 'application/json' });
  if (!(navigator.sendBeacon && navigator.sendBeacon('/api/track', blob))) fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
}

const once = (key) => { try { if (sessionStorage.getItem(key)) return false; sessionStorage.setItem(key, '1'); } catch { /* ignore */ } return true; };

export function startTracking() {
  if (off()) return;
  if (once('eyeplus-pv')) track('pageview');
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('a, button'); if (!el) return;
    const text = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim(), href = el.getAttribute('href') || '';
    if (el.id === 'ai-launch') return track('chat_open', 'Ask Eyeplus AI');
    if (/^(mailto|tel):/.test(href)) return track('contact_click', href.replace(/^(mailto|tel):/, ''));
    if (href.startsWith('#') && href.length > 1) return track('nav', `${href} · ${text}`.slice(0, 120));
    if (el.matches('.button, .underlined-link, .text-link, .work-toggle')) return track('cta', text);
    if (el.hasAttribute('data-theme-set')) return track('theme', text);
  }, { capture: true });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return; const id = en.target.id || 'hero';
      if (once('eyeplus-sec-' + id)) track('section_view', id); io.unobserve(en.target);
    }), { threshold: 0.35 });
    document.querySelectorAll('.hero-band, main section[id]').forEach((s) => io.observe(s));
  }
  const marks = [25, 50, 75, 100];
  addEventListener('scroll', () => {
    const max = document.documentElement.scrollHeight - innerHeight; if (max <= 0) return;
    const pct = (scrollY / max) * 100; marks.forEach((m) => { if (pct >= m - 1 && once('eyeplus-scroll-' + m)) track('scroll', String(m)); });
  }, { passive: true });
}
