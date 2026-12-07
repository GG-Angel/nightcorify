import { createRoot } from 'react-dom/client';
import '@/ui/base.css';
import { App } from '@/options/App';

const container = document.getElementById('root');
if (!container) throw new Error('Missing options root.');
createRoot(container).render(<App />);
