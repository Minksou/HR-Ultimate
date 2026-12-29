// Réglages de base appliqués dès l'ouverture (taille du texte, animations, page d'accueil choisie).
try {
  const size = localStorage.getItem('hr-text-size'); if (size) document.documentElement.style.fontSize = `${size}%`;
  if (localStorage.getItem('hr-reduce-motion') === '1') document.documentElement.classList.add('reduce-motion');
  const start = localStorage.getItem('hr-start-page');
  if (start && !window.location.hash.replace(/^#\/?/, '')) window.location.hash = `#/${start}`;
} catch { /* stockage indisponible */ }
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import './styles.css';
import { initialTheme } from './lib/prefs';
import { isDesktopApp, openWeb } from './lib/files';

// Dans l'application de bureau, les liens vers des sites s'ouvrent dans le navigateur de l'ordinateur
if (isDesktopApp()) {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    // Seulement les vrais sites : les pages du logiciel (#/…) restent dans la fenêtre
    if (!a || e.defaultPrevented || !/^https?:/i.test(a.href) || a.origin === window.location.origin || a.getAttribute('href')?.startsWith('#')) return;
    e.preventDefault();
    void openWeb(a.href);
  });
}

// Thème appliqué avant le premier affichage, pour éviter un flash blanc
document.documentElement.dataset.theme = initialTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
