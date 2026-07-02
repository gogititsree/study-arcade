/* =====================================================================
   augment.js — enrich the term set from the free Wikipedia API.
   No key required; CORS is open (origin=*). Summaries come back as
   one/two-sentence extracts that work well as definitions/clues.
   ===================================================================== */
"use strict";

const Augment = (() => {

  const SEARCH = "https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=8&srsearch=";
  const SUMMARY = "https://en.wikipedia.org/api/rest_v1/page/summary/";

  const firstSentence = s =>
    s.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ").slice(0, 300);

  async function searchTitles(query) {
    const res = await fetch(SEARCH + encodeURIComponent(query));
    if (!res.ok) throw new Error("Wikipedia search failed");
    const data = await res.json();
    return (data.query?.search || []).map(r => r.title);
  }

  async function summary(title) {
    const res = await fetch(SUMMARY + encodeURIComponent(title));
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.extract || data.type === "disambiguation") return null;
    return { term: data.title, def: firstSentence(data.extract), source: "wikipedia" };
  }

  /** Topic search → up to `limit` new term cards. */
  async function fromTopic(topic, limit = 8, onProgress) {
    const titles = await searchTitles(topic);
    const out = [];
    for (const t of titles) {
      if (out.length >= limit) break;
      onProgress?.(`Fetching "${t}"…`);
      try {
        const card = await summary(t);
        if (card) out.push(card);
      } catch { /* skip individual failures */ }
    }
    return out;
  }

  /** Look up existing extracted terms to add authoritative one-liners. */
  async function fromTerms(terms, limit = 6, onProgress) {
    const out = [];
    for (const term of terms.slice(0, 15)) {
      if (out.length >= limit) break;
      onProgress?.(`Looking up "${term}"…`);
      try {
        const card = await summary(term);
        if (card && card.def.toLowerCase() !== term.toLowerCase()) out.push(card);
      } catch { /* skip */ }
    }
    return out;
  }

  return { fromTopic, fromTerms };
})();
