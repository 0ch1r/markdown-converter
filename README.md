# Markdown Converter

A dependency-free local tool for converting Markdown to HTML and HTML to Markdown. The web UI and CLI both use `src/converter.js`, so conversion behavior stays consistent across entry points.

## Run the Web Tool

```sh
npm start
```

Open `http://127.0.0.1:3000`.

The web UI supports:

- Markdown to HTML conversion
- HTML to Markdown conversion
- Editable raw input source
- Read-only raw converted output
- Rendered preview panes for Markdown and HTML content

## Use the CLI

```sh
# Markdown file to HTML file
node bin/mdhtml.js --from markdown --input README.md --output README.html

# HTML from stdin to Markdown on stdout
cat page.html | node bin/mdhtml.js --from html > page.md

# Explicit output format is also supported
node bin/mdhtml.js --from markdown --to html --input notes.md
```

If installed as a package, the binary name is `mdhtml`.

## Test

```sh
npm test
```

## Supported Syntax

This is intentionally simple and dependency-free. It supports common Markdown and HTML structures:

- Headings
- Paragraphs
- Bold and italic text
- Inline code and fenced code blocks
- Links and images
- Ordered and unordered lists (including **nested lists** via indentation)
- Blockquotes
- Horizontal rules

### Nested Lists

Indent a list item with 2 or more spaces to nest it under the previous item. You can nest unordered lists inside ordered lists and vice versa.

```markdown
1. First item
   - Nested bullet
     - Deeper bullet
2. Second item
```

Renders as:

```html
<ol>
<li>First item
<ul>
<li>Nested bullet
<ul>
<li>Deeper bullet</li>
</ul>
</li>
</ul>
</li>
<li>Second item</li>
</ol>
```
