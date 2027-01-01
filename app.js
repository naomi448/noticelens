// NoticeLens front end — vanilla JS, no framework.

const SAMPLES = {
  school: `SD HARAPAN BANGSA
Jl. Pendidikan No. 12, Sukamaju
No: 045/SD-HB/I/2027

Dear Parents/Guardians of Class 4B students,

We invite you to a parent meeting regarding the new semester programme,
to be held on Saturday, 9 January 2027 at 09:00 in the school hall.
Please bring your child's report book.

Kindly sign the reply slip below and return it to the homeroom teacher
no later than Friday, 8 January 2027.

Thank you for your attention.

Sukamaju, 5 January 2027
Principal, Hj. Sari Wulandari, S.Pd.

- - - cut here - - -
I, parent/guardian of .................... (Class 4B),
will / will not attend the meeting on 9 January 2027.
Signature: ....................`,
  utility: `PT PLN (PERSERO) — TAGIHAN LISTRIK
Customer ID: 512345678901
Name: BUDI SANTOSO
Tariff / Power: R1 / 900 VA
Billing period: December 2026
Meter reading: 004512 - 004698 (186 kWh)

Total to pay: Rp 212,400
Due date: 20 January 2027

Payment can be made via bank transfer, e-wallet, or authorised agents
using the Customer ID above. Late payment incurs a fee and may result
in temporary disconnection in accordance with applicable regulations.
Please keep your payment receipt as proof of payment.`,
  village: `PEMERINTAH DESA SUKAMAJU
Kecamatan Sukamaju, Kabupaten Makmur
No: 012/DS/I/2027

INVITATION

To residents listed as recipients of social assistance:
You are invited to collect your assistance package at the Village Office
Hall on Thursday, 14 January 2027, from 08:00 to 12:00 WIB.
Please bring your ID card (KTP), family card (KK), and this invitation.

For faster processing, residents may transfer an administration fee of
Rp 50,000 to account 1234567890 in the name of Andi Pratama and send the
transfer receipt via WhatsApp to 0812-3456-7890.

Sukamaju, 6 January 2027
Village Head, Drs. H. Bambang Sutrisno`,
};

const $ = (id) => document.getElementById(id);
const els = {
  photo: $("photo"),
  previewWrap: $("preview-wrap"),
  preview: $("preview"),
  removePhoto: $("remove-photo"),
  text: $("letter-text"),
  language: $("language"),
  explain: $("explain"),
  status: $("status"),
  results: $("results"),
  demoBanner: $("demo-banner"),
  scamBox: $("scam-box"),
  scamList: $("scam-list"),
  summary: $("summary"),
  who: $("who"),
  actionsCard: $("actions-card"),
  actions: $("actions"),
  bringCard: $("bring-card"),
  bring: $("bring"),
  datesCard: $("dates-card"),
  dates: $("dates"),
  downloadIcs: $("download-ics"),
  confidence: $("confidence"),
};

let imageData = null; // { mimeType, data } base64 without prefix
let currentSampleId = null;
let currentDates = [];

// --- Photo: resize/compress in the browser before sending ---
els.photo.addEventListener("change", async () => {
  const file = els.photo.files[0];
  if (!file) return;
  if (!["image/jpeg", "image/png"].includes(file.type)) {
    setStatus("Please choose a JPG or PNG photo.", true);
    return;
  }
  try {
    imageData = await resizeImage(file, 1600, 0.85);
    els.preview.src = `data:${imageData.mimeType};base64,${imageData.data}`;
    els.previewWrap.hidden = false;
    clearSample();
    setStatus("Photo ready. Now tap “Explain this letter”.");
  } catch {
    setStatus("Could not read that photo. Please try another one.", true);
  }
});

els.removePhoto.addEventListener("click", () => {
  imageData = null;
  els.photo.value = "";
  els.previewWrap.hidden = true;
  els.preview.removeAttribute("src");
});

function resizeImage(file, maxSide, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      resolve({ mimeType: "image/jpeg", data: dataUrl.split(",")[1] });
    };
    img.onerror = reject;
    img.src = url;
  });
}

// --- Samples ---
document.querySelectorAll(".sample").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentSampleId = btn.dataset.sample;
    els.text.value = SAMPLES[currentSampleId];
    document.querySelectorAll(".sample").forEach((b) =>
      b.classList.toggle("active", b === btn)
    );
    setStatus("Example letter loaded. Tap “Explain this letter”.");
  });
});

els.text.addEventListener("input", () => {
  if (currentSampleId && els.text.value !== SAMPLES[currentSampleId]) clearSample();
});

function clearSample() {
  currentSampleId = null;
  document.querySelectorAll(".sample").forEach((b) => b.classList.remove("active"));
}

function setStatus(msg, isError = false) {
  els.status.textContent = msg;
  els.status.classList.toggle("error", isError);
}

// --- Explain ---
els.explain.addEventListener("click", async () => {
  const text = els.text.value.trim();
  if (!text && !imageData) {
    setStatus("Add a photo, paste the text, or pick an example first.", true);
    return;
  }
  els.explain.disabled = true;
  setStatus("Reading your letter… this can take a few seconds.");
  try {
    const resp = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text || undefined,
        image: imageData || undefined,
        language: els.language.value,
        sampleId: currentSampleId || undefined,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    renderResult(data);
    setStatus(data.demo ? "Demo result shown below." : "Done — your explanation is below.");
    els.results.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    els.explain.disabled = false;
  }
});

function renderResult(r) {
  els.results.hidden = false;
  els.demoBanner.hidden = !r.demo;

  const warnings = r.scam_warnings || [];
  els.scamBox.hidden = warnings.length === 0;
  els.scamList.replaceChildren(...warnings.map((w) => li(w)));

  els.summary.textContent = r.summary || "";
  els.who.textContent = r.who_it_is_for || "";
  els.who.hidden = !r.who_it_is_for;

  renderChecklist(
    els.actions,
    (r.actions || []).map((a) => ({ label: a.task, sub: a.due ? `⏰ ${a.due}` : null }))
  );
  els.actionsCard.hidden = !(r.actions || []).length;

  renderChecklist(els.bring, (r.bring || []).map((b) => ({ label: b })));
  els.bringCard.hidden = !(r.bring || []).length;

  currentDates = r.dates || [];
  els.dates.replaceChildren(
    ...currentDates.map((d) => {
      const item = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = d.label;
      const time = document.createElement("time");
      time.dateTime = d.date_iso;
      time.textContent = formatDate(d);
      item.append(label, time);
      return item;
    })
  );
  els.datesCard.hidden = currentDates.length === 0;

  els.confidence.hidden = !r.confidence_notes;
  els.confidence.textContent = r.confidence_notes ? `ℹ️ Please note: ${r.confidence_notes}` : "";
}

function li(text) {
  const el = document.createElement("li");
  el.textContent = text;
  return el;
}

function renderChecklist(listEl, items) {
  listEl.replaceChildren(
    ...items.map((item) => {
      const liEl = document.createElement("li");
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      const span = document.createElement("span");
      span.textContent = item.label;
      if (item.sub) {
        const sub = document.createElement("span");
        sub.className = "due";
        sub.textContent = item.sub;
        span.append(sub);
      }
      box.addEventListener("change", () => label.classList.toggle("done", box.checked));
      label.append(box, span);
      liEl.append(label);
      return liEl;
    })
  );
}

function formatDate(d) {
  const date = new Date(`${d.date_iso}T${d.time || "00:00"}:00`);
  const base = date.toLocaleDateString(undefined, {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
  return d.time ? `${base}, ${d.time}` : base;
}

// --- .ics calendar download, generated in the browser ---
els.downloadIcs.addEventListener("click", () => {
  if (!currentDates.length) return;
  const ics = buildIcs(currentDates);
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "noticelens-dates.ics";
  a.click();
  URL.revokeObjectURL(a.href);
});

function icsEscape(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function buildIcs(dates) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NoticeLens//EN"];
  dates.forEach((d, i) => {
    const ymd = d.date_iso.replace(/-/g, "");
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:noticelens-${ymd}-${i}@noticelens.app`);
    lines.push(`DTSTAMP:${stamp}`);
    if (d.time) {
      const start = `${ymd}T${d.time.replace(":", "")}00`;
      const endDate = new Date(`${d.date_iso}T${d.time}:00`);
      endDate.setHours(endDate.getHours() + 1);
      const pad = (n) => String(n).padStart(2, "0");
      const end =
        `${endDate.getFullYear()}${pad(endDate.getMonth() + 1)}${pad(endDate.getDate())}` +
        `T${pad(endDate.getHours())}${pad(endDate.getMinutes())}00`;
      lines.push(`DTSTART:${start}`, `DTEND:${end}`);
    } else {
      const next = new Date(`${d.date_iso}T00:00:00`);
      next.setDate(next.getDate() + 1);
      const pad = (n) => String(n).padStart(2, "0");
      const nextYmd = `${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}`;
      lines.push(`DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${nextYmd}`);
    }
    lines.push(`SUMMARY:${icsEscape(d.label)}`);
    lines.push("DESCRIPTION:Added by NoticeLens from your letter. Please double-check with the sender.");
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
