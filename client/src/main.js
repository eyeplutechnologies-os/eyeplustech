import { createRoot } from 'react-dom/client';
import './site.css';
import App from './App.js';

/* No StrictMode: the page behaviours in legacy.js attach listeners once, and StrictMode would mount twice in development. */
createRoot(document.getElementById('root')).render(<App />);
