import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'

// Chrome extension build configuration
export default defineConfig({
  plugins: [
    react(),
    // Plugin to copy manifest.json to dist
    {
      name: 'copy-manifest',
      // Copy after all bundles are written
      writeBundle() {
        try {
          const manifestPath = resolve(__dirname, 'manifest.json')
          const distManifestPath = resolve(__dirname, 'dist', 'manifest.json')
          
          // Ensure dist directory exists
          const distDir = resolve(__dirname, 'dist')
          if (!existsSync(distDir)) {
            mkdirSync(distDir, { recursive: true })
          }
          
          const manifestContent = readFileSync(manifestPath, 'utf-8')
          writeFileSync(distManifestPath, manifestContent, 'utf-8')
          console.log('✓ Copied manifest.json to dist')
        } catch (error) {
          console.error('✗ Failed to copy manifest.json:', error)
          throw error
        }
      },
      // Also ensure it's there when build closes (final safety check)
      closeBundle() {
        const manifestPath = resolve(__dirname, 'manifest.json')
        const distManifestPath = resolve(__dirname, 'dist', 'manifest.json')
        
        if (!existsSync(distManifestPath)) {
          try {
            const manifestContent = readFileSync(manifestPath, 'utf-8')
            writeFileSync(distManifestPath, manifestContent, 'utf-8')
            console.log('✓ Manifest.json copied in closeBundle (backup)')
          } catch (error) {
            console.error('✗ Failed to copy manifest.json in closeBundle:', error)
          }
        }
      }
    }
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        // Popup (React app)
        popup: resolve(__dirname, 'index.html'),
        // Background service worker
        background: resolve(__dirname, 'src/background/background.ts'),
        // Content script
        content: resolve(__dirname, 'src/content/contentScript.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          // Organize output files into folders
          if (chunkInfo.name === 'background') {
            return 'background/background.js'
          }
          if (chunkInfo.name === 'content') {
            return 'content/contentScript.js'
          }
          return 'assets/[name]-[hash].js'
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          // Keep assets in assets folder, except for popup HTML
          if (assetInfo.name === 'index.html') {
            return 'index.html'
          }
          return 'assets/[name]-[hash].[ext]'
        }
      }
    }
  }
})
