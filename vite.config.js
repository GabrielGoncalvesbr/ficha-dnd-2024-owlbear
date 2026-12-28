import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { main: 'index.html', background: 'background.html' } } },
  server: {
    host: '127.0.0.1',
    cors: { origin: 'https://www.owlbear.rodeo' }
  }
});
