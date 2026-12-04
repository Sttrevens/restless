// Inline the Vite build into one HTML file that opens without a server.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const dist = new URL('../dist/', import.meta.url);
let html = await readFile(new URL('index.html', dist), 'utf8');
const script = html.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/);
const style = html.match(/<link rel="stylesheet" crossorigin href="([^"]+)">/);
if (!script || !style) throw new Error('Unexpected build output');
const js = await readFile(new URL(`.${script[1]}`, dist), 'utf8');
const css = await readFile(new URL(`.${style[1]}`, dist), 'utf8');
if (/\bimport\s*\(/.test(js)) throw new Error('Bundle has dynamic imports');
html = html.replace(style[0], () => `<style>${css}</style>`);
html = html.replace(script[0], '');
html = html.replace('</body>', () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script></body>`);
if (/src="\/|href="\//.test(html)) throw new Error('External reference left');
const out = new URL('../Restless.html', import.meta.url);
await writeFile(out, html);
console.log(`Restless.html ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB  SHA256 ${createHash('sha256').update(html).digest('hex').slice(0, 16)}`);
