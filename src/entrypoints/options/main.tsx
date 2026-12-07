import { createRoot } from 'react-dom/client';
import '@/assets/extension.css';
import { OptionsApp } from './OptionsApp';

const container = document.getElementById('root');
if (!container) throw new Error('Missing options root.');
createRoot(container).render(<OptionsApp />);
