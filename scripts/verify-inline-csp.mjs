// The header is reviewed independently. Never populate it from the build being checked.
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';

export function scriptPins(config) {
  const headers = (config.headers ?? []).flatMap(rule =>
    (rule.headers ?? []).filter(h => h.key.toLowerCase() === 'content-security-policy')
      .map(h => ({ source: rule.source, value: h.value })));
  if (headers.length !== 1 || headers[0].source !== '/(.*)') {
    throw new Error('Expected one enforced site-wide Content-Security-Policy');
  }
  const rules = headers[0].value.split(';').map(s => s.trim().split(/\s+/));
  const find = name => rules.filter(([key]) => key.toLowerCase() === name);
  const scripts = find('script-src');
  const attrs = find('script-src-attr');
  if (scripts.length !== 1 || find('script-src-elem').length ||
      attrs.length !== 1 || attrs[0].slice(1).join(' ') !== "'none'") {
    throw new Error('Review the script directives before changing this policy');
  }
  const sources = scripts[0].slice(1);
  const pins = sources.filter(s => /^'sha256-[a-zA-Z0-9+/]{43}='$/.test(s));
  if (!sources.includes("'self'") || !pins.length || sources.length !== pins.length + 1 ||
      new Set(pins).size !== pins.length) {
    throw new Error('Expected same-origin scripts and distinct reviewed SHA-256 pins');
  }
  return new Set(pins);
}

export function checkPage(html, file, allowed, seen) {
  // Use the parsed text the browser will hash, including significant whitespace.
  const pending = [parse(html)];
  let count = 0;
  while (pending.length) {
    const node = pending.pop();
    if (node.childNodes) pending.push(...node.childNodes);
    if (node.tagName !== 'script') continue;
    const attrs = Object.fromEntries(node.attrs.map(a => [a.name, a.value]));
    if ('src' in attrs) continue;
    const type = (attrs.type ?? '').trim().toLowerCase();
    if (type === 'application/json' || type === 'application/ld+json') continue;
    const script = node.childNodes.map(child => child.value ?? '').join('');
    if (!script.trim()) continue;
    const pin = "'sha256-" + createHash('sha256').update(script).digest('base64') + "'";
    if (!allowed.has(pin)) {
      throw new Error('Inline script in ' + file + ' has no reviewed CSP pin. Review the emitted code before updating vercel.json.');
    }
    seen.add(pin);
    count++;
  }
  return count;
}

export async function verify(root) {
  const allowed = scriptPins(JSON.parse(await readFile(resolve(root, 'vercel.json'), 'utf8')));
  const dir = resolve(root, 'dist');
  const pages = (await readdir(dir, { recursive: true })).filter(f => f.endsWith('.html'));
  if (!pages.length) throw new Error('No compiled HTML to check');
  const seen = new Set();
  let scripts = 0;
  for (const file of pages) {
    scripts += checkPage(await readFile(resolve(dir, file), 'utf8'), file, allowed, seen);
  }
  if (seen.size !== allowed.size) throw new Error('Unused CSP pin. Review scripts and vercel.json.');
  return { pages: pages.length, scripts, pins: seen.size };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log('INLINE_CSP=PASS', await verify(fileURLToPath(new URL('../', import.meta.url))));
}
