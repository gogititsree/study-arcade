/* =====================================================================
   app.js — wires everything together.
   Database: IndexedDB via Dexie (Apache-2.0). All local, all free.
   ===================================================================== */
"use strict";

(() => {
  /* ---------- state ---------- */
  let files = [];        // File objects queued
  let pasted = [];       // pasted text blocks
  let terms = [];        // [{term, def, source, enabled}]
  let activeGame = "flashcards";

  /* ---------- db ---------- */
  const db = new Dexie("study-arcade");
  db.version(1).stores({ sets: "++id,name,created" });
  db.version(2).stores({ sets: "++id,name,created", progress: "key" });

  /* ---------- progress store (Leitner boxes 1–5) ----------
     Every graded attempt in Flashcards / Quiz / Type it / Hangman
     lands here. Correct → up a box; wrong → back to box 1.
     Smart review sorts lowest box first, so weak terms recur. */
  window.Progress = {
    async record(term, correct) {
      const key = term.toLowerCase();
      const cur = (await db.progress.get(key)) || { key, term, seen: 0, correct: 0, box: 1 };
      cur.seen++; if (correct) cur.correct++;
      cur.box = correct ? Math.min(5, (cur.box || 1) + 1) : 1;
      cur.last = Date.now();
      await db.progress.put(cur);
    },
    async getAll() {
      const rows = await db.progress.toArray();
      return Object.fromEntries(rows.map(r => [r.key, r]));
    },
    reset: () => db.progress.clear(),
  };

  /* ---------- dom ---------- */
  const $ = s => document.querySelector(s);
  const dropzone = $("#dropzone"), fileInput = $("#file-input"),
    fileList = $("#file-list"), buildBtn = $("#build-btn"),
    buildStatus = $("#build-status"), termList = $("#term-list"),
    termsSection = $("#terms-section"), termCount = $("#term-count"),
    gamesUI = $("#games-ui"), gamesEmpty = $("#games-empty"),
    stage = $("#game-stage"), setList = $("#set-list"),
    augmentStatus = $("#augment-status");

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const setStatus = (node, msg, kind) => { node.textContent = msg; node.className = "status" + (kind ? " " + kind : ""); };

  /* ---------- uploads ---------- */
  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); } });
  ["dragover", "dragleave", "drop"].forEach(ev =>
    dropzone.addEventListener(ev, e => {
      e.preventDefault();
      dropzone.classList.toggle("dragover", ev === "dragover");
      if (ev === "drop") addFiles([...e.dataTransfer.files]);
    }));
  fileInput.addEventListener("change", () => { addFiles([...fileInput.files]); fileInput.value = ""; });

  function addFiles(newFiles) {
    const ok = /\.(pdf|docx|txt|md|text)$/i;
    for (const f of newFiles) {
      if (!ok.test(f.name)) { setStatus(buildStatus, `Skipped ${f.name} — use PDF, DOCX, TXT or MD.`, "err"); continue; }
      if (!files.some(x => x.name === f.name && x.size === f.size)) files.push(f);
    }
    renderFiles();
  }
  function renderFiles() {
    fileList.innerHTML = "";
    files.forEach((f, i) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="fname">${esc(f.name)}</span>
        <span class="fmeta">${(f.size / 1024).toFixed(0)} KB</span>
        <button class="file-remove" aria-label="Remove ${esc(f.name)}">×</button>`;
      li.querySelector(".file-remove").onclick = () => { files.splice(i, 1); renderFiles(); };
      fileList.appendChild(li);
    });
    pasted.forEach((_, i) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="fname">Pasted text #${i + 1}</span>
        <button class="file-remove" aria-label="Remove pasted text">×</button>`;
      li.querySelector(".file-remove").onclick = () => { pasted.splice(i, 1); renderFiles(); };
      fileList.appendChild(li);
    });
    buildBtn.disabled = files.length === 0 && pasted.length === 0;
  }

  $("#add-paste").addEventListener("click", () => {
    const v = $("#paste-area").value.trim();
    if (v.length < 20) { setStatus(buildStatus, "Paste at least a few lines of text.", "err"); return; }
    pasted.push(v); $("#paste-area").value = ""; renderFiles();
    setStatus(buildStatus, "Pasted text added.", "ok");
  });

  /* ---------- build ---------- */
  buildBtn.addEventListener("click", async () => {
    buildBtn.disabled = true;
    setStatus(buildStatus, "Reading your material…");
    try {
      const mined = await Extract.process(files, pasted, (msg, err) => setStatus(buildStatus, msg, err ? "err" : ""));
      if (!mined.length) {
        setStatus(buildStatus, "No term/definition pairs found. Try pasting a glossary (Term: definition per line).", "err");
      } else {
        mergeTerms(mined);
        setStatus(buildStatus, `Found ${mined.length} terms. Review them below, then play!`, "ok");
      }
    } catch (e) {
      console.error(e);
      setStatus(buildStatus, "Something went wrong reading a file: " + e.message, "err");
    }
    buildBtn.disabled = files.length === 0 && pasted.length === 0;
  });

  function mergeTerms(newOnes) {
    const have = new Set(terms.map(t => t.term.toLowerCase()));
    for (const t of newOnes) if (!have.has(t.term.toLowerCase())) { terms.push({ ...t, enabled: true }); have.add(t.term.toLowerCase()); }
    renderTerms(); refreshGames();
  }

  /* ---------- term review ---------- */
  function renderTerms() {
    termsSection.hidden = terms.length === 0;
    termCount.textContent = enabledTerms().length;
    termList.innerHTML = "";
    terms.forEach((t, i) => {
      const li = document.createElement("li");
      li.innerHTML = `<input type="checkbox" ${t.enabled ? "checked" : ""} aria-label="Include ${esc(t.term)}">
        <div><span class="t-name">${esc(t.term)}<span class="src">${esc(t.source || "")}</span></span><br>
        <span class="t-def" contenteditable="true" spellcheck="false">${esc(t.def)}</span></div>`;
      li.querySelector("input").onchange = e => { t.enabled = e.target.checked; termCount.textContent = enabledTerms().length; refreshGames(); };
      const defEl = li.querySelector(".t-def");
      defEl.addEventListener("blur", () => { t.def = defEl.textContent.trim() || t.def; defEl.textContent = t.def; refreshGames(); });
      termList.appendChild(li);
    });
  }
  const enabledTerms = () => terms.filter(t => t.enabled && t.term && t.def);

  $("#add-term-btn").addEventListener("click", () => {
    const term = prompt("Term:"); if (!term) return;
    const def = prompt("Definition:"); if (!def) return;
    mergeTerms([{ term: term.trim(), def: def.trim(), source: "manual" }]);
  });

  /* ---------- augment (Wikipedia) ---------- */
  $("#augment-btn").addEventListener("click", async () => {
    const topic = $("#augment-topic").value.trim();
    const useRelated = $("#augment-related").checked;
    if (!topic && !(useRelated && terms.length)) {
      setStatus(augmentStatus, "Type a topic, or extract some terms first.", "err"); return;
    }
    setStatus(augmentStatus, "Searching Wikipedia…");
    try {
      let added = [];
      if (topic) added.push(...await Augment.fromTopic(topic, 8, m => setStatus(augmentStatus, m)));
      if (useRelated && terms.length)
        added.push(...await Augment.fromTerms(enabledTerms().map(t => t.term), 6, m => setStatus(augmentStatus, m)));
      const before = terms.length;
      mergeTerms(added);
      setStatus(augmentStatus, `Added ${terms.length - before} new terms from Wikipedia.`, "ok");
    } catch (e) {
      console.error(e);
      setStatus(augmentStatus, "Couldn't reach Wikipedia — check your connection.", "err");
    }
  });

  /* ---------- AI question boost ---------- */
  const aiProvider = $("#ai-provider"), aiField = $("#ai-field"),
    aiHelp = $("#ai-help"), aiStatus = $("#ai-status");

  function aiUI() {
    if (aiProvider.value === "anthropic") {
      aiField.type = "password";
      aiField.placeholder = "sk-ant-… (stored only in this browser)";
      aiField.value = localStorage.getItem("sa-anthropic-key") || "";
      aiHelp.innerHTML = 'Your key is kept in this browser\'s localStorage and sent only to api.anthropic.com. Get one at <a href="https://console.anthropic.com" rel="noopener">console.anthropic.com</a>.';
    } else {
      aiField.type = "text";
      aiField.placeholder = "Model, e.g. llama3.2";
      aiField.value = localStorage.getItem("sa-ollama-model") || "llama3.2";
      aiHelp.innerHTML = 'Run <code>OLLAMA_ORIGINS="*" ollama serve</code> locally, then <code>ollama pull llama3.2</code>. Free and fully offline.';
    }
  }
  aiProvider.addEventListener("change", aiUI);
  aiUI();

  $("#ai-btn").addEventListener("click", async () => {
    const provider = aiProvider.value, field = aiField.value.trim();
    if (provider === "anthropic") localStorage.setItem("sa-anthropic-key", field);
    else localStorage.setItem("sa-ollama-model", field);
    setStatus(aiStatus, "Generating questions… (can take ~20s on local models)");
    $("#ai-btn").disabled = true;
    try {
      const items = await AI.generate({ provider, field, terms: enabledTerms(), n: 10 });
      if (!items.length) throw new Error("No usable items came back — try again.");
      const before = terms.length;
      mergeTerms(items);
      setStatus(aiStatus, `Added ${terms.length - before} AI-generated questions (source: “ai” — review them below).`, "ok");
    } catch (err) {
      console.error(err);
      setStatus(aiStatus, err.message, "err");
    }
    $("#ai-btn").disabled = false;
  });

  /* ---------- library (IndexedDB) ---------- */
  $("#save-set-btn").addEventListener("click", async () => {
    if (!enabledTerms().length) return;
    const name = prompt("Name this study set:", "My study set");
    if (!name) return;
    await db.sets.add({ name, created: Date.now(), terms: enabledTerms().map(({ term, def, source }) => ({ term, def, source })) });
    renderSets();
  });

  async function renderSets() {
    const sets = await db.sets.orderBy("created").reverse().toArray();
    setList.innerHTML = sets.length ? "" : "<li class='hint'>No saved sets yet.</li>";
    for (const s of sets) {
      const li = document.createElement("li");
      li.innerHTML = `<span>${esc(s.name)} <span class="fmeta">· ${s.terms.length} terms</span></span>
        <span class="set-actions"><button>Load</button><button class="del">Delete</button></span>`;
      li.querySelector("button").onclick = () => {
        terms = s.terms.map(t => ({ ...t, enabled: true }));
        renderTerms(); refreshGames();
        setStatus(buildStatus, `Loaded "${s.name}".`, "ok");
      };
      li.querySelector(".del").onclick = async () => { await db.sets.delete(s.id); renderSets(); };
      setList.appendChild(li);
    }
  }
  renderSets();

  /* ---------- import (JSON / CSV from the question bank export) ---------- */
  $("#import-btn").addEventListener("click", () => $("#import-input").click());
  $("#import-input").addEventListener("change", async e => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const text = await f.text();
      let items = [];
      if (f.name.toLowerCase().endsWith(".json")) {
        const data = JSON.parse(text);
        items = (Array.isArray(data) ? data : data.terms || [])
          .filter(t => t && t.term && t.def)
          .map(t => ({ term: String(t.term), def: String(t.def), source: t.source || "import" }));
      } else {
        // CSV: term,definition[,source] — handles quoted fields
        const rows = text.split(/\r?\n/).filter(Boolean);
        const parseRow = r => {
          const out = []; let cur = "", inQ = false;
          for (let i = 0; i < r.length; i++) {
            const ch = r[i];
            if (inQ) {
              if (ch === '"' && r[i + 1] === '"') { cur += '"'; i++; }
              else if (ch === '"') inQ = false;
              else cur += ch;
            } else if (ch === '"') inQ = true;
            else if (ch === ",") { out.push(cur); cur = ""; }
            else cur += ch;
          }
          out.push(cur); return out;
        };
        for (const r of rows) {
          const [term, def, source] = parseRow(r);
          if (term && def && term.toLowerCase() !== "term")
            items.push({ term: term.trim(), def: def.trim(), source: (source || "import").trim() });
        }
      }
      if (!items.length) { setStatus(buildStatus, "No usable term/definition rows in that file.", "err"); return; }
      mergeTerms(items);
      setStatus(buildStatus, `Imported ${items.length} terms from ${f.name}.`, "ok");
    } catch (err) {
      console.error(err);
      setStatus(buildStatus, "Couldn't parse that file: " + err.message, "err");
    }
  });

  /* ---------- games ---------- */
  document.querySelectorAll(".game-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".game-tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      activeGame = tab.dataset.game;
      refreshGames();
    });
  });

  function refreshGames() {
    const list = enabledTerms();
    const ready = list.length >= 4;
    gamesEmpty.hidden = ready;
    gamesUI.hidden = !ready;
    if (ready) Games.render(activeGame, stage, list);
  }
})();
