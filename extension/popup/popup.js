// JobPortal QuickFill MV3 Popup Controller (async/await, zero inline JS).

const DEFAULT_PORTAL_URL = "https://job-portal-mocha-rho-31.vercel.app";

const JOB_PRESETS = {
  fullstack: {
    title: "Senior Full-Stack Engineer (Next.js + Postgres)",
    employmentType: "full_time",
    workMode: "hybrid",
    cities: "Bengaluru",
    salaryMin: "1800000",
    salaryMax: "2800000",
    salaryPeriod: "year",
    experienceMin: "3",
    experienceMax: "6",
    category: "engineering",
    skills: "TypeScript, Next.js, React, PostgreSQL, Supabase",
    screeningQ1: "Do you have 2+ years shipping production TypeScript and Postgres apps?",
    descriptionHtml:
      "<p>Own customer-facing product flows end to end across Next.js App Router, TypeScript, and PostgreSQL.</p><ul><li>Ship reliable APIs and clean UI weekly</li><li>Strong SQL, security, and testing discipline</li></ul>",
  },
  intern: {
    title: "Frontend React Intern (Paid Stipend)",
    employmentType: "internship",
    workMode: "remote",
    cities: "Remote",
    salaryMin: "20000",
    salaryMax: "30000",
    salaryPeriod: "stipend_month",
    experienceMin: "0",
    experienceMax: "1",
    category: "engineering",
    skills: "React, TypeScript, Tailwind CSS, Git",
    screeningQ1: "Can you commit to a full-time 3-month paid internship?",
    descriptionHtml:
      "<p>Join our frontend team to build fast, accessible web interfaces in React and TypeScript.</p><ul><li>Weekly mentorship and code reviews</li><li>PPO path for strong performers</li></ul>",
  },
  backend: {
    title: "Backend Engineer (Go / Postgres)",
    employmentType: "full_time",
    workMode: "hybrid",
    cities: "Hyderabad, Bengaluru",
    salaryMin: "2000000",
    salaryMax: "3400000",
    salaryPeriod: "year",
    experienceMin: "3",
    experienceMax: "7",
    category: "engineering",
    skills: "Go, PostgreSQL, Redis, Docker, REST APIs",
    screeningQ1: "Have you operated high-throughput production services on Postgres?",
    descriptionHtml:
      "<p>Build reliable payment and workflow APIs in Go backed by PostgreSQL.</p><ul><li>Design idempotent, observable backend services</li><li>Collaborate closely with product and infra</li></ul>",
  },
};

const INDIA_CITIES = [
  "Bengaluru",
  "Bangalore",
  "Hyderabad",
  "Pune",
  "Mumbai",
  "Gurugram",
  "Gurgaon",
  "Noida",
  "New Delhi",
  "Delhi NCR",
  "Chennai",
  "Kolkata",
  "Ahmedabad",
  "Jaipur",
  "Kochi",
  "Indore",
  "Remote",
];

let activeTabInfo = { id: null, url: "", originPattern: null };

function setStatus(message, isError = false) {
  const el = document.getElementById("status");
  el.textContent = message;
  el.classList.toggle("err", isError);
  el.hidden = false;
}

function escapeHtmlBasic(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function originPatternForUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.origin}/*`;
  } catch {
    return null;
  }
}

function readForm(formEl) {
  const data = {};
  for (const el of formEl.querySelectorAll("input, select, textarea")) {
    if (!el.name) continue;
    data[el.name] = el.value;
  }
  return data;
}

function writeForm(formEl, data) {
  if (!data) return;
  for (const el of formEl.querySelectorAll("input, select, textarea")) {
    if (!el.name || data[el.name] === undefined || data[el.name] === null) continue;
    el.value = String(data[el.name]);
  }
}

function parseRawJd(rawText) {
  const text = (rawText || "").trim();
  if (!text) return null;

  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0] || "";
  const title = firstLine.split(/\s+[—–-]\s+|\s*\|\s*/)[0].trim().slice(0, 110);

  const lower = text.toLowerCase();
  const workMode = /\bremote\b/.test(lower)
    ? "remote"
    : /\bhybrid\b/.test(lower)
      ? "hybrid"
      : /\bon-?site\b|\bin[- ]office\b/.test(lower)
        ? "onsite"
        : "hybrid";

  const isIntern = /\bintern(ship)?\b|\bstipend\b/.test(lower);
  const employmentType = isIntern
    ? "internship"
    : /\bcontract\b|\bfreelance\b/.test(lower)
      ? "contract"
      : /\bpart[- ]time\b/.test(lower)
        ? "part_time"
        : "full_time";

  const matchedCities = [];
  for (const city of INDIA_CITIES) {
    if (new RegExp(`\\b${city}\\b`, "i").test(text)) {
      const normalized = city === "Bangalore" ? "Bengaluru" : city === "Gurgaon" ? "Gurugram" : city;
      if (!matchedCities.includes(normalized)) matchedCities.push(normalized);
    }
  }

  let salaryMin = "";
  let salaryMax = "";
  let salaryPeriod = isIntern ? "stipend_month" : "year";

  const lpaMatch = text.match(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:\.\d+)?)\s*(?:-|to|–)\s*(\d{1,3}(?:\.\d+)?)\s*lpa/i);
  const stipendMatch = text.match(/(?:₹|rs\.?|inr)?\s*(\d{2,3}(?:,\d{3})?|\d{2}k)\s*(?:-|to|–)\s*(\d{2,3}(?:,\d{3})?|\d{2}k)\s*(?:\/\s*mo|per\s*month|monthly|stipend)/i);

  if (lpaMatch) {
    salaryMin = String(Math.round(Number.parseFloat(lpaMatch[1]) * 100000));
    salaryMax = String(Math.round(Number.parseFloat(lpaMatch[2]) * 100000));
    salaryPeriod = "year";
  } else if (stipendMatch) {
    const parseNum = (s) =>
      s.toLowerCase().endsWith("k")
        ? Number.parseFloat(s) * 1000
        : Number.parseInt(s.replaceAll(",", ""), 10);
    salaryMin = String(Math.round(parseNum(stipendMatch[1])));
    salaryMax = String(Math.round(parseNum(stipendMatch[2])));
    salaryPeriod = "stipend_month";
  }

  let experienceMin = "";
  let experienceMax = "";
  const expMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(\d+(?:\.\d+)?)\s*(?:yrs?|years?)/i);
  if (expMatch) {
    experienceMin = expMatch[1];
    experienceMax = expMatch[2];
  }

  const skillMatch = text.match(/skills?\s*[:\-]\s*([^\n.]+)/i);
  const skills = skillMatch
    ? skillMatch[1].split(/[,/]/).map((s) => s.trim()).filter(Boolean).slice(0, 12).join(", ")
    : "";

  const htmlParagraphs = lines.map((l) => `<p>${escapeHtmlBasic(l)}</p>`).join("");

  return {
    title,
    employmentType,
    workMode,
    cities: matchedCities.length > 0 ? matchedCities.slice(0, 3).join(", ") : "Bengaluru",
    salaryMin,
    salaryMax,
    salaryPeriod,
    experienceMin,
    experienceMax,
    category: "engineering",
    skills,
    descriptionHtml: htmlParagraphs,
  };
}

// Ensures host permission for the active tab. Must be called synchronously inside a user click
// (no `await` before chrome.permissions.request when requesting new origins).
function ensureOriginPermissionSync(originPattern) {
  if (!originPattern) return Promise.resolve(false);
  return chrome.permissions.request({ origins: [originPattern] });
}

async function runOnActiveTab(func, args = []) {
  if (!activeTabInfo.id) {
    setStatus("No active browser tab found.", true);
    return null;
  }
  if (!activeTabInfo.originPattern) {
    setStatus("Cannot run on chrome:// or restricted browser pages.", true);
    return null;
  }
  await chrome.scripting.executeScript({
    target: { tabId: activeTabInfo.id },
    files: ["content/autofill.js"],
  });
  const [res] = await chrome.scripting.executeScript({
    target: { tabId: activeTabInfo.id },
    func,
    args,
  });
  return res?.result ?? null;
}

async function renderClippedJobs() {
  const listEl = document.getElementById("clip-list");
  const { clippedJobs = [] } = await chrome.storage.local.get("clippedJobs");
  const { portalUrl = DEFAULT_PORTAL_URL } = await chrome.storage.local.get("portalUrl");
  const base = portalUrl.replace(/\/+$/, "");

  listEl.innerHTML = "";
  if (clippedJobs.length === 0) {
    const empty = document.createElement("li");
    empty.className = "clip-empty";
    empty.textContent = "No clipped jobs yet. Open any job page and click 'Clip Active Job Page'.";
    listEl.appendChild(empty);
    return;
  }

  for (const job of clippedJobs) {
    const li = document.createElement("li");
    li.className = "clip-item";

    const title = document.createElement("p");
    title.className = "clip-title";
    title.textContent = job.title || "Untitled role";

    const meta = document.createElement("p");
    meta.className = "clip-meta";
    meta.textContent = [job.company, job.location, job.salary].filter(Boolean).join(" · ") || job.url;

    const actions = document.createElement("div");
    actions.className = "clip-actions";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "btn-sec btn-sm";
    openBtn.textContent = "Open";
    openBtn.addEventListener("click", () => chrome.tabs.create({ url: job.url }));

    const searchBtn = document.createElement("button");
    searchBtn.type = "button";
    searchBtn.className = "btn-sec btn-sm";
    searchBtn.textContent = "Search Portal";
    searchBtn.addEventListener("click", () => {
      const q = encodeURIComponent(job.title || "");
      chrome.tabs.create({ url: `${base}/jobs?q=${q}` });
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-ghost btn-sm";
    delBtn.textContent = "Remove";
    delBtn.addEventListener("click", async () => {
      const next = clippedJobs.filter((item) => item.url !== job.url);
      await chrome.storage.local.set({ clippedJobs: next });
      await renderClippedJobs();
    });

    actions.append(openBtn, searchBtn, delBtn);
    li.append(title, meta, actions);
    listEl.appendChild(li);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabInfo = {
    id: tab?.id ?? null,
    url: tab?.url ?? "",
    originPattern: tab?.url ? originPatternForUrl(tab.url) : null,
  };

  const hostEl = document.getElementById("active-host");
  try {
    hostEl.textContent = tab?.url ? new URL(tab.url).host : "Unknown page";
  } catch {
    hostEl.textContent = "Restricted page";
  }

  // Restore saved state
  const stored = await chrome.storage.local.get(["seekerProfile", "jobDraft", "portalUrl"]);
  const profileForm = document.getElementById("profile-form");
  const jobForm = document.getElementById("job-form");
  const portalUrlInput = document.getElementById("portal-url");

  portalUrlInput.value = stored.portalUrl || DEFAULT_PORTAL_URL;
  writeForm(profileForm, stored.seekerProfile);
  writeForm(jobForm, stored.jobDraft || JOB_PRESETS.fullstack);
  await renderClippedJobs();

  // Tabs
  for (const btn of document.querySelectorAll(".tab")) {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      for (const b of document.querySelectorAll(".tab")) {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      }
      for (const panel of document.querySelectorAll(".panel")) {
        panel.hidden = panel.id !== `panel-${target}`;
      }
    });
  }

  // Persist portal URL on change
  portalUrlInput.addEventListener("change", async () => {
    const val = portalUrlInput.value.trim().replace(/\/+$/, "");
    await chrome.storage.local.set({ portalUrl: val || DEFAULT_PORTAL_URL });
  });

  // Save profile
  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const profile = readForm(profileForm);
    await chrome.storage.local.set({ seekerProfile: profile });
    setStatus("Seeker profile saved locally in browser storage.");
  });

  document.getElementById("btn-clear-profile").addEventListener("click", async () => {
    profileForm.reset();
    await chrome.storage.local.remove("seekerProfile");
    setStatus("Cleared saved seeker profile.");
  });

  // Sync profile from signed-in JobPortal session
  document.getElementById("btn-sync").addEventListener("click", async () => {
    const base = (portalUrlInput.value.trim() || DEFAULT_PORTAL_URL).replace(/\/+$/, "");
    await chrome.storage.local.set({ portalUrl: base });
    try {
      const res = await fetch(`${base}/api/account/profile`, { credentials: "include" });
      if (res.status === 401) {
        setStatus(`Sign in at ${base}/login first, then click Sync.`, true);
        return;
      }
      if (!res.ok) {
        setStatus(`Sync failed (HTTP ${res.status}).`, true);
        return;
      }
      const { profile } = await res.json();
      if (!profile) {
        setStatus("No profile data returned.", true);
        return;
      }
      const current = readForm(profileForm);
      const merged = {
        ...current,
        fullName: profile.full_name || current.fullName || "",
        email: profile.email || current.email || "",
        phone: profile.phone || current.phone || "",
        city: profile.city || current.city || "",
        headline: profile.headline || current.headline || "",
        experienceYears: profile.experience_years ?? current.experienceYears ?? "",
        noticePeriodDays: profile.notice_period_days ?? current.noticePeriodDays ?? "",
        currentCtcInr: profile.current_ctc_inr ?? current.currentCtcInr ?? "",
        expectedCtcInr: profile.expected_ctc_inr ?? current.expectedCtcInr ?? "",
        degree: profile.highest_degree || current.degree || "",
        skills: Array.isArray(profile.skills) ? profile.skills.join(", ") : current.skills || "",
      };
      writeForm(profileForm, merged);
      await chrome.storage.local.set({ seekerProfile: merged });
      setStatus("Synced profile from your JobPortal account!");
    } catch (err) {
      setStatus(`Sync error: ${err?.message || "check portal URL & permissions"}`, true);
    }
  });

  // Auto-fill application — request host permission synchronously on click before any await!
  document.getElementById("btn-fill-app").addEventListener("click", () => {
    const pattern = activeTabInfo.originPattern;
    const permPromise = ensureOriginPermissionSync(pattern);
    (async () => {
      try {
        const granted = await permPromise;
        if (!granted) {
          setStatus("Host permission denied for this site.", true);
          return;
        }
        const profile = readForm(profileForm);
        await chrome.storage.local.set({ seekerProfile: profile });
        const result = await runOnActiveTab(
          (p) => globalThis.__jobPortalAutofill?.fillApplication(p),
          [profile]
        );
        const count = result?.filledCount ?? 0;
        setStatus(
          count > 0
            ? `Filled ${count} field${count === 1 ? "" : "s"}. Review before submitting.`
            : "No empty matching fields found on this page.",
          count === 0
        );
      } catch (err) {
        setStatus(`Auto-fill failed: ${err?.message || "unknown error"}`, true);
      }
    })();
  });

  // Presets & JD parser
  for (const chip of document.querySelectorAll(".chip")) {
    chip.addEventListener("click", async () => {
      const preset = JOB_PRESETS[chip.dataset.preset];
      if (!preset) return;
      writeForm(jobForm, preset);
      await chrome.storage.local.set({ jobDraft: preset });
      setStatus(`Loaded "${preset.title}" preset.`);
    });
  }

  document.getElementById("btn-parse-jd").addEventListener("click", async () => {
    const raw = document.getElementById("raw-jd").value;
    const parsed = parseRawJd(raw);
    if (!parsed) {
      setStatus("Paste raw JD text first.", true);
      return;
    }
    writeForm(jobForm, parsed);
    await chrome.storage.local.set({ jobDraft: readForm(jobForm) });
    setStatus("Parsed JD text locally into job draft.");
  });

  jobForm.addEventListener("input", async () => {
    await chrome.storage.local.set({ jobDraft: readForm(jobForm) });
  });

  // Auto-fill employer job post form
  document.getElementById("btn-fill-job").addEventListener("click", () => {
    const pattern = activeTabInfo.originPattern;
    const permPromise = ensureOriginPermissionSync(pattern);
    (async () => {
      try {
        const granted = await permPromise;
        if (!granted) {
          setStatus("Host permission denied for this site.", true);
          return;
        }
        const draft = readForm(jobForm);
        await chrome.storage.local.set({ jobDraft: draft });
        const result = await runOnActiveTab(
          (d) => globalThis.__jobPortalAutofill?.fillJobPost(d),
          [draft]
        );
        const count = result?.filledCount ?? 0;
        setStatus(
          count > 0
            ? `Filled ${count} job post field${count === 1 ? "" : "s"}. Review before publishing.`
            : "No job post fields detected on this page.",
          count === 0
        );
      } catch (err) {
        setStatus(`Job fill failed: ${err?.message || "unknown error"}`, true);
      }
    })();
  });

  // Clip active job page
  document.getElementById("btn-clip-job").addEventListener("click", () => {
    const pattern = activeTabInfo.originPattern;
    const permPromise = ensureOriginPermissionSync(pattern);
    (async () => {
      try {
        const granted = await permPromise;
        if (!granted) {
          setStatus("Host permission denied for this site.", true);
          return;
        }
        const clip = await runOnActiveTab(() => globalThis.__jobPortalAutofill?.extractJobClip());
        if (!clip?.title) {
          setStatus("Could not extract job metadata from this page.", true);
          return;
        }
        const { clippedJobs = [] } = await chrome.storage.local.get("clippedJobs");
        const next = [clip, ...clippedJobs.filter((j) => j.url !== clip.url)].slice(0, 50);
        await chrome.storage.local.set({ clippedJobs: next });
        await renderClippedJobs();
        setStatus(`Clipped "${clip.title}" (${clip.source}).`);
      } catch (err) {
        setStatus(`Clip failed: ${err?.message || "unknown error"}`, true);
      }
    })();
  });

  document.getElementById("btn-export-clips").addEventListener("click", async () => {
    const { clippedJobs = [] } = await chrome.storage.local.get("clippedJobs");
    if (clippedJobs.length === 0) {
      setStatus("No clipped jobs to export.", true);
      return;
    }
    const blob = new Blob([JSON.stringify(clippedJobs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jobportal-clipped-jobs.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Exported ${clippedJobs.length} clipped job${clippedJobs.length === 1 ? "" : "s"}.`);
  });
});
