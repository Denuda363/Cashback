import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';

try {
  const savedTheme = localStorage.getItem('cashback_app_theme_v1');
  const validThemes = [
    'classic',
    'glass',
    '3d',
    'glossy',
    'motion3d',
    'neomorph',
    'emerald_gold',
    'cyber_prism',
    'titanium',
    'sunset_warm',
  ];
  if (savedTheme && validThemes.includes(savedTheme)) {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }
} catch {
  // ignore theme initialization error
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
