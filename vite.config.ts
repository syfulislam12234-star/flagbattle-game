import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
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
        },
      },
      // Ensures dist/index.html loads cleanly in Tauri WebView2 (tauri:// / http://tauri.localhost)
      // and file:// by removing crossorigin attributes and using classic defer script when safe.
      {
        name: 'tauri-safe-html',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const indexPath = path.resolve(distDir, 'index.html');
          if (!fs.existsSync(indexPath)) {
            return;
          }
          let html = fs.readFileSync(indexPath, 'utf8');
          // Strip crossorigin attributes from local script and stylesheet tags
          html = html.replace(
            /(<(?:script|link)\b[^>]*?)\s+crossorigin(?:=(?:"[^"]*"|'[^']*'|[^\s>]*))?/gi,
            '$1'
          );
          // Convert type="module" to defer only when the referenced JS bundle has zero module syntax
          html = html.replace(
            /<script\b([^>]*?)\btype="module"([^>]*?)\bsrc="(\.\/assets\/[^"]+\.js)"([^>]*)><\/script>/gi,
            (match, before, mid, relSrc, after) => {
              const jsPath = path.resolve(distDir, relSrc);
              if (!fs.existsSync(jsPath)) {
                return match;
              }
              const js = fs.readFileSync(jsPath, 'utf8');
              const usesModuleSyntax =
                /import\.meta/.test(js) ||
                /(^|[;\n}])\s*import\s+/.test(js) ||
                /(^|[;\n}])\s*export\s+/.test(js) ||
                /\bimport\s*\(/.test(js);
              if (usesModuleSyntax) {
                return match;
              }
              return `<script${before}defer${mid}src="${relSrc}"${after}></script>`;
            }
          );
          fs.writeFileSync(indexPath, html, 'utf8');
        },
      },
    ],
    build: {
      modulePreload: false,
    },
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
