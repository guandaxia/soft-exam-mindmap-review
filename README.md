# Soft Exam Mindmap Review

[中文文档](README.zh-CN.md)

An interactive review web app generated from a Soft Exam mind map JSON file.

The app turns `data/mind.json` into a searchable, collapsible study outline with review cards, bookmarks, mastery tracking, and inline image previews. It is designed for fast revision rather than static mind map viewing.

## Features

- Collapsible outline view for all knowledge points
- Topic navigation for major Soft Exam sections
- Keyword search with automatic path expansion
- Click any node to inspect its details and child knowledge points
- Optional textbook search and automatic textbook page matching
- Filters for all, important, bookmarked, and unmastered items
- Bookmark and mastery status saved in the browser
- Random review card for quick self-testing
- Inline image previews with original image links
- Responsive layout for desktop and mobile

## Getting Started

Run a local static server from the project directory:

```bash
python3 -m http.server 5173
```

Then open:

```text
http://127.0.0.1:5173/index.html
```

Opening `index.html` directly from the filesystem may not load `data/mind.json` because browsers often block local `fetch` requests.

## Project Structure

```text
.
├── index.html                 # Web app shell
├── src/
│   ├── app.js                 # Mind map parser and app interactions
│   └── styles.css             # Layout and visual styles
├── data/
│   └── mind.json              # Source mind map data
├── scripts/
│   └── generate_mind_outputs.js
└── docs/
    ├── soft-exam-mindmap.md   # Mermaid mind map export
    └── soft-exam-notes.md     # Markdown notes export
```

## Regenerate Markdown Exports

If `data/mind.json` changes, regenerate the Markdown outputs with:

```bash
node scripts/generate_mind_outputs.js
```

This updates:

- `docs/soft-exam-mindmap.md`
- `docs/soft-exam-notes.md`

## Optional Textbook Index

If you have the local textbook PDF, generate a local search index with:

```bash
python3 scripts/extract_book_index.py
```

By default, the script expects:

```text
02、软件设计师官方教程（第5版）.pdf
```

It writes:

```text
data/book-index.json
```

The generated index enables textbook search and automatic chapter/page matching in the detail panel. The app first tries to match a knowledge point to a textbook section such as `4.5 文件管理`; if no section is found, it falls back to keyword search.

The PDF and `data/book-index.json` are ignored by Git because the textbook is likely copyrighted. Keep them local unless you have permission to publish the content.

## Data Notes

The source data appears to come from a ProcessOn-style mind map export. The app handles:

- `leftChildren`, `children`, and `rightChildren`
- HTML fragments in node titles
- Embedded formula spans
- Code blocks
- Image nodes
- Flag icons used as important markers

Bookmark and mastery data is stored locally in the browser using `localStorage`.
