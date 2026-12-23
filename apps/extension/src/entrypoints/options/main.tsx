import { createRoot } from 'react-dom/client';
import { createHashRouter, Navigate, RouterProvider } from 'react-router';
import '@/assets/extension.css';
import { SkinEditorPage } from '@/features/skins/components/SkinEditorPage';
import { OptionsApp } from './OptionsApp';
import { optionsSections } from './sections/options-sections';

const firstSection = <Navigate to={optionsSections[0].id} replace />;

const router = createHashRouter([
  {
    path: '/',
    element: <OptionsApp />,
    children: [
      { index: true, element: firstSection },
      ...optionsSections.map(({ id, Content }) => ({ path: id, element: <Content /> })),
      { path: 'skins/:mode/:skinId', element: <SkinEditorPage /> },
      { path: '*', element: firstSection },
    ],
  },
]);

const container = document.getElementById('root');
if (!container) {
  throw new Error('Missing options root.');
}

createRoot(container).render(<RouterProvider router={router} />);
