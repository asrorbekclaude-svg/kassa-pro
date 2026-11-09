// Ilova ikonkasini (build/icon.png, 512x512) SVG'dan chizadi - loyihaning
// o'zidagi @resvg/resvg-js orqali. electron-builder undan .ico yasaydi.
const fs = require('fs');
const path = require('path');
const { Resvg } = require('../node_modules/@resvg/resvg-js');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0f2f3b"/>
      <stop offset="0.6" stop-color="#17485a"/>
      <stop offset="1" stop-color="#1f6075"/>
    </linearGradient>
    <radialGradient id="h" cx="0.85" cy="0.1" r="0.7">
      <stop offset="0" stop-color="#4f96ab" stop-opacity="0.7"/>
      <stop offset="1" stop-color="#4f96ab" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#g)"/>
  <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#h)"/>
  <path d="M176 140 V372 M176 262 L318 140 M214 228 L330 372" fill="none" stroke="#ffffff" stroke-width="52" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const png = new Resvg(svg, { fitTo: { mode: 'width', value: 512 } }).render().asPng();
fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'build', 'icon.png'), png);
console.log('build/icon.png yozildi');
