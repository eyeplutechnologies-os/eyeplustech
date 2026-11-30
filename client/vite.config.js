import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // JSX is written inside .js files, so tell Vite/esbuild to parse every .js file in src as JSX.
  plugins: [react({ include: /\.(js|jsx)$/ })],
  esbuild: { loader: 'jsx', include: /src\/.*\.js$/, exclude: [] },
  optimizeDeps: { esbuildOptions: { loader: { '.js': 'jsx' } } },
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } },
});
