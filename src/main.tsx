import { createRoot } from 'react-dom/client';
import '@fontsource-variable/noto-sans-thai';
import './styles.css';
import './i18n';
import { App } from './app';

createRoot(document.getElementById('root')!).render(<App />);
