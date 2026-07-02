# 🟨 Study Arcade

Turn study guides and textbooks into **games**: flashcards, match-up, quizzes, word searches, crosswords, and an exportable question bank — all to help you prep for a certification or exam.

**100% free and open. No server, no accounts, no keys.** Everything runs in your browser; your documents never leave your device.

## Features

- **Upload PDF, DOCX, TXT, or Markdown** (multiple files at once), or paste text/glossaries directly
- **Automatic term mining** — finds `Term: definition` glossary lines, definitional sentences ("X is a…", "X refers to…"), heading+description patterns, and `Q:/A:` pairs
- **Web augmentation** — searches the free Wikipedia API for a topic (e.g. *CompTIA Security+*) and/or looks up your extracted terms, mixing short summaries into your games
- **Eight games**: Flashcards · Match up · Multiple-choice quiz · Type it (typed recall with typo-tolerant checking) · Word search · Auto-generated crossword · Hangman · Question bank (export CSV/JSON, print to PDF)
- **Spaced repetition** — every graded answer (flashcards, quiz, type-it, hangman) feeds a Leitner-box tracker in IndexedDB; "Smart review" surfaces your weakest cards first, and the **📈 Progress** tab shows per-term mastery with a reset option
- **AI question boost (optional)** — generate fresh exam-style questions from your terms using a **free local model via [Ollama](https://ollama.com)** (open source, fully offline) or your own Anthropic API key (stored only in your browser, sent only to api.anthropic.com)
- **Review step** — edit definitions inline, uncheck bad extractions, add terms manually
- **Library** — save/load study sets in your browser via IndexedDB (Dexie), plus **import** previously exported JSON/CSV banks
- **Works offline** — a service worker caches the app (PWA installable); only web augmentation needs a connection

## Open-source stack

| Piece | Library | License |
|---|---|---|
| PDF text extraction | [PDF.js](https://mozilla.github.io/pdf.js/) (Mozilla) | Apache-2.0 |
| DOCX extraction | [Mammoth.js](https://github.com/mwilliamson/mammoth.js) | BSD-2 |
| Database (browser) | [Dexie.js](https://dexie.org) over IndexedDB | Apache-2.0 |
| Web augmentation | [Wikipedia REST API](https://www.mediawiki.org/wiki/API:REST_API) | free, no key |
| AI boost (optional) | [Ollama](https://ollama.com) local models | MIT, free |
| Everything else | Vanilla HTML/CSS/JS | MIT (this repo) |

No build step, no npm install — it's a static site.

## Run it locally

Option A — just open `index.html` in a browser.

Option B — serve it (recommended, avoids any file:// quirks):

```bash
# from the project folder
python3 -m http.server 8000
# then open http://localhost:8000
```

Or in VS Code: install the **Live Server** extension → right-click `index.html` → *Open with Live Server*.

## Push to GitHub & host free on GitHub Pages

The repo is already `git init`-ed with an initial commit. From the project folder:

```bash
# 1. Create an empty repo on github.com (e.g. "study-arcade"), then:
git remote add origin https://github.com/<your-username>/study-arcade.git
git branch -M main
git push -u origin main
```

Then enable free hosting (pick either):

**A. GitHub Actions (recommended — auto-deploys on every push):**
1. On GitHub: **Settings → Pages** → Source: **GitHub Actions**
2. The included workflow (`.github/workflows/deploy-pages.yml`) does the rest on each push to `main`.

**B. Classic branch deploy:**
1. **Settings → Pages** → Source: **Deploy from a branch** → **main** / **/ (root)** → Save

Either way, the site goes live at `https://<your-username>.github.io/study-arcade/` within a minute or two.

## Using it

1. **Source material** — drop in your study guide(s). Glossary-style content works best; plain chapters work too.
2. **Extract terms & build games** — review the mined terms, fix or uncheck any bad ones.
3. **Augment from the web** (optional) — type your exam/topic to pull in Wikipedia one-liners.
4. **Play** — you need at least 4 terms; 15–40 gives the richest crosswords and quizzes.
5. **Save set** — keep it in your browser library for next session, or export the question bank as CSV/JSON.

> Tip: if extraction misses things, paste a quick glossary — one `Term: definition` per line — and rebuild.

## Sample data

`sample-study-guide.txt` is included so you can try the whole flow immediately.

## License

MIT — see `LICENSE`.
