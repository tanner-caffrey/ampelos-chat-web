import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@components': path.resolve(__dirname, './src/sacred/components'),
      '@common': path.resolve(__dirname, './src/sacred/common'),
      '@modules': path.resolve(__dirname, './src/sacred/modules')
    }
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
        additionalData: `@use "sass:math";`
      }
    }
  },
  server: {
    port: 3002,
    hmr: {
      // Enable HMR for auto-reload when agents make changes
      enabled: true,
      protocol: 'ws',
      host: 'localhost'
    },
    watch: {
      // Watch for file changes to trigger reloads
      usePolling: false,
      interval: 100
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3005',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    emptyOutDir: true
  }
});
