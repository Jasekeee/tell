import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installNetWatch } from './netwatch';

// Install the request monitor BEFORE Firebase loads (the app is imported dynamically below).
installNetWatch();

const root = createRoot(document.getElementById('root')!);
// /lab is the developer panel from the spike. Dev builds only: it has a manual ground-truth field
// that must never ship (anyone could use it to probe for the stranger's hidden guess).
const lab = import.meta.env.DEV && location.pathname.startsWith('/lab');
(lab ? import('./App') : import('./app/TellApp'))
  .then(({ default: App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch((e: Error) => root.render(<pre style={{ color: '#b3261e', padding: 24 }}>Startup error: {e.message}</pre>));
