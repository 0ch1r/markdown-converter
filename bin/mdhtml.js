#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { stdin, stdout, stderr, exit } from 'node:process';
import { convert } from '../src/converter.js';

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  stdout.write(`Usage: mdhtml --from markdown|html [--to html|markdown] [--input file] [--output file]\n\nExamples:\n  mdhtml --from markdown --input README.md --output README.html\n  cat page.html | mdhtml --from html > page.md\n`);
  exit(0);
}

try {
  const direction = getDirection(args);
  const input = args.input ? await readFile(args.input, 'utf8') : await readStdin();
  const output = convert(input, { direction });
  if (args.output) await writeFile(args.output, output);
  else stdout.write(output + (output.endsWith('\n') ? '' : '\n'));
} catch (error) {
  stderr.write(`${error.message}\n`);
  exit(1);
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') out.help = true;
    else if (['--from','--to','--input','--output'].includes(arg)) out[arg.slice(2)] = argv[++i];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}

function getDirection(args) {
  if (!args.from) throw new Error('Missing --from markdown|html');
  const from = args.from.toLowerCase();
  const to = (args.to || (from === 'markdown' ? 'html' : 'markdown')).toLowerCase();
  if (from === 'markdown' && to === 'html') return 'markdown-to-html';
  if (from === 'html' && to === 'markdown') return 'html-to-markdown';
  throw new Error('Supported conversions are markdown -> html and html -> markdown');
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let body = '';
    stdin.setEncoding('utf8');
    stdin.on('data', chunk => body += chunk);
    stdin.on('end', () => resolve(body));
    stdin.on('error', reject);
  });
}
