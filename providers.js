// Provider adapters. Each exposes: label, models, keyUrl, keyHint, and
// stream() — an async generator yielding text deltas. Everything runs in the
// browser; keys never touch any server of ours.

async function* readSSE(res, extract) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let parsed;
      try {
        parsed = JSON.parse(data);
      } catch {
        continue; // partial line split across chunks is not expected with \n framing, but be safe
      }
      const text = extract(parsed);
      if (text) yield text;
    }
  }
}

async function friendlyHttpError(res, providerName) {
  let detail = "";
  try {
    const body = await res.json();
    detail = body?.error?.message || body?.message || "";
  } catch { /* ignore */ }
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    return new Error(`${providerName} rejected the API key (${res.status}). ${detail || "Check the key in Settings."}`);
  }
  if (res.status === 429) {
    return new Error(`${providerName} rate limit reached (429). On the free tier, wait a minute and try again. ${detail}`);
  }
  return new Error(`${providerName} error ${res.status}. ${detail}`);
}

export const PROVIDERS = {
  gemini: {
    label: "Google Gemini — free tier",
    models: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"],
    defaultModel: "gemini-2.5-flash",
    keyUrl: "https://aistudio.google.com/apikey",
    keyLinkText: "Get a free Gemini key here",
    async *stream({ key, model, system, history }) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: system }] },
            contents: history.map((m) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.content }],
            })),
            generationConfig: { maxOutputTokens: 8192 },
          }),
        }
      );
      if (!res.ok) throw await friendlyHttpError(res, "Gemini");
      yield* readSSE(res, (d) =>
        (d.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("")
      );
    },
  },

  anthropic: {
    label: "Anthropic Claude — paid",
    models: ["claude-opus-4-8", "claude-sonnet-5", "claude-haiku-4-5"],
    defaultModel: "claude-opus-4-8",
    keyUrl: "https://platform.claude.com/",
    keyLinkText: "Get an Anthropic key here (paid)",
    async *stream({ key, model, system, history }) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model,
          max_tokens: 16000,
          stream: true,
          thinking: { type: "adaptive" },
          system: [{ type: "text", text: system }],
          messages: history,
        }),
      });
      if (!res.ok) throw await friendlyHttpError(res, "Claude");
      yield* readSSE(res, (d) =>
        d.type === "content_block_delta" && d.delta?.type === "text_delta" ? d.delta.text : ""
      );
    },
  },
};
