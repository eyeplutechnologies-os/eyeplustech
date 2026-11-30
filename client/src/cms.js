import { createContext, useContext, useEffect, useState } from 'react';

const CACHE = 'eyeplus-content';
const Ctx = createContext({});

/* Loads text edited in the admin. The last copy is cached so repeat visitors see no flash of default text. */
export function CmsProvider({ children }) {
  const [content, setContent] = useState(() => { try { return JSON.parse(localStorage.getItem(CACHE)) || {}; } catch { return {}; } });
  useEffect(() => {
    fetch('/api/content').then((r) => (r.ok ? r.json() : null)).then((c) => {
      if (!c) return; setContent(c); try { localStorage.setItem(CACHE, JSON.stringify(c)); } catch { /* storage full or blocked */ }
    }).catch(() => {});
  }, []);
  return <Ctx.Provider value={content}>{children}</Ctx.Provider>;
}

/* <T k="hero.2" d="Default text" /> renders the edited text when there is one, otherwise the default. */
export function T({ k, d }) {
  const v = useContext(Ctx)[k];
  return v ?? d;
}
