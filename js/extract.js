/* =====================================================================
   extract.js — read uploaded files and mine term/definition pairs.
   Uses PDF.js (Mozilla, Apache-2.0) and Mammoth (BSD-2) from CDN.
   ===================================================================== */
"use strict";

const Extract = (() => {

  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  /* ---------- file readers ---------- */

  async function readFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".pdf")) return readPdf(file);
    if (name.endsWith(".docx")) return readDocx(file);
    return file.text(); // txt / md / anything text-like
  }

  async function readPdf(file) {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    let out = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      // Rebuild lines using Y positions so glossary rows survive.
      let lines = [], lastY = null, line = [];
      for (const item of content.items) {
        const y = Math.round(item.transform[5]);
        if (lastY !== null && Math.abs(y - lastY) > 4) {
          lines.push(line.join(" "));
          line = [];
        }
        line.push(item.str);
        lastY = y;
      }
      if (line.length) lines.push(line.join(" "));
      out.push(lines.join("\n"));
    }
    return out.join("\n");
  }

  async function readDocx(file) {
    const buf = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer: buf });
    return res.value;
  }

  /* ---------- term mining ---------- */

  const STOP = new Set(("the a an and or but if then else of in on at to for from by with about into " +
    "is are was were be been being it its this that these those as such which who whom what when where " +
    "why how not no yes can could should would may might will shall do does did have has had you your " +
    "we our they their he she his her i chapter section page figure table example note also more most " +
    "other some any each both all very than only over under between during after before because while " +
    "however therefore thus following includes include using used use").split(/\s+/));

  const clean = s => s.replace(/\s+/g, " ").trim();

  function isGoodTerm(t) {
    if (!t) return false;
    t = t.trim();
    if (t.length < 3 || t.length > 42) return false;
    if (!/[a-zA-Z]/.test(t)) return false;
    const words = t.split(/\s+/);
    if (words.length > 5) return false;
    if (STOP.has(t.toLowerCase())) return false;
    if (/^\d/.test(t)) return false;
    if (words.length > 2 && t === t.toUpperCase()) return false; // shouting headings
    if (/\s[-–—]\s/.test(t)) return false;                        // "TITLE - SUBTITLE"
    return true;
  }

  function isGoodDef(d) {
    if (!d) return false;
    d = d.trim();
    if (d.length < 12 || d.length > 320 || !/[a-zA-Z]{3}/.test(d)) return false;
    if (/^[QA][:.)]/.test(d)) return false;                 // leaked Q&A markers
    if (d.split(/\s+/).length < 4) return false;            // too heading-like
    if (!/\b(a|an|the|of|that|to|in|is|are|for|and|or|on|with|used|by)\b/i.test(d)) return false;
    if (/^(?:[A-Z][\w'()-]*|of|and|the|in|for|to)(?:\s+(?:[A-Z][\w'()-]*|of|and|the|in|for|to)){1,6}$/.test(d)) return false; // Title Case heading
    return true;
  }

  /**
   * Extract {term, def, source} pairs from raw text.
   * Pass 1: glossary lines  "Term: definition" / "Term - definition" / "Term — definition"
   * Pass 2: definitional sentences  "X is a ... " / "X refers to ..." / "X are ..."
   * Pass 3: bold-ish ALL CAPS or Title Case headers followed by a sentence.
   */
  function mineTerms(text, source) {
    const pairs = new Map(); // lowercased term -> {term, def, source}
    const add = (term, def) => {
      term = clean(term).replace(/[.:;,–—-]+$/, "").replace(/^(?:The|A|An)\s+(?=\S)/, "");
      def = clean(def);
      if (!isGoodTerm(term) || !isGoodDef(def)) return;
      const key = term.toLowerCase();
      if (!pairs.has(key) || pairs.get(key).def.length < def.length) {
        pairs.set(key, { term, def, source });
      }
    };

    const lines = text.split(/\n+/).map(clean).filter(Boolean);

    // Pass 1 — glossary style
    for (const line of lines) {
      let m = line.match(/^([A-Za-z][A-Za-z0-9 ()/&'+.-]{1,40}?)\s*(?::|—|–|::|\s-\s)\s*(.{12,320})$/);
      if (m && isGoodTerm(m[1])) { add(m[1], m[2]); continue; }
    }

    // Pass 2 — definitional sentences
    const sentences = text.replace(/\n+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z0-9"(])/);
    const defVerb = /^((?:[A-Z][\w'()-]*|of|the|for)(?:\s+(?:[A-Z][\w'()-]*|of|the|for|and)){0,4})\s+(?:is|are|was|were)\s+(?:defined\s+as\s+|known\s+as\s+)?((?:a|an|the|any|when|used|responsible|composed|made)\b.{10,300})$/;
    const refersTo = /^((?:[A-Z][\w'()-]*)(?:\s+[\w'()-]+){0,4})\s+(?:refers?\s+to|means|describes?|denotes?|stands\s+for)\s+(.{10,300})$/i;
    for (let s of sentences) {
      s = clean(s).replace(/[.!?]+$/, "");
      let m = s.match(defVerb) || s.match(refersTo);
      if (m) add(m[1], (s.match(refersTo) && !s.match(defVerb)) ? m[2] : m[2]);
    }

    // Pass 3 — heading + following sentence (common in study guides)
    for (let i = 0; i < lines.length - 1; i++) {
      const h = lines[i], next = lines[i + 1];
      const looksHeading =
        (h === h.toUpperCase() && /^[A-Z][A-Z0-9 ()/&'-]{2,40}$/.test(h)) ||
        (/^(?:[A-Z][\w'()-]*)(?:\s+[A-Z][\w'()-]*){0,3}$/.test(h) && h.length <= 40);
      if (looksHeading && isGoodDef(next) && /^[A-Z]/.test(next)) {
        add(h.replace(/^\d+[.)]?\s*/, ""), next.split(/(?<=[.!?])\s/)[0]);
      }
    }

    return [...pairs.values()];
  }

  /** Q&A pairs written as "Q: ... A: ..." or "1. Question? Answer" */
  function mineQA(text, source) {
    const out = [];
    const qa = /Q[:.)]\s*(.+?)\s*A[:.)]\s*(.+?)(?=(?:\n\s*Q[:.)])|$)/gis;
    let m;
    while ((m = qa.exec(text))) {
      const q = clean(m[1]), a = clean(m[2]);
      if (q.length > 8 && a.length > 1 && a.length < 400) out.push({ term: a.slice(0, 60), def: q, source, qa: true });
    }
    return out;
  }

  async function process(files, pastedTexts, onProgress) {
    let all = [];
    let i = 0;
    for (const f of files) {
      onProgress?.(`Reading ${f.name}… (${++i}/${files.length + pastedTexts.length})`);
      try {
        const text = await readFile(f);
        all.push(...mineTerms(text, f.name), ...mineQA(text, f.name));
      } catch (e) {
        console.error(e);
        onProgress?.(`Could not read ${f.name}: ${e.message}`, true);
      }
    }
    for (const t of pastedTexts) {
      onProgress?.(`Reading pasted text… (${++i}/${files.length + pastedTexts.length})`);
      all.push(...mineTerms(t, "pasted"), ...mineQA(t, "pasted"));
    }
    // de-dupe across sources
    const seen = new Map();
    for (const p of all) {
      const k = p.term.toLowerCase();
      if (!seen.has(k) || seen.get(k).def.length < p.def.length) seen.set(k, p);
    }
    return [...seen.values()];
  }

  return { process, mineTerms };
})();
