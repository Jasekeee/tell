import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installNetWatch } from './netwatch';

// Install the request counter BEFORE Firebase loads (App is imported dynamically below).
installNetWatch();

const root = createRoot(document.getElementById('root')!);
import('./App')
  .then(({ default: App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch((e: Error) =>
    root.render(
      <pre style={{ color: '#b3261e', padding: 24 }}>Startup error: {e.message}</pre>,
    ),
  );
