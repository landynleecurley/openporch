/* Copies what the PDF viewer loads while it runs (letters, scans, icons) to where the browser can get it. Runs after `npm install`. */
import { cpSync, rmSync } from 'node:fs';

const from = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const to = new URL('../public/pdf/', import.meta.url);
rmSync(to, { recursive: true, force: true });
for (const part of ['cmaps', 'standard_fonts', 'wasm']) cpSync(new URL(part, from), new URL(part, to), { recursive: true });
cpSync(new URL('web/images', from), new URL('images', to), { recursive: true });
