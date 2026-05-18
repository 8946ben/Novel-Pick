# JJWXC Filter Tool

[中文](./README.md)

A local web tool designed to work alongside the advanced search page on JJWXC. You can first filter novels on the original JJWXC site, then paste the result-page URL into this tool and manage your own local “Not Interested” list and impression labels.

## Features

- Load JJWXC result pages and show a filtered novel list
- Persist “Not Interested” novels locally and hide them in future searches
- Add personal impression labels to each novel and show them automatically next time
- Toggle long blurbs on or off
- Support previous/next page navigation
- Store user data locally without an external database

## Display Goals

Each novel card tries to show:

- Author, title, genre/type, and status
- Total comments, favorites, nutrient count, and article points
- Word count
- Content tags
- Blurb (toggleable)
- Your own impression labels

## Tech Stack

- Native Node.js HTTP server
- Plain HTML / CSS / JavaScript
- Local JSON file persistence

## Quick Start

### 1. Requirements

- Node.js 18 or later

### 2. Run the app

```powershell
node server.js
```

Then open:

```text
http://localhost:3000
```

## How to Use

1. Use JJWXC’s original advanced search to set filters and sorting.
2. Copy the result-page URL.
3. Paste it into this tool and click `加载并过滤`.
4. Mark novels you do not want to see again as `Not Interested`.
5. Add impression labels such as “Interesting”, “Maybe later”, or “Love the premise”.
6. The tool will reuse those local records on later pages and future searches.

## Local Data

User data is stored under the `data/` directory:

- `data/disliked-books.json`
  Stores novels marked as “Not Interested”
- `data/book-labels.json`
  Stores impression labels for each novel

These files are ignored by Git.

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
└─ README.md
```

## Current Limitations

- This is a local helper tool, not a replacement for JJWXC’s own search system.
- Parsing depends on JJWXC’s current page structure, so future site changes may require updates.
- Local persistence currently uses JSON files, which is great for individual use but not yet ideal for syncing across devices.
- Some detail fields depend on the exact HTML structure of each novel page.

## Possible Future Improvements

- Remove or edit a single impression label
- Filter by impression labels
- Search history
- Export / import local label data
- More robust pagination and field extraction

## Use Case

This project is useful if you already rely on JJWXC’s advanced search but run into these recurring problems:

- Books you already know you do not want keep showing up again
- You want personal, reusable impression labels for novels
- You want your filtering process to evolve into a long-term personal preference library

## Note

This project is intended for personal reading organization and local information management.
