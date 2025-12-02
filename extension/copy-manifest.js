import { copyFileSync } from 'fs';
copyFileSync('manifest.json', 'dist/manifest.json');
console.log('✓ Manifest copied successfully');

