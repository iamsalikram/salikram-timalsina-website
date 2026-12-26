import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'bundle-hygiene-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          // Exclude any dev-only, upload, or legacy asset folders from production bundles.
          // Permanent official assets live under dist/assets/salikram/ and MUST remain included.
          for (const excluded of ['assets/aistudio', 'assets/extracted', 'assets/v2', 'uploads', 'salikram']) {
            const targetDir = path.resolve(distDir, excluded);
            if (fs.existsSync(targetDir)) {
              fs.rmSync(targetDir, {recursive: true, force: true});
            }
          }
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.join(distDir, '.assetsignore'),
              [
                '/assets/aistudio/',
                '/assets/aistudio/*',
                '/assets/extracted/',
                '/assets/extracted/*',
                '/assets/v2/',
                '/assets/v2/*',
                '/uploads/',
                '/uploads/*',
                '/salikram/',
                '/salikram/*',
              ].join('\n') + '\n'
            );
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
