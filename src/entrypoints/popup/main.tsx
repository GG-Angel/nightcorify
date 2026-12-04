import { createRoot } from 'react-dom/client';
import '@/popup/styles/base.css';
import '@/popup/skins/schemes.css';
import { App } from '@/popup/App';

const container = document.getElementById('root');
if (!container) throw new Error('Missing popup root.');
createRoot(container).render(<App />);
