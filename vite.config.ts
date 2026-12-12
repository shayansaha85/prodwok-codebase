import path from 'path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { prodwokWorkspacePlugin } from './server/workspacePlugin';

export default defineConfig({
  plugins: [
    prodwokWorkspacePlugin(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.png', 'wordmark.png'],
      manifest: {
        name: 'prodwok',
        short_name: 'prodwok',
        description: 'All-in-one task management, Pomodoro timer, Kanban boards, and notes.',
        theme_color: '#12151E',
        background_color: '#f9fafc',
        display: 'standalone',
        icons: [
          {
            src: '/logo.png',
            sizes: '494x493',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
