# All-In-One IIUC

An independent English-language React web app for Computer Science and Engineering students at International Islamic University Chittagong. Search a course code, open a study sheet or campus service, or play a game with a friend on one device. No backend, account, sign-in screen or cloud profile is required.

![App screens](docs/screens.png)

## Getting started

Requires Node.js 22 and npm.

```sh
npm install
npm run dev
```

The development server runs at `http://0.0.0.0:3000`.

To run type checks and create a production build:

```sh
npm run lint
npm test
npm run build
```

## Architecture

| Directory | Responsibility |
| --- | --- |
| `src/models` | Course and link parsing, catalog validation, and shared line-game rules |
| `src/data` | Bundled catalog loader and optional HTTPS catalog update |
| `src/services` | React context store persisting dark mode, Arena ID, bookmarks, syllabus progress, and recent study link in `localStorage` |
| `src/components` | Shared cards, favicon fallback, modal, bottom sheet, headers, and toast feedback |
| `src/screens` | Home, Lessons, Term, Course, Search, Apps & portals, Bookmarks, Settings, and Games Arena |
| `public/assets` | Static crest, bundled favicons, Inter, Plus Jakarta Sans, DejaVu Sans chess glyphs, font licenses, and `data/iiuc_data.json` |

Course metadata, saved links, theme, Arena display ID, and games work offline once loaded. External documents, portals, and uncached favicons require connectivity. Chess uses `chess.js` with full legal moves, check, checkmate, draws, and pawn promotion. Connect 4 and Tic-Tac-Toe share a directional win checker for same-device pass-and-play.

## Updating academic content

All study resources are mapped from the single shared Drive folder (`https://drive.google.com/drive/folders/1Jiq5WCzPk-1Aewpzu14YynEXhhhAHFTW`) and indexed locally in `public/assets/data/drive_index.json` (116 folders, 493 files) alongside `public/assets/data/iiuc_data.json`.

- Edit `public/assets/data/iiuc_data.json` to change course metadata, links, or campus apps. Keep `version: 1`, eight ordered semesters, and nonempty titles with HTTPS destinations.
- Images open via direct Drive thumbnails; PDFs and documents open inside a cached in-app preview viewer (keeping the last 3 opened files warm for instant switching).
- To enable manual remote catalog refreshes in **Settings**, build with `VITE_CATALOG_URL=https://YOUR_DIRECT_JSON_URL`. Responses must be raw JSON without redirects and under 2 MB.


## Syllabus study tracker

Open **Study tracker** from Home, Lessons, or a course's Syllabus tab. Select your semester, check studied topics, filter to remaining topics, and add your lecturer's topics. Progress is saved in the browser using versioned, per-course `localStorage` records without an account or backend. Reset clears checkmarks but keeps custom topics. It is available offline while the app is loaded; clearing site data removes progress.

The catalog includes 617 concise topics across 71 of 81 course entries, adapted from the [CSE four-year syllabus](https://drive.google.com/file/d/1TBFg65Xs-_CW2-61ymDmCDeTUOueCgUw/view) (updated 9 March 2025). Midterm and Final sections follow the source where available. Some related topics are grouped into one item. Ten entries have no verified topic table or confirmed elective selection. They intentionally start empty. GEED-3508 uses learning outcomes instead of a detailed table, and project entries use milestones. Confirm each checklist with the applicable batch and lecturer.

Progress is the number of checked topics divided by the number of listed topics (including custom entries). Semester coverage aggregates all listed topics. Courses without topics never count as complete. A full checklist is a self-assessment of coverage, not a prediction of exam scores.

To update course content, add `topics` entries with stable, unique IDs within a course:
```json
{"id":"stable-topic-id","title":"Actual topic","section":"Midterm"}
```
Use `Course topics` when no exam split is available. Optional `topic_source_page` and `topic_source_note` identify the syllabus synopsis and limitations. Retain IDs when editing titles; course ID combines term and code (plus title for elective slots). The repository's root and public catalog copies must remain identical. Include topics when publishing a remote catalog replacement.
