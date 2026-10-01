import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { convert, markdownToHtml, htmlToMarkdown } from '../src/converter.js';

test('markdown to html supports common blocks and inline formatting', () => {
  const html = markdownToHtml('# Hello\n\nThis is **bold** and [linked](https://example.com).\n\n- One\n- Two');
  assert.match(html, /<h1>Hello<\/h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<a href="https:\/\/example.com">linked<\/a>/);
  assert.match(html, /<ul>\n<li>One/);
  assert.match(html, /<\/li>\n<li>Two/);
  assert.match(html, /<\/ul>/);
});

test('html to markdown supports headings, links, and lists', () => {
  const markdown = htmlToMarkdown('<h2>Hello</h2><p>This is <strong>bold</strong> and <a href="https://example.com">linked</a>.</p><ol><li>One</li><li>Two</li></ol>');
  assert.match(markdown, /## Hello/);
  assert.match(markdown, /\*\*bold\*\*/);
  assert.match(markdown, /\[linked\]\(https:\/\/example.com\)/);
  assert.match(markdown, /1\. One\n2\. Two/);
});

test('multiline code blocks keep line breaks in both directions', () => {
  const markdown = '```js\nconst message = "hello";\nconsole.log(message);\n```';
  const html = markdownToHtml(markdown);
  assert.match(html, /<pre class="language-js">const message = "hello";\nconsole\.log\(message\);<\/pre>/);

  const converted = htmlToMarkdown('<pre><code>const message = "hello";\nconsole.log(message);</code></pre>');
  assert.equal(converted, '```\nconst message = "hello";\nconsole.log(message);\n```');
});

test('html br tags inside code blocks become markdown code line breaks', () => {
  const converted = htmlToMarkdown('<pre><code>[mysqld_multi]<br>mysqld = /usr/local/bin/mariadbd-safe<br>mysqladmin = /usr/local/bin/mariadbd-admin</code></pre>');
  assert.equal(
    converted,
    '```\n[mysqld_multi]\nmysqld = /usr/local/bin/mariadbd-safe\nmysqladmin = /usr/local/bin/mariadbd-admin\n```'
  );
});

test('literal br markers inside code blocks become markdown code line breaks', () => {
  const converted = htmlToMarkdown('<pre><code>[mysqld_multi]&lt;br&gt;mysqld = /usr/local/bin/mariadbd-safe&lt;br /&gt;mysqladmin = /usr/local/bin/mariadbd-admin</code></pre>');
  assert.equal(
    converted,
    '```\n[mysqld_multi]\nmysqld = /usr/local/bin/mariadbd-safe\nmysqladmin = /usr/local/bin/mariadbd-admin\n```'
  );
});

test('collapsed ini-like code blocks are repaired when break tags are missing', () => {
  const converted = htmlToMarkdown('<pre><code>[mysqld_multi]mysqld     = /usr/local/bin/mariadbd-safemysqladmin = /usr/local/bin/mariadbd-adminuser       = multi_adminpassword   = multipass[mysqld2]socket     = /tmp/mysql.sock2port       = 3307pid-file   = /usr/local/mysql/var2/hostname.pid2datadir    = /usr/local/mysql/var2</code></pre>');
  assert.equal(
    converted,
    '```\n[mysqld_multi]\nmysqld     = /usr/local/bin/mariadbd-safe\nmysqladmin = /usr/local/bin/mariadbd-admin\nuser       = multi_admin\npassword   = multipass\n[mysqld2]\nsocket     = /tmp/mysql.sock2\nport       = 3307\npid-file   = /usr/local/mysql/var2/hostname.pid2\ndatadir    = /usr/local/mysql/var2\n```'
  );
});

test('line breaks render correctly in markdown previews', () => {
  assert.equal(markdownToHtml('Line one  \nLine two'), '<p>Line one<br>Line two</p>');
  assert.equal(markdownToHtml('Line one\\\nLine two'), '<p>Line one<br>Line two</p>');

  const markdown = htmlToMarkdown('<p>Line one<br>Line two</p>');
  assert.equal(markdown, 'Line one  \nLine two');
  assert.equal(markdownToHtml(markdown), '<p>Line one<br>Line two</p>');
});

test('double html line breaks become paragraph breaks in markdown previews', () => {
  const markdown = htmlToMarkdown('<p>Line one<br><br>Line two</p>');
  assert.equal(markdown, 'Line one  \n  \nLine two');
  assert.equal(markdownToHtml(markdown), '<p>Line one</p>\n<p>Line two</p>');
});

test('nested lists in ordered lists convert correctly', () => {
  const html = markdownToHtml('1. Item 1\n2. Item 2\n  - Bullet point\n    - Deep\n3. Item 3');
  assert.match(html, /<ol>/);
  assert.match(html, /<li>Item 2\n<ul>/);
  assert.match(html, /<li>Bullet point\n<ul>\n<li>Deep/);
  assert.match(html, /<\/ul>\n<\/li>\n<li>Item 3/);
  assert.match(html, /<\/ol>/);
});

test('markdown tables convert to html tables', () => {
  const markdown = [
    'Affected vs. fixed versions:',
    '',
    '| Series | Affected (bug present) | Fixed |',
    '|---|---|---|',
    '| 8.4 | 8.4.0 – 8.4.8 | 8.4.10 and later |',
    '| 9.x | 9.0 – 9.6 | 9.7.1 and later |',
  ].join('\n');
  const html = markdownToHtml(markdown);
  assert.match(html, /<p>Affected vs\. fixed versions:<\/p>/);
  assert.match(html, /<table>/);
  assert.match(html, /<th>Series<\/th><th>Affected \(bug present\)<\/th><th>Fixed<\/th>/);
  assert.match(html, /<td>8\.4<\/td><td>8\.4\.0 – 8\.4\.8<\/td><td>8\.4\.10 and later<\/td>/);
  assert.match(html, /<td>9\.x<\/td><td>9\.0 – 9\.6<\/td><td>9\.7\.1 and later<\/td>/);
  assert.match(html, /<\/table>/);
});

test('markdown table alignment markers become text-align styles', () => {
  const html = markdownToHtml('| A | B | C |\n|:---|---:|:---:|\n| 1 | 2 | 3 |');
  assert.match(html, /<th style="text-align:left">A<\/th><th style="text-align:right">B<\/th><th style="text-align:center">C<\/th>/);
  assert.match(html, /<td style="text-align:left">1<\/td><td style="text-align:right">2<\/td><td style="text-align:center">3<\/td>/);
});

test('html tables convert back to markdown tables', () => {
  const markdown = htmlToMarkdown('<table><thead><tr><th>Series</th><th>Fixed</th></tr></thead><tbody><tr><td>8.4</td><td>8.4.10</td></tr></tbody></table>');
  assert.equal(markdown, '| Series | Fixed |\n| --- | --- |\n| 8.4 | 8.4.10 |');
});

test('generic convert rejects unknown directions', () => {
  assert.throws(() => convert('', { direction: 'pdf-to-docx' }), /Unsupported direction/);
});

test('cli uses the shared converter', async () => {
  const { stdout } = await runCli(['bin/mdhtml.js', '--from', 'markdown'], '# CLI');
  assert.equal(stdout.trim(), '<h1>CLI</h1>');
});

function runCli(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', args, { cwd: process.cwd() });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => stdout += chunk);
    child.stderr.on('data', chunk => stderr += chunk);
    child.on('error', reject);
    child.on('close', code => {
      if (code) reject(new Error(stderr || `CLI exited with code ${code}`));
      else resolve({ stdout, stderr });
    });
    child.stdin.end(input);
  });
}

test('underscores in link URLs and snake_case words are not treated as emphasis', () => {
  const html = markdownToHtml('[doc](https://example.com/a_b_c) and [x](https://e.com/_x_ "t_t_t") my_var_name and _em_ and ![i](/p_q_r.png)');
  assert.match(html, /<a href="https:\/\/example.com\/a_b_c">doc<\/a>/);
  assert.match(html, /<a href="https:\/\/e.com\/_x_" title="t_t_t">x<\/a>/);
  assert.match(html, /my_var_name/);
  assert.match(html, /<em>em<\/em>/);
  assert.match(html, /<img src="\/p_q_r.png"/);
});

test('URLs keep a literal ampersand', () => {
  const html = markdownToHtml('[q](https://e.com/?a=1&b=2 "x & y") ![i](/p.png?w=1&h=2) a & b');
  assert.match(html, /<a href="https:\/\/e.com\/\?a=1&b=2" title="x &amp; y">q<\/a>/);
  assert.match(html, /<img src="\/p.png\?w=1&h=2"/);
  assert.match(html, /a &amp; b/);
  assert.doesNotMatch(html, /&amp;amp;/);
});
