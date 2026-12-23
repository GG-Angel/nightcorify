import { createRoot } from 'react-dom/client';
import '@/assets/extension.css';
import { PopupApp } from './PopupApp';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Missing popup root.');
}

createRoot(container).render(<PopupApp />);
