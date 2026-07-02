/* =====================================================================
   games.js — build & render all six games from a term list.
   Terms: [{term, def, source}]
   ===================================================================== */
"use strict";

const Games = (() => {

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* =================== FLASHCARDS (with smart review) =================== */
  function flashcards(stage, terms) {
    let smart = !!window.Progress;
    let deck, i = 0;

    async function buildDeck() {
      if (smart && window.Progress) {
        const prog = await window.Progress.getAll();
        const box = t => prog[t.term.toLowerCase()]?.box ?? 0; // unseen = 0 → first
        deck = terms.slice().sort((a, b) => box(a) - box(b) || Math.random() - 0.5);
      } else {
        deck = shuffle(terms);
      }
    }

    stage.innerHTML = "";
    const head = el("div", "game-head",
      `<h3>Flashcards</h3><div class="controls">
        <label class="check" style="margin:0"><input type="checkbox" id="flash-smart" ${smart ? "checked" : ""}> Smart review <span class="opt">(missed cards come back first)</span></label>
        <button class="btn btn-quiet" id="flash-shuffle">Reshuffle</button>
      </div>`);
    const wrap = el("div", "flash-wrap");
    const card = el("button", "flashcard");
    card.setAttribute("aria-label", "Flashcard — press to flip");
    const inner = el("div", "flash-inner");
    card.appendChild(inner);
    const grade = el("div", "flash-nav",
      `<button class="btn btn-quiet" id="flash-miss" style="border-color:var(--coral);color:var(--coral)">✗ Missed it</button>
       <span class="flash-count" id="flash-count"></span>
       <button class="btn btn-quiet" id="flash-got" style="border-color:var(--green);color:var(--green)">✓ Got it</button>`);
    const nav = el("div", "flash-nav",
      `<button class="btn btn-quiet" id="flash-prev">← Prev</button>
       <button class="btn btn-hi" id="flash-next">Skip →</button>`);
    wrap.append(card, grade, nav);
    stage.append(head, wrap);

    function render() {
      const t = deck[i];
      card.classList.remove("flipped");
      inner.innerHTML =
        `<div class="flash-face front"><span class="label">Term</span><strong>${esc(t.term)}</strong></div>
         <div class="flash-face back"><span class="label">Definition</span><span>${esc(t.def)}</span></div>`;
      stage.querySelector("#flash-count").textContent = `${i + 1} / ${deck.length}`;
    }
    const advance = () => { i = (i + 1) % deck.length; render(); };
    card.onclick = () => card.classList.toggle("flipped");
    stage.querySelector("#flash-prev").onclick = () => { i = (i - 1 + deck.length) % deck.length; render(); };
    stage.querySelector("#flash-next").onclick = advance;
    stage.querySelector("#flash-got").onclick = () => { window.Progress?.record(deck[i].term, true); advance(); };
    stage.querySelector("#flash-miss").onclick = () => { window.Progress?.record(deck[i].term, false); advance(); };
    stage.querySelector("#flash-shuffle").onclick = async () => { await buildDeck(); i = 0; render(); };
    stage.querySelector("#flash-smart").onchange = async e => { smart = e.target.checked; await buildDeck(); i = 0; render(); };

    buildDeck().then(render);
  }

  /* =================== MATCH UP =================== */
  function match(stage, terms) {
    const pick = shuffle(terms).slice(0, 8);
    stage.innerHTML = "";
    let found = 0, tries = 0, sel = null;
    const head = el("div", "game-head",
      `<h3>Match up</h3><span class="scoreline" id="match-score">0 / ${pick.length} pairs · 0 tries</span>`);
    const grid = el("div", "match-grid");
    const tiles = shuffle([
      ...pick.map((p, idx) => ({ idx, kind: "term", text: p.term })),
      ...pick.map((p, idx) => ({ idx, kind: "def", text: p.def.length > 110 ? p.def.slice(0, 107) + "…" : p.def })),
    ]);
    for (const t of tiles) {
      const b = el("button", `match-tile ${t.kind}`, esc(t.text));
      b.dataset.idx = t.idx; b.dataset.kind = t.kind;
      b.onclick = () => {
        if (b.classList.contains("matched")) return;
        if (!sel) { sel = b; b.classList.add("selected"); return; }
        if (sel === b) { sel.classList.remove("selected"); sel = null; return; }
        tries++;
        if (sel.dataset.idx === b.dataset.idx && sel.dataset.kind !== b.dataset.kind) {
          sel.classList.add("matched"); b.classList.add("matched"); found++;
          if (found === pick.length) setTimeout(() => alert(`Matched all ${pick.length} pairs in ${tries} tries! 🎉`), 250);
        } else {
          b.classList.add("wrong"); sel.classList.add("wrong");
          const a = sel;
          setTimeout(() => { a.classList.remove("wrong", "selected"); b.classList.remove("wrong"); }, 550);
        }
        sel.classList.remove("selected"); sel = null;
        stage.querySelector("#match-score").textContent = `${found} / ${pick.length} pairs · ${tries} tries`;
      };
      grid.appendChild(b);
    }
    stage.append(head, grid);
  }

  /* =================== QUIZ =================== */
  function quiz(stage, terms) {
    const qs = shuffle(terms).slice(0, Math.min(12, terms.length));
    let i = 0, score = 0;
    stage.innerHTML = "";
    const head = el("div", "game-head",
      `<h3>Quiz</h3><span class="scoreline" id="quiz-score">Question 1 of ${qs.length}</span>`);
    const box = el("div");
    stage.append(head, box);

    function ask() {
      if (i >= qs.length) {
        const pct = Math.round((score / qs.length) * 100);
        box.innerHTML = `<div class="quiz-done">
            <div class="big">${score} / ${qs.length}</div>
            <p>${pct >= 80 ? "Exam-ready territory. 🏅" : pct >= 50 ? "Solid — a couple more rounds and you've got it." : "Rough round — hit the flashcards and come back."}</p>
            <button class="btn btn-hi" id="quiz-again">Play again</button></div>`;
        box.querySelector("#quiz-again").onclick = () => quiz(stage, terms);
        return;
      }
      const q = qs[i];
      const distract = shuffle(terms.filter(t => t.term !== q.term)).slice(0, 3).map(t => t.term);
      const opts = shuffle([q.term, ...distract]);
      box.innerHTML = `<div class="quiz-q"><span class="qlabel">WHICH TERM MATCHES THIS DEFINITION?</span>${esc(q.def)}</div>
        <div class="quiz-opts"></div><div id="quiz-after"></div>`;
      const optWrap = box.querySelector(".quiz-opts");
      opts.forEach(o => {
        const b = el("button", "quiz-opt", esc(o));
        b.onclick = () => {
          optWrap.querySelectorAll("button").forEach(x => x.disabled = true);
          const right = o === q.term;
          window.Progress?.record(q.term, right);
          if (right) { b.classList.add("correct"); score++; }
          else {
            b.classList.add("incorrect");
            [...optWrap.children].find(x => x.textContent === q.term)?.classList.add("correct");
          }
          const next = el("button", "btn btn-hi quiz-next", i === qs.length - 1 ? "See results →" : "Next question →");
          next.onclick = () => { i++; stage.querySelector("#quiz-score").textContent = `Question ${Math.min(i + 1, qs.length)} of ${qs.length} · Score ${score}`; ask(); };
          box.querySelector("#quiz-after").appendChild(next);
          next.focus();
        };
        optWrap.appendChild(b);
      });
    }
    ask();
  }

  /* =================== TYPE IT (typed recall) =================== */
  function typeit(stage, terms) {
    const qs = shuffle(terms).slice(0, Math.min(12, terms.length));
    let i = 0, score = 0;
    stage.innerHTML = "";
    const head = el("div", "game-head",
      `<h3>Type it</h3><span class="scoreline" id="ti-score">Card 1 of ${qs.length}</span>`);
    const box = el("div");
    stage.append(head, box);

    // Forgiving comparison: case/punctuation-insensitive, small typo tolerance.
    const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    function editDistance(a, b) {
      const m = a.length, n = b.length;
      if (Math.abs(m - n) > 2) return 99;
      const dp = Array.from({ length: m + 1 }, (_, r) => [r, ...Array(n).fill(0)]);
      for (let c = 1; c <= n; c++) dp[0][c] = c;
      for (let r = 1; r <= m; r++) for (let c = 1; c <= n; c++)
        dp[r][c] = Math.min(dp[r - 1][c] + 1, dp[r][c - 1] + 1, dp[r - 1][c - 1] + (a[r - 1] === b[c - 1] ? 0 : 1));
      return dp[m][n];
    }
    const isRight = (guess, answer) => {
      const g = norm(guess), a = norm(answer);
      if (!g) return false;
      const tol = a.length >= 8 ? 2 : a.length >= 5 ? 1 : 0;
      return editDistance(g, a) <= tol;
    };

    function ask() {
      if (i >= qs.length) {
        const pct = Math.round((score / qs.length) * 100);
        box.innerHTML = `<div class="quiz-done">
            <div class="big">${score} / ${qs.length}</div>
            <p>${pct >= 80 ? "Recall like this passes exams. 🧠" : "Typed recall is the hardest drill — every rep counts."}</p>
            <button class="btn btn-hi" id="ti-again">Play again</button></div>`;
        box.querySelector("#ti-again").onclick = () => typeit(stage, terms);
        return;
      }
      const q = qs[i];
      box.innerHTML = `<div class="quiz-q"><span class="qlabel">TYPE THE TERM FOR THIS DEFINITION</span>${esc(q.def)}</div>
        <div class="augment-row">
          <input type="text" id="ti-input" autocomplete="off" spellcheck="false"
                 placeholder="Your answer (${q.term.length} letters)…" aria-label="Your answer">
          <button class="btn btn-hi" id="ti-submit">Check</button>
        </div>
        <p class="status" id="ti-feedback"></p><div id="ti-after"></div>`;
      const input = box.querySelector("#ti-input"), fb = box.querySelector("#ti-feedback");
      input.focus();
      const submit = () => {
        if (box.querySelector("#ti-next")) return;
        const right = isRight(input.value, q.term);
        window.Progress?.record(q.term, right);
        if (right) score++;
        fb.textContent = right ? "Correct! ✔" : `Not quite — the answer is “${q.term}”.`;
        fb.className = "status " + (right ? "ok" : "err");
        input.disabled = true; box.querySelector("#ti-submit").disabled = true;
        const next = el("button", "btn btn-quiet quiz-next", i === qs.length - 1 ? "See results →" : "Next →");
        next.id = "ti-next";
        next.onclick = () => { i++; stage.querySelector("#ti-score").textContent = `Card ${Math.min(i + 1, qs.length)} of ${qs.length} · Score ${score}`; ask(); };
        box.querySelector("#ti-after").appendChild(next); next.focus();
      };
      box.querySelector("#ti-submit").onclick = submit;
      input.addEventListener("keydown", e => { if (e.key === "Enter") submit(); });
    }
    ask();
  }

  /* =================== WORD SEARCH =================== */
  function wordsearch(stage, terms) {
    const words = shuffle(terms.map(t => t.term.toUpperCase().replace(/[^A-Z]/g, "")))
      .filter(w => w.length >= 3 && w.length <= 12)
      .filter((w, i, a) => a.indexOf(w) === i)
      .slice(0, 10);
    if (words.length < 3) { stage.innerHTML = "<p class='hint'>Not enough short terms for a word search — add a few more terms.</p>"; return; }

    const size = Math.max(10, Math.min(14, Math.max(...words.map(w => w.length)) + 2));
    const grid = Array.from({ length: size }, () => Array(size).fill(""));
    const dirs = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0]];
    const placed = [];

    for (const w of words) {
      let ok = false;
      for (let attempt = 0; attempt < 220 && !ok; attempt++) {
        const [dr, dc] = dirs[Math.floor(Math.random() * dirs.length)];
        const r0 = Math.floor(Math.random() * size), c0 = Math.floor(Math.random() * size);
        const rEnd = r0 + dr * (w.length - 1), cEnd = c0 + dc * (w.length - 1);
        if (rEnd < 0 || rEnd >= size || cEnd < 0 || cEnd >= size) continue;
        let fits = true;
        for (let k = 0; k < w.length; k++) {
          const ch = grid[r0 + dr * k][c0 + dc * k];
          if (ch && ch !== w[k]) { fits = false; break; }
        }
        if (!fits) continue;
        for (let k = 0; k < w.length; k++) grid[r0 + dr * k][c0 + dc * k] = w[k];
        placed.push({ word: w, cells: Array.from({ length: w.length }, (_, k) => `${r0 + dr * k},${c0 + dc * k}`) });
        ok = true;
      }
    }
    const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++)
      if (!grid[r][c]) grid[r][c] = AZ[Math.floor(Math.random() * 26)];

    stage.innerHTML = "";
    const head = el("div", "game-head",
      `<h3>Word search</h3><span class="scoreline" id="ws-score">0 / ${placed.length} found</span>`);
    const wrap = el("div", "ws-wrap");
    const g = el("div", "ws-grid");
    g.style.gridTemplateColumns = `repeat(${size}, auto)`;
    const cellEls = {};
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      const cell = el("button", "ws-cell", grid[r][c]);
      cell.dataset.pos = `${r},${c}`;
      g.appendChild(cell); cellEls[`${r},${c}`] = cell;
    }
    const list = el("ul", "ws-words");
    placed.forEach(p => list.appendChild(el("li", "", esc(p.word))));
    wrap.append(g, list);
    stage.append(head, wrap, el("p", "hint", "Click the first letter of a word, then its last letter."));

    let start = null, foundCount = 0;
    const lineCells = (a, b) => {
      const [r1, c1] = a.split(",").map(Number), [r2, c2] = b.split(",").map(Number);
      const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
      const len = Math.max(Math.abs(r2 - r1), Math.abs(c2 - c1)) + 1;
      if (!((dr === 0 || dc === 0) || Math.abs(r2 - r1) === Math.abs(c2 - c1))) return null;
      return Array.from({ length: len }, (_, k) => `${r1 + dr * k},${c1 + dc * k}`);
    };
    g.addEventListener("click", e => {
      const cell = e.target.closest(".ws-cell"); if (!cell) return;
      if (!start) { start = cell.dataset.pos; cell.classList.add("sel"); return; }
      const path = lineCells(start, cell.dataset.pos);
      g.querySelectorAll(".sel").forEach(x => x.classList.remove("sel"));
      const startPos = start; start = null;
      if (!path) return;
      const hit = placed.find(p => !p.found &&
        (p.cells.join("|") === path.join("|") || p.cells.slice().reverse().join("|") === path.join("|")));
      if (hit) {
        hit.found = true; foundCount++;
        path.forEach(pos => cellEls[pos].classList.add("found"));
        [...list.children].find(li => li.textContent === hit.word)?.classList.add("done");
        stage.querySelector("#ws-score").textContent = `${foundCount} / ${placed.length} found`;
        if (foundCount === placed.length) setTimeout(() => alert("Word search complete! 🔍"), 200);
      } else if (startPos === cell.dataset.pos) {
        cell.classList.add("sel"); start = cell.dataset.pos; // treat as new start
      }
    });
  }

  /* =================== CROSSWORD =================== */
  function buildCrossword(terms) {
    const entries = terms
      .map(t => ({ word: t.term.toUpperCase().replace(/[^A-Z]/g, ""), clue: t.def, raw: t.term }))
      .filter(e => e.word.length >= 3 && e.word.length <= 14)
      .filter((e, i, a) => a.findIndex(x => x.word === e.word) === i)
      .sort((a, b) => b.word.length - a.word.length)
      .slice(0, 14);
    if (entries.length < 3) return null;

    const N = 25, mid = Math.floor(N / 2);
    const grid = Array.from({ length: N }, () => Array(N).fill(null));
    const placedWords = [];

    const canPlace = (word, r, c, dr, dc) => {
      const beforeR = r - dr, beforeC = c - dc;
      if (beforeR >= 0 && beforeR < N && beforeC >= 0 && beforeC < N && grid[beforeR][beforeC]) return false;
      const afterR = r + dr * word.length, afterC = c + dc * word.length;
      if (afterR >= 0 && afterR < N && afterC >= 0 && afterC < N && grid[afterR][afterC]) return false;
      let crosses = 0;
      for (let k = 0; k < word.length; k++) {
        const rr = r + dr * k, cc = c + dc * k;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) return false;
        const cur = grid[rr][cc];
        if (cur) {
          if (cur !== word[k]) return false;
          crosses++;
        } else {
          // neighbors perpendicular to direction must be empty
          const n1r = rr + dc, n1c = cc + dr, n2r = rr - dc, n2c = cc - dr;
          if ((n1r >= 0 && n1r < N && n1c >= 0 && n1c < N && grid[n1r][n1c]) ||
              (n2r >= 0 && n2r < N && n2c >= 0 && n2c < N && grid[n2r][n2c])) return false;
        }
      }
      return crosses;
    };
    const place = (e, r, c, dr, dc) => {
      for (let k = 0; k < e.word.length; k++) grid[r + dr * k][c + dc * k] = e.word[k];
      placedWords.push({ ...e, r, c, dr, dc });
    };

    // first word horizontal, centered
    const first = entries[0];
    place(first, mid, mid - Math.floor(first.word.length / 2), 0, 1);

    for (const e of entries.slice(1)) {
      let best = null;
      for (const pw of placedWords) {
        for (let i = 0; i < e.word.length; i++) {
          for (let j = 0; j < pw.word.length; j++) {
            if (e.word[i] !== pw.word[j]) continue;
            const dr = pw.dr === 0 ? 1 : 0, dc = pw.dc === 0 ? 1 : 0; // perpendicular
            const r = pw.r + pw.dr * j - dr * i, c = pw.c + pw.dc * j - dc * i;
            const crosses = canPlace(e.word, r, c, dr, dc);
            if (crosses !== false && crosses > 0 && (!best || crosses > best.crosses)) {
              best = { r, c, dr, dc, crosses };
            }
          }
        }
      }
      if (best) place(e, best.r, best.c, best.dr, best.dc);
    }
    if (placedWords.length < 3) return null;

    // crop
    let rMin = N, rMax = 0, cMin = N, cMax = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid[r][c]) {
      rMin = Math.min(rMin, r); rMax = Math.max(rMax, r);
      cMin = Math.min(cMin, c); cMax = Math.max(cMax, c);
    }
    placedWords.forEach(p => { p.r -= rMin; p.c -= cMin; });
    const rows = rMax - rMin + 1, cols = cMax - cMin + 1;
    const cropped = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => grid[r + rMin][c + cMin]));

    // numbering
    let num = 0; const numbers = {};
    for (const p of placedWords.sort((a, b) => (a.r - b.r) || (a.c - b.c))) {
      const key = `${p.r},${p.c}`;
      if (!numbers[key]) numbers[key] = ++num;
      p.num = numbers[key];
    }
    return { grid: cropped, rows, cols, words: placedWords, numbers };
  }

  function crossword(stage, terms) {
    const cw = buildCrossword(terms);
    stage.innerHTML = "";
    if (!cw) { stage.innerHTML = "<p class='hint'>Couldn't interlock enough words for a crossword — add more single-word terms and rebuild.</p>"; return; }

    const head = el("div", "game-head",
      `<h3>Crossword</h3><div class="controls">
        <button class="btn btn-quiet" id="cw-reveal">Reveal one letter</button>
        <button class="btn btn-hi" id="cw-check">Check answers</button>
      </div>`);
    const wrap = el("div", "cw-wrap");
    const g = el("div", "cw-grid");
    g.style.gridTemplateColumns = `repeat(${cw.cols}, auto)`;
    const inputs = {};
    for (let r = 0; r < cw.rows; r++) for (let c = 0; c < cw.cols; c++) {
      const cell = el("div", "cw-cell" + (cw.grid[r][c] ? "" : " block"));
      if (cw.grid[r][c]) {
        if (cw.numbers[`${r},${c}`]) cell.appendChild(el("span", "cw-num", cw.numbers[`${r},${c}`]));
        const inp = document.createElement("input");
        inp.maxLength = 1; inp.dataset.answer = cw.grid[r][c];
        inp.setAttribute("aria-label", `Row ${r + 1} column ${c + 1}`);
        inp.addEventListener("input", () => {
          inp.classList.remove("good", "bad");
          if (inp.value) { // auto-advance to next input in DOM order
            const all = [...g.querySelectorAll("input")];
            const nx = all[all.indexOf(inp) + 1]; nx?.focus();
          }
        });
        cell.appendChild(inp);
        inputs[`${r},${c}`] = inp;
      }
      g.appendChild(cell);
    }
    const clues = el("div", "cw-clues");
    const across = cw.words.filter(w => w.dc === 1).sort((a, b) => a.num - b.num);
    const down = cw.words.filter(w => w.dr === 1).sort((a, b) => a.num - b.num);
    clues.innerHTML =
      `<h4>Across</h4><ol>${across.map(w => `<li value="${w.num}">${esc(w.clue)} <em class="hint">(${w.word.length})</em></li>`).join("")}</ol>
       <h4>Down</h4><ol>${down.map(w => `<li value="${w.num}">${esc(w.clue)} <em class="hint">(${w.word.length})</em></li>`).join("")}</ol>`;
    wrap.append(g, clues);
    stage.append(head, wrap);

    stage.querySelector("#cw-check").onclick = () => {
      let allGood = true;
      Object.values(inputs).forEach(inp => {
        if (!inp.value) { allGood = false; return; }
        const good = inp.value.toUpperCase() === inp.dataset.answer;
        inp.classList.toggle("good", good);
        inp.classList.toggle("bad", !good);
        if (!good) allGood = false;
      });
      if (allGood) setTimeout(() => alert("Crossword solved! ✏️🏆"), 150);
    };
    stage.querySelector("#cw-reveal").onclick = () => {
      const empty = Object.values(inputs).filter(i => i.value.toUpperCase() !== i.dataset.answer);
      if (!empty.length) return;
      const pick = empty[Math.floor(Math.random() * empty.length)];
      pick.value = pick.dataset.answer; pick.classList.add("good");
    };
  }

  /* =================== QUESTION BANK =================== */
  function bank(stage, terms) {
    stage.innerHTML = "";
    const head = el("div", "game-head", `<h3>Question bank</h3><span class="scoreline">${terms.length} items</span>`);
    const actions = el("div", "bank-actions",
      `<button class="btn btn-quiet" id="bank-csv">Download CSV</button>
       <button class="btn btn-quiet" id="bank-json">Download JSON</button>
       <button class="btn btn-quiet" id="bank-print">Print / PDF</button>`);
    const table = el("table", "bank-table",
      `<thead><tr><th>Term / Answer</th><th>Definition / Question</th><th>Source</th></tr></thead>
       <tbody>${terms.map(t => `<tr><td>${esc(t.term)}</td><td>${esc(t.def)}</td><td>${esc(t.source || "")}</td></tr>`).join("")}</tbody>`);
    stage.append(head, actions, table);

    const download = (name, text, type) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type }));
      a.download = name; a.click(); URL.revokeObjectURL(a.href);
    };
    stage.querySelector("#bank-csv").onclick = () => {
      const q = s => `"${String(s).replace(/"/g, '""')}"`;
      download("question-bank.csv",
        "term,definition,source\n" + terms.map(t => [t.term, t.def, t.source || ""].map(q).join(",")).join("\n"),
        "text/csv");
    };
    stage.querySelector("#bank-json").onclick = () =>
      download("question-bank.json", JSON.stringify(terms, null, 2), "application/json");
    stage.querySelector("#bank-print").onclick = () => window.print();
  }

  /* =================== HANGMAN =================== */
  function hangman(stage, terms) {
    const pool = shuffle(terms.filter(t => {
      const w = t.term.toUpperCase().replace(/[^A-Z ]/g, "");
      return w.replace(/ /g, "").length >= 3 && w.length <= 18;
    }));
    if (!pool.length) { stage.innerHTML = "<p class='hint'>No suitable terms for hangman.</p>"; return; }
    let round = 0, streak = 0;

    function play() {
      const t = pool[round % pool.length];
      const word = t.term.toUpperCase().replace(/[^A-Z ]/g, "");
      const letters = new Set(word.replace(/ /g, ""));
      const guessed = new Set();
      let wrong = 0;
      const MAX = 6;

      stage.innerHTML = "";
      const head = el("div", "game-head",
        `<h3>Hangman</h3><span class="scoreline" id="hm-score">Streak: ${streak}</span>`);
      const fig = el("div", "hm-figure");
      fig.innerHTML = `<svg viewBox="0 0 120 140" width="120" height="140" aria-hidden="true">
        <line x1="10" y1="130" x2="90" y2="130" stroke="var(--ink)" stroke-width="3"/>
        <line x1="30" y1="130" x2="30" y2="15" stroke="var(--ink)" stroke-width="3"/>
        <line x1="30" y1="15" x2="80" y2="15" stroke="var(--ink)" stroke-width="3"/>
        <line x1="80" y1="15" x2="80" y2="30" stroke="var(--ink)" stroke-width="2"/>
        <circle id="hm-p1" cx="80" cy="42" r="12" stroke="var(--coral)" stroke-width="3" fill="none" opacity="0"/>
        <line id="hm-p2" x1="80" y1="54" x2="80" y2="92" stroke="var(--coral)" stroke-width="3" opacity="0"/>
        <line id="hm-p3" x1="80" y1="62" x2="62" y2="78" stroke="var(--coral)" stroke-width="3" opacity="0"/>
        <line id="hm-p4" x1="80" y1="62" x2="98" y2="78" stroke="var(--coral)" stroke-width="3" opacity="0"/>
        <line id="hm-p5" x1="80" y1="92" x2="64" y2="112" stroke="var(--coral)" stroke-width="3" opacity="0"/>
        <line id="hm-p6" x1="80" y1="92" x2="96" y2="112" stroke="var(--coral)" stroke-width="3" opacity="0"/>
      </svg>`;
      const clue = el("p", "quiz-q", `<span class="qlabel">CLUE</span>${esc(t.def)}`);
      const slots = el("div", "hm-word");
      const kb = el("div", "hm-kb");
      const status = el("p", "status");
      const row = el("div", "hm-row");
      row.append(fig, el("div", "hm-right"));
      row.lastChild.append(slots, status);
      stage.append(head, clue, row, kb);

      function renderWord() {
        slots.innerHTML = word.split("").map(ch =>
          ch === " " ? `<span class="hm-space"></span>` :
          `<span class="hm-slot">${guessed.has(ch) ? ch : ""}</span>`).join("");
      }
      function finish(won) {
        kb.querySelectorAll("button").forEach(b => b.disabled = true);
        window.Progress?.record(t.term, won);
        streak = won ? streak + 1 : 0;
        status.textContent = won ? "You got it! 🎉" : `Out of guesses — it was “${t.term}”.`;
        status.className = "status " + (won ? "ok" : "err");
        if (!won) letters.forEach(ch => guessed.add(ch)), renderWord();
        const next = el("button", "btn btn-hi quiz-next", "Next word →");
        next.onclick = () => { round++; play(); };
        status.after(next); next.focus();
      }
      function guess(ch, btn) {
        btn.disabled = true;
        guessed.add(ch);
        if (letters.has(ch)) {
          btn.classList.add("hm-hit");
          renderWord();
          if ([...letters].every(l => guessed.has(l))) finish(true);
        } else {
          btn.classList.add("hm-miss");
          wrong++;
          fig.querySelector(`#hm-p${wrong}`)?.setAttribute("opacity", "1");
          if (wrong >= MAX) finish(false);
        }
      }
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").forEach(ch => {
        const b = el("button", "hm-key", ch);
        b.onclick = () => guess(ch, b);
        kb.appendChild(b);
      });
      renderWord();
    }
    play();
  }

  /* =================== PROGRESS =================== */
  function progress(stage, terms) {
    stage.innerHTML = "<p class='hint'>Loading progress…</p>";
    if (!window.Progress) { stage.innerHTML = "<p class='hint'>Progress tracking unavailable.</p>"; return; }
    window.Progress.getAll().then(prog => {
      stage.innerHTML = "";
      const rows = terms.map(t => {
        const p = prog[t.term.toLowerCase()];
        return { term: t.term, seen: p?.seen || 0, correct: p?.correct || 0, box: p?.box || 0 };
      }).sort((a, b) => (a.seen ? a.correct / a.seen : -1) - (b.seen ? b.correct / b.seen : -1));

      const seenRows = rows.filter(r => r.seen);
      const totalSeen = seenRows.reduce((s, r) => s + r.seen, 0);
      const totalRight = seenRows.reduce((s, r) => s + r.correct, 0);
      const mastered = rows.filter(r => r.box >= 4).length;

      const head = el("div", "game-head",
        `<h3>Progress</h3><div class="controls"><button class="btn btn-quiet" id="prog-reset">Reset progress</button></div>`);
      const summary = el("p", "scoreline",
        totalSeen
          ? `${totalRight}/${totalSeen} correct overall · ${mastered}/${rows.length} terms mastered (box 4+) · weakest terms listed first`
          : "No attempts recorded yet — grade flashcards or play Quiz / Type it / Hangman and results land here.");
      const list = el("div", "prog-list");
      for (const r of rows) {
        const pct = r.seen ? Math.round((r.correct / r.seen) * 100) : 0;
        const item = el("div", "prog-row");
        item.innerHTML = `<span class="prog-term">${esc(r.term)}</span>
          <span class="prog-bar"><span class="prog-fill${r.seen && pct < 50 ? " low" : ""}" style="width:${r.seen ? Math.max(pct, 4) : 0}%"></span></span>
          <span class="prog-num">${r.seen ? pct + "% · " + r.correct + "/" + r.seen : "unseen"}</span>`;
        list.appendChild(item);
      }
      stage.append(head, summary, list);
      stage.querySelector("#prog-reset").onclick = async () => {
        if (confirm("Clear all recorded progress?")) { await window.Progress.reset(); progress(stage, terms); }
      };
    });
  }

  const renderers = { flashcards, match, quiz, typeit, wordsearch, crossword, hangman, bank, progress };
  function render(game, stage, terms) { renderers[game]?.(stage, terms); }

  return { render };
})();
