# JJWXC Filter Tool

[中文](./README.md)

A local web tool designed to work alongside JJWXC's advanced search pages. You filter on the original site first, then paste the result-page URL into this app for local second-pass filtering and personal library management for `Interested`, `Not Interested`, and impression labels.

## Feature Overview

- Load JJWXC result pages and display a filtered reading list
- Persist `Interested` and `Not Interested` novels locally and hide them by default in future searches
- Add impression labels to novels and automatically show them again when the same title appears later
- Edit existing labels inline, or delete them by clearing the text and pressing Enter
- Support previous/next page navigation
- Toggle long blurbs on or off
- Manage default search URLs: save, reorder, remove, and auto-load on first open
- Apply local second-pass filters:
  - word-count presets
  - custom word-count range
  - custom favorite-count range
- Use a two-tab interface:
  - `过滤检索` (`Search & Filter`)
  - `标签管理` (`Label Management`)

## Main Areas

### Search & Filter

- Paste a JJWXC result-page URL
- Load and filter the current result set
- Navigate between result pages while keeping local state
- Choose whether to include `Interested` or `Not Interested` entries
- Apply local word-count and favorite-count filters

### Label Management

- View and search `Interested` novels
- View and search `Not Interested` novels
- Review novels grouped by your own custom labels

## Novel Card Display

Each novel card tries to show:

- title and ID
- author, category/type, and status
- total comments, current favorites, nutrient count, and article points
- full word count
- content tags
- blurb
- your personal impression labels

## Tech Stack

- Native Node.js HTTP server
- Plain HTML / CSS / JavaScript
- Local JSON file persistence

## Quick Start

### 1. Requirements

- Node.js 18 or later

### 2. Start the app

```powershell
node server.js
```

Then open:

```text
http://localhost:3000
```

## How to Use

1. Use JJWXC's advanced search and sorting on the original site.
2. Copy the result-page URL.
3. Paste it into the tool and click `加载并过滤` (`Load and Filter`).
4. Mark novels as `Interested`, `Not Interested`, or add custom labels.
5. Use local switches plus word/favorite filters when needed.
6. Open the `标签管理` tab to review your saved labels and marked items.

## Local Data

User data is stored under `data/`:

- `data/disliked-books.json`
  stores `Not Interested` novels
- `data/interested-books.json`
  stores `Interested` novels
- `data/book-labels.json`
  stores impression labels for each novel
- `data/default-search-urls.json`
  stores saved default search URLs

These files are ignored by Git by default.

## Project Structure

```text
.
├─ public/
│  ├─ index.html
│  ├─ styles.css
│  └─ app.js
├─ data/
├─ server.js
├─ package.json
├─ CHANGELOG.md
├─ README.md
└─ README.en.md
```

## Changelog

See [CHANGELOG.md](./CHANGELOG.md).

## Current Limitations

- This is a local helper tool, not a replacement for JJWXC's own search system.
- Parsing depends on JJWXC's current HTML structure, so future site changes may require parser updates.
- Local persistence currently uses JSON files and is best suited for individual use on one machine.
- Some detail fields still depend on the exact structure of each novel detail page.

## Good Fit If

This project is especially useful if:

- books you already know you do not want keep reappearing
- you want reusable personal labels such as "interesting", "maybe later", or "love the premise"
- you want your filtering workflow to gradually become a long-term local preference library

## Note

This project is intended for personal reading organization and local information management.
