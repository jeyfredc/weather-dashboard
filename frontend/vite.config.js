import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    // En Docker sobre Windows/macOS el bind mount no propaga eventos de archivos; sin polling no hay recarga.
    watch: { usePolling: true, interval: 300 },
  },
});
