const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const indexHtml = path.join(rootDir, 'index.html');
const publicDir = path.join(rootDir, 'public');

fs.mkdirSync(distDir, { recursive: true });
fs.copyFileSync(indexHtml, path.join(distDir, 'index.html'));

if (fs.existsSync(publicDir)) {
  fs.cpSync(publicDir, distDir, { recursive: true });
}

console.log('Static 503 maintenance page built successfully for Vercel deployment.');
