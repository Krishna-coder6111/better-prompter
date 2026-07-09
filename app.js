import { SYSTEM_PROMPT } from "./prompt.js";
import { PROVIDERS } from "./providers.js";

const messagesEl = document.getElementById("messages");
const composerEl = document.getElementById("composer");
const inputEl = document.getElementById("input");
const sendBtn = document.getElementById("send");
const refinedEl = document.getElementById("refined-prompt");
const copyBtn = document.getElementById("copy-prompt");
const newBtn = document.getElementById("new-dialogue");
const settingsEl = document.getElementById("settings");
const settingsToggle = document.getElementById("settings-toggle");
const providerSelect = document.getElementById("provider-select");
const modelSelect = document.getElementById("model-select");
const keyInput = document.getElementById("key-input");
const keySave = document.getElementById("key-save");
const keyLink = document.getElementById("key-link");

const LENSES = ["TELOS", "EPISTEME", "ONTOS", "ETHOS", "MORPHE", "KAIROS", "ELENCHUS", "OCKHAM"];
const TAG_OPEN = "<refined_prompt>";
const TAG_CLOSE = "</refined_prompt>";

// Full conversation as sent to the API (assistant turns keep the tags so the
// model sees its own running draft).
let history = [];
let refinedPrompt = "";
let busy = false;

// ---------- settings (provider, model, key — all in localStorage) ----------
const store = {
  get provider() { return localStorage.getItem("bp-provider") || "gemini"; },
  set provider(v) { localStorage.setItem("bp-provider", v); },
  keyFor(p) { return localStorage.getItem(`bp-key-${p}`) || ""; },
  setKey(p, v) { localStorage.setItem(`bp-key-${p}`, v); },
  modelFor(p) { return localStorage.getItem(`bp-model-${p}`) || PROVIDERS[p].defaultModel; },
  setModel(p, v) { localStorage.setItem(`bp-model-${p}`, v); },
};

function renderSettings() {
  const p = store.provider;
  providerSelect.value = p;
  const def = PROVIDERS[p];
  modelSelect.innerHTML = def.models
    .map((m) => `<option value="${m}"${m === store.modelFor(p) ? " selected" : ""}>${m}</option>`)
    .join("");
  keyLink.href = def.keyUrl;
  keyLink.textContent = def.keyLinkText;
  keyInput.value = store.keyFor(p);
  keyInput.placeholder = p === "gemini" ? "AIza..." : "sk-ant-...";
}

providerSelect.addEventListener("change", () => {
  store.provider = providerSelect.value;
  renderSettings();
});

modelSelect.addEventListener("change", () => {
  store.setModel(store.provider, modelSelect.value);
});

keySave.addEventListener("click", () => {
  store.setKey(store.provider, keyInput.value.trim());
  if (keyInput.value.trim()) settingsEl.classList.add("hidden");
});

settingsToggle.addEventListener("click", () => settingsEl.classList.toggle("hidden"));

renderSettings();
if (!store.keyFor(store.provider)) settingsEl.classList.remove("hidden");

// ---------- rendering ----------
function escapeHtml(s) {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// Minimal markdown: bold, italics, inline code — plus lens chips.
function renderRich(text) {
  let html = escapeHtml(text);
  for (const lens of LENSES) {
    html = html.replaceAll(
      new RegExp(`\\*\\*\\[${lens}\\]\\*\\*`, "g"),
      `<span class="lens ${lens.toLowerCase()}">${lens}</span>`
    );
  }
  html = html
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,;:!?)]|$)/g, "$1<em>$2</em>")
    .replace(/`([^`\n]+)`/g, "<code>$1</code>");
  return html;
}

// Split streamed assistant text into the visible reply and the draft prompt.
function splitAssistantText(full) {
  const openIdx = full.indexOf(TAG_OPEN);
  if (openIdx === -1) {
    // Hide a partially-streamed opening tag so it never flashes in the bubble
    const partial = full.match(/<\/?refined_prompt?$|<refined_promp?t?$|<$/);
    return { visible: partial ? full.slice(0, partial.index) : full, draft: null };
  }
  const afterOpen = full.slice(openIdx + TAG_OPEN.length);
  const closeIdx = afterOpen.indexOf(TAG_CLOSE);
  const draft = (closeIdx === -1 ? afterOpen : afterOpen.slice(0, closeIdx)).trim();
  const tail = closeIdx === -1 ? "" : afterOpen.slice(closeIdx + TAG_CLOSE.length);
  return { visible: (full.slice(0, openIdx) + tail).trim(), draft };
}

function addMessage(role, text) {
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  if (role === "user") div.textContent = text;
  else div.innerHTML = renderRich(text);
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return div;
}

function setRefined(draft) {
  refinedPrompt = draft;
  refinedEl.textContent = draft;
  refinedEl.classList.remove("empty");
  copyBtn.disabled = false;
}

// ---------- chat flow ----------
async function send(text) {
  const provider = PROVIDERS[store.provider];
  const key = store.keyFor(store.provider);
  if (!key) {
    settingsEl.classList.remove("hidden");
    keyInput.focus();
    return;
  }

  history.push({ role: "user", content: text });
  addMessage("user", text);

  busy = true;
  sendBtn.disabled = true;
  const bubble = addMessage("assistant", "");
  bubble.classList.add("thinking");
  bubble.textContent = "examining…";

  let full = "";
  let errored = false;

  try {
    const stream = provider.stream({
      key,
      model: store.modelFor(store.provider),
      system: SYSTEM_PROMPT,
      history,
    });
    for await (const delta of stream) {
      full += delta;
      bubble.classList.remove("thinking");
      const { visible, draft } = splitAssistantText(full);
      bubble.innerHTML = renderRich(visible);
      if (draft) setRefined(draft);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }
    if (!full) throw new Error("The model returned an empty response. Try again.");
  } catch (err) {
    errored = true;
    bubble.classList.remove("thinking");
    bubble.classList.add("error");
    bubble.textContent = err.message;
    if (/key|401|403/i.test(err.message)) settingsEl.classList.remove("hidden");
  }

  if (!errored) {
    history.push({ role: "assistant", content: full });
  } else {
    history.pop(); // let the user resend the same message
  }

  busy = false;
  sendBtn.disabled = false;
  inputEl.focus();
}

composerEl.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = inputEl.value.trim();
  if (!text || busy) return;
  inputEl.value = "";
  send(text);
});

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    composerEl.requestSubmit();
  }
});

copyBtn.addEventListener("click", async () => {
  if (!refinedPrompt) return;
  await navigator.clipboard.writeText(refinedPrompt);
  copyBtn.textContent = "Copied!";
  setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
});

newBtn.addEventListener("click", () => {
  history = [];
  refinedPrompt = "";
  copyBtn.disabled = true;
  refinedEl.textContent = "The refined prompt will take shape here as you answer…";
  refinedEl.classList.add("empty");
  [...messagesEl.querySelectorAll(".msg:not(.intro)")].forEach((el) => el.remove());
  inputEl.focus();
});
