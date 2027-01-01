# NoticeLens 🔍

**Confusing official letter? NoticeLens explains it in simple words.**

Photograph, upload, or paste an official letter or notice — in any language —
and NoticeLens uses the **Gemini API** to explain, in the language you choose:

- 📄 **What it means** — a plain-language summary, and who must act
- ✅ **What you must do** — a tickable action checklist with deadlines
- 🎒 **What to bring** — documents and items to prepare
- 📅 **Important dates** — with one-tap **Add to calendar (.ics)** download
- 🚨 **Scam warnings** — red flags such as "transfer a fee to this personal
  account", requests for OTP/PIN, or pressure tactics, shown prominently

Built for the Gemini New Year Hackathon (Google DeepMind × Cerebral Valley).

## The problem

Official letters are written in bureaucratic language. Elderly people,
migrants, parents, and anyone facing a school letter, utility bill, tax
notice, or village announcement in a language they barely read can miss a
deadline, forget a document, or fall for a scam that imitates an official
letter. NoticeLens turns that letter into a short, clear checklist — and
warns when the "official" letter is asking for something no real institution
would ask.

## How it works

1. The user adds a photo (resized/compressed in the browser), pastes text,
   or picks one of three built-in fictional example letters.
2. The browser sends it to `/api/analyze`, a small serverless function.
3. The function calls **Gemini 2.5 Flash** (`generateContent`, JSON mode)
   with a strict prompt: explain in plain language in the chosen output
   language (English, Bahasa Indonesia, Español, 中文, العربية), return
   structured JSON, **never invent dates or amounts**, flag anything
   unclear, and actively check for scam red flags.
4. The UI renders the summary, checklists, dates, and warnings. Calendar
   files (`.ics`) are generated entirely in the browser.

The UI is mobile-first with large type and high contrast, designed for
elderly readers and demoing from a phone. No framework, no build step:
`index.html` + `app.js` + `style.css` (vanilla), plus one serverless
function.

## Run locally

Requires Node.js 18+ (for global `fetch`). No dependencies to install.

```bash
cd noticelens

# Demo mode (no key): UI works with clearly-labelled sample results
node server.mjs
# → http://localhost:3000

# Live mode: real Gemini analysis
GEMINI_API_KEY=your_key_here node server.mjs
```

Get a free key from [Google AI Studio](https://aistudio.google.com/apikey).
The key is read from the `GEMINI_API_KEY` environment variable only — it is
never in the code, never sent to the browser.

## Deploy on Vercel

1. Import this folder as a Vercel project (framework preset: **Other**).
   The static files are served as-is; `api/analyze.js` becomes the
   `/api/analyze` serverless function automatically.
2. In **Project Settings → Environment Variables**, add
   `GEMINI_API_KEY` with your Gemini API key.
3. Deploy. Without the env var the site still runs in labelled demo mode.

## Privacy

- Documents are sent to Google Gemini only to produce the explanation.
- NoticeLens stores nothing: no database, no uploads on disk, no analytics,
  no accounts. Photos are resized in the browser before sending.
- Example letters in the app are fictional; they contain no real personal
  data.

## Project structure

```
noticelens/
├── index.html      # page structure
├── style.css       # mobile-first, large-type, high-contrast UI
├── app.js          # upload/resize, samples, rendering, .ics generation
├── api/
│   └── analyze.js  # Vercel serverless function → Gemini API (or demo mode)
├── server.mjs      # zero-dependency local dev/demo server
└── README.md
```

## Limitations

- NoticeLens explains; it does not verify a letter's authenticity against
  official records. Always double-check with the sending institution,
  especially before paying anything.
- Handwriting and very poor photos may be misread — unclear parts are
  flagged in the result instead of guessed.
