/* =====================================================================
   ai.js — optional AI question generation.
   Two providers, both under the user's control:
     • Ollama — free, open-source, runs locally (default)
     • Anthropic API — user's own key, stored only in their browser
   ===================================================================== */
"use strict";

const AI = (() => {

  function prompt(terms, n) {
    const sample = terms.slice(0, 40)
      .map(t => `${t.term}: ${t.def}`).join("\n");
    return `You are helping someone prepare for a certification exam. Based on the study terms below, write ${n} NEW exam-style flashcard items that test related knowledge (applications, comparisons, scenarios) — do not just restate the given definitions.

Study terms:
${sample}

Respond with ONLY a JSON array, no prose, no markdown fences:
[{"term":"short answer (1-4 words)","def":"the question or definition (one or two sentences)"}]`;
  }

  function parseItems(text) {
    const cleaned = text.replace(/```json|```/g, "").trim();
    const start = cleaned.indexOf("["), end = cleaned.lastIndexOf("]");
    if (start === -1 || end === -1) throw new Error("Model did not return JSON");
    const arr = JSON.parse(cleaned.slice(start, end + 1));
    return arr
      .filter(x => x && typeof x.term === "string" && typeof x.def === "string")
      .map(x => ({ term: x.term.trim().slice(0, 60), def: x.def.trim().slice(0, 320), source: "ai" }))
      .filter(x => x.term.length >= 2 && x.def.length >= 10);
  }

  async function viaOllama(model, terms, n) {
    const res = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: model || "llama3.2", prompt: prompt(terms, n), stream: false }),
    });
    if (!res.ok) throw new Error(`Ollama responded ${res.status} — is it running with OLLAMA_ORIGINS set?`);
    const data = await res.json();
    return parseItems(data.response || "");
  }

  async function viaAnthropic(apiKey, terms, n) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1500,
        messages: [{ role: "user", content: prompt(terms, n) }],
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `API responded ${res.status}`);
    }
    const data = await res.json();
    const text = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("\n");
    return parseItems(text);
  }

  async function generate({ provider, field, terms, n = 10 }) {
    if (!terms.length) throw new Error("Extract some terms first — the AI builds on them.");
    if (provider === "anthropic") {
      if (!field) throw new Error("Paste your Anthropic API key first.");
      return viaAnthropic(field, terms, n);
    }
    return viaOllama(field, terms, n);
  }

  return { generate };
})();
