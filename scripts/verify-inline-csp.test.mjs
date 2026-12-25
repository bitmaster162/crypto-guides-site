import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkPage, scriptPins } from './verify-inline-csp.mjs';

const text = 'window.example = 1;\n';
const digest = "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const header = "script-src 'self' " + digest + "; script-src-attr 'none'";
function config(value = header, source = '/(.*)') {
  return { headers: [{ source, headers: [{ key: 'Content-Security-Policy', value }] }] };
}

test('the reviewed module matches browser-normalized newlines', () => {
  const seen = new Set();
  const html = '<script type="module">' + text.replace('\n', '\r\n') + '</script>';
  assert.equal(checkPage(html, 'index.html', scriptPins(config()), seen), 1);
  assert.deepEqual([...seen], [digest]);
});

test('unchanged policy rejects a changed script, including whitespace', () => {
  const html = '<script type="module">' + text + ' </script>';
  assert.throws(() => checkPage(html, 'version/index.html', scriptPins(config()), new Set()), /no reviewed CSP pin/);
});

test('guide metadata and external files are outside the inline inventory', () => {
  const html = '<script type="application/ld+json">{}</script><script type="application/json">[]</script>' +
    '<script src="/file.js"></script>';
  assert.equal(checkPage(html, 'guide.html', scriptPins(config()), new Set()), 0);
});

test('unclosed script examples must remain literal guide text', () => {
  const body = '<div>Example <script> in <head></div><footer>End</footer>';
  const check = html => checkPage(html, 'guide.html', scriptPins(config()), new Set());
  assert.throws(() => check(body), /no reviewed CSP pin/);
  assert.equal(check(body.replace('<script>', '&lt;script>').replace('<head>', '&lt;head>')), 0);
});

test('reject a missing, partial, duplicate or ambiguous site policy', () => {
  assert.throws(() => scriptPins({}), /site-wide/);
  assert.throws(() => scriptPins(config(header, '/version')), /site-wide/);
  assert.throws(() => scriptPins(config(header + '; ' + header)), /directives/);
  assert.throws(() => scriptPins(config(header.replace(digest, ''))), /pins/);
  assert.throws(() => scriptPins(config(header.replace(digest, digest + ' ' + digest))), /pins/);
});
