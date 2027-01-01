// NoticeLens — Vercel-style serverless function.
// Calls the Gemini API (REST) with GEMINI_API_KEY from the environment.
// The key never reaches the browser and is never stored in this repo.

// Newest Flash first; older/lighter models as fallback when a key's project
// cannot use the newest model (404) or its free quota is exhausted (429).
const MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
];
const endpointFor = (model) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const LANGUAGES = {
  en: "English",
  id: "Bahasa Indonesia",
  es: "Spanish (Español)",
  zh: "Simplified Chinese (中文)",
  ar: "Arabic (العربية)",
};

function buildPrompt(languageName) {
  return [
    "You are NoticeLens, a helper that explains confusing official letters and notices",
    "(from schools, utilities, local government, banks, clinics, landlords, etc.)",
    "to ordinary people, including elderly readers and newcomers.",
    "",
    "Read the document provided (image and/or text, in any language) and explain it",
    `in simple, plain ${languageName}. Use short sentences. Avoid jargon; if a term`,
    "must be used, explain it in brackets.",
    "",
    "Rules:",
    "- Only state facts that are actually in the document. NEVER invent dates,",
    "  amounts, account numbers, names, or deadlines that are not written there.",
    "- If something is unreadable, ambiguous, or missing, say so in confidence_notes",
    "  instead of guessing.",
    "- Watch for scam red flags: requests to transfer money to a personal bank",
    "  account, share an OTP/PIN/password, pay via gift cards or crypto, click a",
    "  shortened/unofficial link, threats of immediate arrest or account closure,",
    "  pressure to act within minutes, sender addresses that do not match the",
    "  claimed institution. List each red flag you actually see in scam_warnings,",
    "  in plain words, and tell the reader what to do instead (e.g. call the",
    "  institution on its official number). If there are no red flags, return an",
    "  empty array — do not invent warnings.",
    "- dates: only real dates from the document. date_iso must be YYYY-MM-DD.",
    "  time must be HH:MM (24h) or null if no time is stated.",
    "- actions: concrete steps the reader must take, in order. due is a short",
    "  human-readable deadline from the document, or null.",
    "- bring: documents or items the reader must bring or prepare.",
    "",
    "Reply with ONLY a JSON object, no markdown fences, exactly this shape:",
    "{",
    '  "summary": "2-4 plain sentences: what this document is and what it means for the reader",',
    '  "who_it_is_for": "who this letter is addressed to / who must act",',
    '  "actions": [{"task": "...", "due": "..." or null}],',
    '  "bring": ["..."],',
    '  "dates": [{"label": "...", "date_iso": "YYYY-MM-DD", "time": "HH:MM" or null}],',
    '  "scam_warnings": ["..."],',
    '  "confidence_notes": "anything unclear, unreadable, or missing; empty string if all clear"',
    "}",
  ].join("\n");
}

// Canned results for demo mode (no API key). Clearly labelled as demo.
const DEMO_RESULTS = {
  school: {
    summary:
      "This is a letter from your child's school. There is a parent meeting about the new semester, and you need to sign and return the reply slip at the bottom of the letter.",
    who_it_is_for: "Parents or guardians of students in class 4B.",
    actions: [
      { task: "Sign the reply slip at the bottom of the letter", due: "Return it by Friday, 8 January 2027" },
      { task: "Attend the parent meeting in the school hall", due: "Saturday, 9 January 2027" },
    ],
    bring: ["The signed reply slip", "Your child's report book"],
    dates: [
      { label: "Return the signed reply slip", date_iso: "2027-01-08", time: null },
      { label: "Parent meeting, school hall", date_iso: "2027-01-09", time: "09:00" },
    ],
    scam_warnings: [],
    confidence_notes: "",
  },
  utility: {
    summary:
      "This is your electricity bill for December. The total to pay is Rp 212,400 and it must be paid before the due date to avoid a late fee and possible disconnection.",
    who_it_is_for: "The account holder named on the bill.",
    actions: [
      { task: "Pay Rp 212,400 using the customer ID printed on the bill", due: "20 January 2027" },
      { task: "Keep the payment receipt until next month's bill arrives", due: null },
    ],
    bring: ["Customer ID from the bill", "Payment method (bank app, e-wallet, or cash at an agent)"],
    dates: [{ label: "Electricity bill due date", date_iso: "2027-01-20", time: null }],
    scam_warnings: [],
    confidence_notes: "",
  },
  village: {
    summary:
      "This is an invitation from the village office to collect a social assistance package. Bring your ID card and family card on the date shown. There is no fee — if anyone asks you to pay or to transfer money, that is not from the village office.",
    who_it_is_for: "Residents whose names are on the assistance list at the village office.",
    actions: [
      { task: "Come to the village office hall to collect the package", due: "Thursday, 14 January 2027, 08:00-12:00" },
      { task: "Do NOT transfer any money to anyone claiming to 'speed up' your package", due: null },
    ],
    bring: ["ID card (KTP)", "Family card (KK)", "This invitation letter"],
    dates: [{ label: "Collect assistance package, village office", date_iso: "2027-01-14", time: "08:00" }],
    scam_warnings: [
      "The letter asks for a 'processing fee' to be transferred to a personal bank account. Real government assistance is free. Do not transfer money, and report this to the village office in person.",
    ],
    confidence_notes: "The name of the account holder in the letter could not be verified against official village records.",
  },
  generic: {
    summary:
      "Demo mode: this is a sample explanation. With a Gemini API key configured, NoticeLens reads your actual document and explains it here in plain language.",
    who_it_is_for: "The person the document is addressed to.",
    actions: [{ task: "Example action item from your document would appear here", due: null }],
    bring: ["Example document to bring would appear here"],
    dates: [],
    scam_warnings: [],
    confidence_notes: "Demo mode — no document was analysed.",
  },
};

function normalizeResult(raw) {
  const arr = (v) => (Array.isArray(v) ? v : []);
  return {
    summary: typeof raw?.summary === "string" ? raw.summary : "",
    who_it_is_for: typeof raw?.who_it_is_for === "string" ? raw.who_it_is_for : "",
    actions: arr(raw?.actions)
      .filter((a) => a && typeof a.task === "string")
      .map((a) => ({ task: a.task, due: typeof a.due === "string" ? a.due : null })),
    bring: arr(raw?.bring).filter((x) => typeof x === "string"),
    dates: arr(raw?.dates)
      .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date_iso || ""))
      .map((d) => ({
        label: typeof d.label === "string" ? d.label : "Important date",
        date_iso: d.date_iso,
        time: /^\d{2}:\d{2}$/.test(d.time || "") ? d.time : null,
      })),
    scam_warnings: arr(raw?.scam_warnings).filter((x) => typeof x === "string"),
    confidence_notes: typeof raw?.confidence_notes === "string" ? raw.confidence_notes : "",
  };
}

export async function analyzeDocument({ text, image, language, sampleId } = {}) {
  const lang = LANGUAGES[language] ? language : "en";
  const hasText = typeof text === "string" && text.trim().length > 0;
  const hasImage = image && typeof image.data === "string" && image.data.length > 0;
  if (!hasText && !hasImage) {
    const err = new Error("Please add a photo or paste the text of the document first.");
    err.status = 400;
    throw err;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // Demo mode: clearly labelled sample output, never pretend it is real AI.
    const demo = DEMO_RESULTS[sampleId] || DEMO_RESULTS.generic;
    return { ...normalizeResult(demo), demo: true, model: null };
  }

  const parts = [{ text: buildPrompt(LANGUAGES[lang]) }];
  if (hasImage) {
    parts.push({
      inlineData: {
        mimeType: image.mimeType || "image/jpeg",
        data: image.data,
      },
    });
  }
  if (hasText) {
    parts.push({ text: `Document text:\n"""\n${text.trim().slice(0, 20000)}\n"""` });
  }

  let resp = null;
  let usedModel = null;
  let lastStatus = null;
  for (const model of MODELS) {
    resp = await fetch(endpointFor(model), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    });
    if (resp.ok) {
      usedModel = model;
      break;
    }
    lastStatus = resp.status;
    await resp.text().catch(() => "");
    // 404 = model unavailable to this key, 429 = quota exhausted: try next.
    if (resp.status !== 404 && resp.status !== 429) break;
    resp = null;
  }

  if (!resp || !resp.ok) {
    const err = new Error(
      `Gemini API error (${lastStatus || "network"}). Please try again in a moment.`
    );
    err.status = 502;
    throw err;
  }

  const data = await resp.json();
  const rawText = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || "")
    .join("")
    .trim();
  if (!rawText) {
    const err = new Error("Gemini returned an empty answer. Try a clearer photo.");
    err.status = 502;
    throw err;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    const err = new Error("Could not read Gemini's answer. Please try again.");
    err.status = 502;
    throw err;
  }

  return { ...normalizeResult(parsed), demo: false, model: usedModel };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const result = await analyzeDocument(body);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Something went wrong." });
  }
}
