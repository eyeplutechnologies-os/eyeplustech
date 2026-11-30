import { lazy, Suspense, useEffect } from 'react';
import Site from './Site.js';
import { CmsProvider } from './cms.js';
import { initLegacy } from './legacy.js';
import { startTracking, track } from './track.js';

const Admin = lazy(() => import('./admin/Admin.js'));

async function onContact(e) {
  e.preventDefault();
  const form = e.currentTarget; if (!form.reportValidity()) return;
  const note = document.querySelector('#form-note'), data = Object.fromEntries(new FormData(form));
  const say = (text, ok) => { if (note) { note.textContent = text; note.classList.toggle('is-success', ok); } };
  try {
    const r = await fetch('/api/enquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'failed');
    form.reset(); say('Thank you. Your message has been received and the team will be in touch soon.', true); track('enquiry_submit', data.interest || '');
  } catch (err) { say(err.message && err.message !== 'failed' ? err.message : 'Sorry, we could not send that. Please email info@eyeplustrading.com.', false); }
}

function PublicSite() {
  useEffect(() => { initLegacy(); startTracking(); }, []);
  return <Site onContact={onContact} />;
}

export default function App() {
  if (location.pathname.startsWith('/admin')) return <Suspense fallback={null}><Admin /></Suspense>;
  return <CmsProvider><PublicSite /></CmsProvider>;
}
