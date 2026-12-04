import { defineConfig } from 'vite';
import tailwindcss from 'tailwindcss';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: './',
  css: {
    postcss: {
      plugins: [tailwindcss({ content: ['./index.html', './src/**/*.{ts,html}'] })]
    }
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rolldownOptions: {
      input: {
        game: fileURLToPath(new URL('./index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin.html', import.meta.url))
      }
    }
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true
  }
});
