import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFragment } from 'parse5';
import { renderGuideBody } from '../src/lib/guide-body.mjs';

function inspect(source) {
  const fragment = parseFragment('<article>' + renderGuideBody(source) + '</article><footer>End</footer>');
  assert.deepEqual(fragment.childNodes.map(n => n.tagName), ['article', 'footer']);
  const tags = [];
  function read(node) {
    if (node.tagName) tags.push(node.tagName);
    return node.value ?? (node.childNodes || []).map(read).join('');
  }
  return { text: read(fragment.childNodes[0]), tags };
}

const sample = '<table>\n  <thead><tr><th>Metric</th></tr></thead>\n'
  + '<tbody><tr><td>1 &lt; 2</td></tr></tbody>\n</table>';

test('a complete table stays in a focusable scroll region without stray row breaks', () => {
  const { text, tags } = inspect(sample);
  assert.ok(text.includes('1 < 2'));
  assert.deepEqual(tags, ['article', 'div', 'table', 'thead', 'tr', 'th', 'tbody', 'tr', 'td']);
  assert.match(renderGuideBody(sample), /role="region"[^>]*tabindex="0"/);
});

test('inline examples do not absorb the article tail, its footer or the next table', () => {
  const prose = 'HTML <ul>, <ol>, <table> с <thead>, <tbody> или <div>.';
  const { text, tags } = inspect(prose + '\n' + sample + '\n' + prose + ' Конец');
  assert.ok(text.startsWith(prose) && text.endsWith(prose + ' Конец'));
  assert.equal(tags.filter(t => t === 'table').length, 1);
  assert.ok(!tags.includes('ul') && !tags.includes('ol'));
});

test('RSS, markup, nested types and filenames remain visible as printed', () => {
  const source = '<script> внутри <head> или <body>. <media:content> <symbol> <Arc<SharedState>> <iostream> <id>';
  assert.deepEqual(inspect(source), { text: source, tags: ['article'] });
});

test('existing bold, code, list and line breaks are retained', () => {
  const { text, tags } = inspect('<b>B</b>\n<strong>Header</strong><ul><li><code>C</code></li></ul><br/>');
  assert.equal(text, 'BHeaderC');
  assert.deepEqual(tags, ['article', 'b', 'br', 'strong', 'ul', 'li', 'code', 'br']);
});

test('examples inside sentences stay literal even if they contain complete table HTML', () => {
  const sentence = 'Example: <table><thead><tr><th>A</th></tr></thead></table>';
  assert.deepEqual(inspect(sentence), { text: sentence, tags: ['article'] });
  assert.equal(inspect('line\n<table> text').text, 'line<table> text');
});

test('existing editorial table classes remain available', () => {
  for (const name of ['table-comparison', 'scio-table']) {
    const source = sample.replace('<table>', '<table class="' + name + '">');
    assert.ok(renderGuideBody(source).includes('<table class="' + name + '">'));
  }
});

test('the Quick Answer template copies as source and keeps adjacent editorial markup', () => {
  const source = '<!-- Answer Capsule --><p><strong>[Ключевая концепция/термин]</strong> &amp; <em>ETH</em></p>';
  const { text, tags } = inspect(source + '\n<strong>Next</strong>\n' + sample);
  assert.ok(renderGuideBody(source).startsWith('<span class="guide-source">'));
  assert.equal(text, source + 'Next\n  Metric\n1 < 2\n');
  assert.equal(tags.filter(t => t === 'strong').length, 1);
  assert.ok(inspect('<ul>\n<li>B</li>\n</ul>').tags.includes('ul'));
  assert.equal(tags.filter(t => t === 'table').length, 1);
});
