import { createRoot } from 'react-dom/client';
import '@/popup/base.css';
import '@/popup/appearance/schemes.css';
import { App } from '@/popup/App';

const container = document.getElementById('root');
if (!container) throw new Error('Missing popup root.');
createRoot(container).render(<App />);
