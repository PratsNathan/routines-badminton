import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relative : l'app peut être hébergée dans n'importe quel sous-dossier (hébergement statique).
export default defineConfig({
  base: './',
  plugins: [react()],
});
