# Socratic Prompter — φ

> "Philosophy teaches you to ask the right questions."

**Live:** https://krishna-coder6111.github.io/socratic-prompter/

A web app where an AI **doesn't answer your prompt — it examines it**. You bring a rough prompt ("write me a cover letter that sounds good") and the AI plays Socratic interlocutor: a few pointed questions at a time, each drawn from a philosophical lens, until what you *actually* want is on the table. A refined, self-contained prompt takes shape live in the side panel as you answer.

**100% static** — no server, no build step. Runs on GitHub Pages. Your API key lives only in your browser's localStorage and is sent only to the AI provider you choose.

## Free to use

The default provider is **Google Gemini's free tier** (`gemini-2.5-flash`: 10 requests/min, 250/day — no credit card):

1. Get a free key at https://aistudio.google.com/apikey
2. Open the app, paste the key into Settings, done.

Anthropic Claude is available as an optional paid provider in Settings.

## The eight lenses

Each philosophical discipline exposes a different category of hidden assumption in a vague prompt:

| Lens | Discipline | The question it asks |
|---|---|---|
| **TELOS** | Teleology | What is this output *for*? What happens after you get it? |
| **EPISTEME** | Epistemology | What does the AI need to know that only you know? How will you tell a good answer from a plausible-sounding bad one? |
| **ONTOS** | Ontology | Which load-bearing words are undefined? ("better", "professional", "simple") |
| **ETHOS** | Ethics | What must the output never do? Which trade-offs are acceptable? |
| **MORPHE** | Aesthetics | What shape should the answer take — length, format, tone? |
| **KAIROS** | Rhetoric | Who consumes this, in what situation, knowing what? |
| **ELENCHUS** | Falsifiability | Describe an output that technically satisfies you but that you'd hate. That gap *is* the missing spec. |
| **OCKHAM** | Parsimony | What is essential vs. merely nice? What can be cut? |

The AI asks only the 2–3 highest-leverage questions per round (never a questionnaire), labels each with its lens, and stops when further examination would only yield marginal improvement.

## Saved dialogues

Conversations auto-save to your browser's localStorage as you chat (up to 50, newest first). The **Dialogues** button reopens past sessions — you can continue them, copy their refined prompts, or delete them. A refresh restores whatever you were working on. Like your API key, saved dialogues live on that device/browser only.

## Run locally

```sh
node dev-server.mjs   # http://localhost:3000
```

(Or open `index.html` with any static file server — there is no backend.)

## How it works

- `prompt.js` — the soul of the app: the Socratic method, the eight lenses, and the rules for when to stop questioning.
- `providers.js` — browser-side adapters for Gemini and Claude (streaming via SSE).
- `app.js` / `index.html` / `style.css` — dependency-free frontend. The model ends every reply with the current draft inside `<refined_prompt>` tags; the client strips it from the chat bubble and streams it into the side panel, so the prompt visibly improves with each answer.
