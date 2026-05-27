const direction = document.querySelector('#direction');
const input = document.querySelector('#input');
const output = document.querySelector('#output');
const inputPreview = document.querySelector('#inputPreview');
const outputPreview = document.querySelector('#outputPreview');
const inputTitle = document.querySelector('#inputTitle');
const outputTitle = document.querySelector('#outputTitle');
const inputPreviewTitle = document.querySelector('#inputPreviewTitle');
const outputPreviewTitle = document.querySelector('#outputPreviewTitle');
const layoutToggle = document.querySelector('#layout-toggle');
const layoutLabel = document.querySelector('#layout-label');
const copyOutput = document.querySelector('#copy-output');
const themeToggle = document.querySelector('#theme-toggle');

const samples = {
  'markdown-to-html': '# Release Notes\n\nConvert **Markdown** to HTML, including [links](https://example.com), lists, quotes, and code.\n\n- Shared converter core\n- Local web app\n- CLI tool\n\n> Source and preview stay visible together.\n\n```js\nconst message = "hello";\nconsole.log(message);\n```',
  'html-to-markdown': '<h1>Release Notes</h1>\n<p>Convert <strong>HTML</strong> to Markdown, including <a href="https://example.com">links</a>, lists, quotes, and code.</p>\n<ul><li>Shared converter core</li><li>Local web app</li><li>CLI tool</li></ul>\n<blockquote><p>Source and preview stay visible together.</p></blockquote>\n<pre><code>const message = "hello";\nconsole.log(message);</code></pre>'
};

let debounce;
let requestId = 0;

// Event Listeners
document.querySelector('#swap').addEventListener('click', () => {
  direction.value = direction.value === 'markdown-to-html' ? 'html-to-markdown' : 'markdown-to-html';
  input.value = output.value;
  updateLabels();
  runConvert();
});

document.querySelector('#sample').addEventListener('click', () => loadSample());
document.querySelector('#clear').addEventListener('click', () => { input.value = ''; runConvert(); });
direction.addEventListener('change', () => { updateLabels(); loadSample(); });

input.addEventListener('input', () => {
  clearTimeout(debounce);
  debounce = setTimeout(runConvert, 120);
});

layoutToggle.addEventListener('click', () => {
  const isSplit = document.body.classList.contains('layout-split');
  if (isSplit) {
    document.body.classList.remove('layout-split');
    document.body.classList.add('layout-focus');
    layoutLabel.textContent = 'Focused View';
    layoutToggle.querySelector('i').setAttribute('data-lucide', 'maximize-2');
  } else {
    document.body.classList.remove('layout-focus');
    document.body.classList.add('layout-split');
    layoutLabel.textContent = 'Split View';
    layoutToggle.querySelector('i').setAttribute('data-lucide', 'columns');
  }
  lucide.createIcons();
});

copyOutput.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(output.value);
    const originalIcon = copyOutput.innerHTML;
    copyOutput.innerHTML = '<i data-lucide="check"></i>';
    lucide.createIcons();
    setTimeout(() => {
      copyOutput.innerHTML = originalIcon;
      lucide.createIcons();
    }, 2000);
  } catch (err) {
    console.error('Failed to copy: ', err);
  }
});

themeToggle.addEventListener('click', () => {
  const currentTheme = document.documentElement.getAttribute('data-theme') || 
    (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  
  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('theme', newTheme);
  updateThemeIcon(newTheme);
});

function updateThemeIcon(theme) {
  const icon = themeToggle.querySelector('i');
  icon.setAttribute('data-lucide', theme === 'dark' ? 'sun' : 'moon');
  lucide.createIcons();
}

// Initialize Theme
const savedTheme = localStorage.getItem('theme');
if (savedTheme) {
  document.documentElement.setAttribute('data-theme', savedTheme);
  updateThemeIcon(savedTheme);
} else {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  updateThemeIcon(systemDark ? 'dark' : 'light');
}

// Initialization
loadSample();

function loadSample() {
  input.value = samples[direction.value];
  updateLabels();
  runConvert();
}

async function runConvert() {
  const currentRequest = ++requestId;
  try {
    const response = await fetch('/api/convert', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ direction: direction.value, input: input.value })
    });
    const data = await response.json();
    if (currentRequest !== requestId) return;
    output.value = data.output;
    await renderPreviews(currentRequest);
  } catch (err) {
    console.error('Conversion failed:', err);
  }
}

async function renderPreviews(currentRequest) {
  if (direction.value === 'markdown-to-html') {
    inputPreview.innerHTML = input.value ? '<p><i>Rendered Markdown below:</i></p>' + output.value : '';
    outputPreview.innerHTML = output.value;
  } else {
    const response = await fetch('/api/convert', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ direction: 'markdown-to-html', input: output.value })
    });
    const data = await response.json();
    if (currentRequest !== requestId) return;
    inputPreview.innerHTML = input.value;
    outputPreview.innerHTML = data.output;
  }
}

function updateLabels() {
  const mdToHtml = direction.value === 'markdown-to-html';
  inputTitle.textContent = mdToHtml ? 'Raw Markdown' : 'Raw HTML';
  outputTitle.textContent = mdToHtml ? 'Raw HTML' : 'Raw Markdown';
  inputPreviewTitle.textContent = mdToHtml ? 'Markdown Preview' : 'HTML Preview';
  outputPreviewTitle.textContent = mdToHtml ? 'HTML Preview' : 'Markdown Preview';
}
