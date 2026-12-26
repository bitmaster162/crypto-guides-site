// These static articles mix authored tables and lists with literal HTML, XML,
// Rust and C++ examples. Keep the small set of editorial tags explicit.
// A table in a sentence or a code example is text, not a layout instruction.
const table = /^[ \t]*<table(?: class="(?:table-comparison|scio-table)")?>(?=\s*<thead>)[\s\S]*?<\/table>/gm;
const inline = /<(?!\/?(?:strong|code|b)>|br\/?>|ul>(?=\s*<li>)|\/ul>|\/?li>)/g;
const cells = /<(?!table(?: class="(?:table-comparison|scio-table)")?>|\/table>|\/?(?:thead|tbody|tr|th|td|strong|code|b)>|br\/?>)/g;

function prose(text) {
  return text.replace(inline, '&lt;').replace(/\n/g, '<br>');
}

export function renderGuideBody(text) {
  let result = '';
  let cursor = 0;
  for (const block of text.matchAll(table)) {
    result += prose(text.slice(cursor, block.index));
    // Inserting <br> between table rows makes browsers move the breaks outside
    // the table, leaving a large gap before the first row.
    result += '<div class="article-table" role="region" aria-label="Таблица" tabindex="0">'
      + block[0].replace(cells, '&lt;') + '</div>';
    cursor = block.index + block[0].length;
  }
  return result + prose(text.slice(cursor));
}
