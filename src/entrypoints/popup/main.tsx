import { createRoot } from 'react-dom/client';
import '@/styles/base.css';
import '@/skins/schemes.css';
import { App } from '@/App';

const container = document.getElementById('root');
if (!container) throw new Error('Missing popup root.');
createRoot(container).render(<App />);
