// On-demand injectable auto-fill & job clipper engine (isolated world).
// React/Vue/Angular safe: uses native prototype value setters and dispatches input/change/blur.

(() => {
  if (globalThis.__jobPortalAutofill) return;

  function setNativeValue(el, value) {
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : el instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor?.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function isFillableElement(el) {
    if (!el || el.disabled || el.readOnly) return false;
    const tag = el.tagName.toLowerCase();
    if (tag === "input") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (["hidden", "submit", "button", "reset", "file", "image", "password"].includes(type)) {
        return false;
      }
    }
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    if (el.getAttribute("aria-hidden") === "true") return false;
    return true;
  }

  function getFieldDescriptor(el) {
    const parts = [];
    if (el.id) {
      parts.push(el.id);
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl?.textContent) parts.push(lbl.textContent);
    }
    const parentLabel = el.closest("label");
    if (parentLabel?.textContent) parts.push(parentLabel.textContent);
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      for (const id of labelledBy.split(/\s+/)) {
        const ref = document.getElementById(id);
        if (ref?.textContent) parts.push(ref.textContent);
      }
    }
    parts.push(
      el.getAttribute("name") || "",
      el.getAttribute("placeholder") || "",
      el.getAttribute("aria-label") || "",
      el.getAttribute("autocomplete") || "",
      el.getAttribute("data-automation-id") || ""
    );
    return parts.join(" ").toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function matchesAny(desc, patterns) {
    return patterns.some((re) => re.test(desc));
  }

  function splitName(fullName) {
    const tokens = (fullName || "").trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return { first: "", last: "" };
    if (tokens.length === 1) return { first: tokens[0], last: "" };
    return { first: tokens[0], last: tokens.slice(1).join(" ") };
  }

  function matchSelectOption(selectEl, targetValue) {
    if (!targetValue) return false;
    const target = String(targetValue).trim().toLowerCase();
    const options = Array.from(selectEl.options).filter((o) => !o.disabled && o.value !== "");
    let best = options.find((o) => o.value.toLowerCase() === target || o.textContent.trim().toLowerCase() === target);
    if (!best) {
      best = options.find(
        (o) => o.textContent.trim().toLowerCase().includes(target) || o.value.toLowerCase().includes(target)
      );
    }
    if (!best) return false;
    setNativeValue(selectEl, best.value);
    return true;
  }

  function checkMatchingRadio(name, targetValue) {
    if (!name || !targetValue) return false;
    const target = String(targetValue).trim().toLowerCase();
    const radios = Array.from(document.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`));
    for (const radio of radios) {
      if (radio.disabled) continue;
      const lbl = radio.closest("label")?.textContent?.toLowerCase() || "";
      const val = (radio.value || "").toLowerCase();
      if (val === target || lbl.includes(target)) {
        radio.checked = true;
        radio.dispatchEvent(new Event("change", { bubbles: true }));
        radio.click();
        return true;
      }
    }
    return false;
  }

  async function highlightElements(elements) {
    const BATCH = 20;
    for (let i = 0; i < elements.length; i += BATCH) {
      const batch = elements.slice(i, i + BATCH);
      await new Promise((resolve) =>
        requestAnimationFrame(() => {
          batch.forEach((el) => {
            el.dataset.jpPrevShadow = el.style.boxShadow || "";
            el.style.boxShadow = "0 0 0 3px #fde047, 0 0 0 5px #0b1220";
            el.style.transition = "box-shadow 180ms ease";
          });
          resolve();
        })
      );
      if (globalThis.scheduler?.yield) {
        await globalThis.scheduler.yield();
      }
    }
    setTimeout(() => {
      elements.forEach((el) => {
        el.style.boxShadow = el.dataset.jpPrevShadow || "";
        delete el.dataset.jpPrevShadow;
      });
    }, 1800);
  }

  function showToast(message, isError = false) {
    const existing = document.getElementById("jp-ext-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "jp-ext-toast";
    toast.setAttribute("role", "status");
    toast.textContent = message;
    Object.assign(toast.style, {
      position: "fixed",
      bottom: "20px",
      right: "20px",
      zIndex: "2147483647",
      maxWidth: "340px",
      padding: "10px 14px",
      borderRadius: "12px",
      border: "2.5px solid #0b1220",
      boxShadow: "4px 4px 0 #0b1220",
      background: isError ? "#fee2e2" : "#fde047",
      color: "#0b1220",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "13px",
      fontWeight: "700",
      lineHeight: "1.35",
    });
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
  }

  async function fillApplication(profile) {
    if (!profile || typeof profile !== "object") {
      return { filledCount: 0, fields: [] };
    }
    const { first, last } = splitName(profile.fullName);
    const rules = [
      { key: "email", value: profile.email, patterns: [/\bemail\b/, /\be-?mail\b/, /seekeremail/] },
      { key: "firstName", value: first, patterns: [/\bfirst\s*name\b/, /\bgiven\s*name\b/, /\bfname\b/] },
      { key: "lastName", value: last, patterns: [/\blast\s*name\b/, /\bfamily\s*name\b/, /\bsurname\b/, /\blname\b/] },
      { key: "fullName", value: profile.fullName, patterns: [/seekername/, /\bfull\s*name\b/, /\byour\s*name\b/, /\bcandidate\s*name\b/, /^name\b/, /\bname\s*\*?$/] },
      { key: "phone", value: profile.phone, patterns: [/seekerphone/, /\bphone\b/, /\bmobile\b/, /\bcontact\s*number\b/, /\btel\b/] },
      { key: "linkedin", value: profile.linkedin, patterns: [/linkedin/] },
      { key: "github", value: profile.github, patterns: [/github/] },
      { key: "portfolio", value: profile.portfolio, patterns: [/portfolio/, /\bpersonal\s*site\b/, /\bwebsite\b/, /\bblog\b/] },
      { key: "notice", value: profile.noticePeriodDays, patterns: [/noticeperiod/, /\bnotice\s*period\b/, /\bnotice\s*\(days\)/, /\bdays\s*notice\b/] },
      { key: "currentCtc", value: profile.currentCtcInr, patterns: [/current\s*ctc/, /current\s*salary/, /present\s*ctc/] },
      { key: "expectedCtc", value: profile.expectedCtcInr, patterns: [/expected\s*ctc/, /expected\s*salary/, /desired\s*salary/] },
      { key: "experience", value: profile.experienceYears, patterns: [/years?\s*of\s*experience/, /\bexperience\s*\(yrs/, /\btotal\s*experience\b/, /^experience\b/] },
      { key: "city", value: profile.city, patterns: [/seekercity/, /\bcurrent\s*city\b/, /\bcity\b/, /\blocation\b/, /\baddress\s*locality\b/] },
      { key: "headline", value: profile.headline, patterns: [/seekerheadline/, /\bheadline\b/, /\bcurrent\s*title\b/, /\bcurrent\s*role\b/] },
      { key: "degree", value: profile.degree, patterns: [/\bdegree\b/, /\beducation\b/, /\bqualification\b/] },
      { key: "skills", value: profile.skills, patterns: [/\bskills\b/, /\btech\s*stack\b/] },
      { key: "coverNote", value: profile.coverNote, patterns: [/cover\s*letter/, /cover\s*note/, /why\s*(do\s*you|this|us)/, /additional\s*info/, /summary/] },
    ];

    const elements = Array.from(document.querySelectorAll("input, textarea, select"));
    const filledEls = [];
    const filledKeys = [];

    for (const el of elements) {
      if (!isFillableElement(el)) continue;
      if (el.type === "checkbox" || el.type === "radio") continue;
      if (el.value && el.value.trim().length > 0 && el.tagName.toLowerCase() !== "select") {
        // Leave already-filled inputs untouched so user edits are never overwritten
        continue;
      }

      const desc = getFieldDescriptor(el);
      if (!desc) continue;

      const rule = rules.find((r) => r.value !== undefined && r.value !== null && String(r.value).trim() !== "" && matchesAny(desc, r.patterns));
      if (!rule) continue;

      if (el.tagName.toLowerCase() === "select") {
        if (matchSelectOption(el, rule.value)) {
          filledEls.push(el);
          filledKeys.push(rule.key);
        }
      } else {
        setNativeValue(el, String(rule.value));
        filledEls.push(el);
        filledKeys.push(rule.key);
      }
    }

    if (filledEls.length > 0) {
      await highlightElements(filledEls);
      showToast(`Filled ${filledEls.length} application field${filledEls.length === 1 ? "" : "s"}. Review before submitting!`);
    } else {
      showToast("No empty matching application fields found on this page.", true);
    }
    return { filledCount: filledEls.length, fields: filledKeys };
  }

  async function fillJobPost(jobDraft) {
    if (!jobDraft || typeof jobDraft !== "object") {
      return { filledCount: 0, fields: [] };
    }

    // Handle radio buttons for Free vs Paid tier when present on /employer/jobs/new
    const elements = Array.from(document.querySelectorAll("input, textarea, select"));
    const filledEls = [];
    const filledKeys = [];

    const rules = [
      { key: "title", value: jobDraft.title, patterns: [/job-title/, /ed-title/, /\brole\s*title\b/, /\bjob\s*title\b/, /^title\b/] },
      { key: "employmentType", value: jobDraft.employmentType, patterns: [/job-type/, /ed-type/, /\bemployment\s*type\b/, /\bjob\s*type\b/] },
      { key: "workMode", value: jobDraft.workMode, patterns: [/job-mode/, /ed-mode/, /\bwork\s*mode\b/, /\bworkplace\s*type\b/] },
      { key: "cities", value: jobDraft.cities, patterns: [/job-cities/, /ed-cities/, /\bcities\b/, /\blocations?\b/, /\bcity\b/] },
      { key: "salaryMin", value: jobDraft.salaryMin, patterns: [/sal-min/, /ed-smin/, /\bsalary.*min\b/, /\bmin.*salary\b/, /\bstipend.*min\b/] },
      { key: "salaryMax", value: jobDraft.salaryMax, patterns: [/sal-max/, /ed-smax/, /\bsalary.*max\b/, /\bmax.*salary\b/, /\bstipend.*max\b/] },
      { key: "salaryPeriod", value: jobDraft.salaryPeriod, patterns: [/sal-period/, /ed-sper/, /\bsalary.*period\b/, /^period\b/] },
      { key: "experienceMin", value: jobDraft.experienceMin, patterns: [/exp-min/, /ed-emin/, /\bexperience\s*min\b/, /\bmin.*exp\b/] },
      { key: "experienceMax", value: jobDraft.experienceMax, patterns: [/exp-max/, /ed-emax/, /\bexperience\s*max\b/, /\bmax.*exp\b/] },
      { key: "noticePeriodMaxDays", value: jobDraft.noticePeriodMaxDays, patterns: [/notice-max/, /ed-notice/, /\bmax\s*notice\b/, /\bnotice\s*period\b/] },
      { key: "category", value: jobDraft.category, patterns: [/job-category/, /ed-cat/, /\bcategory\b/, /\bdepartment\b/] },
      { key: "skills", value: jobDraft.skills, patterns: [/job-skills/, /ed-skills/, /\bskills\b/] },
      { key: "descriptionHtml", value: jobDraft.descriptionHtml, patterns: [/job-desc/, /ed-desc/, /\bdescription\b/, /\bjob\s*description\b/, /\bdetails\b/] },
      { key: "screeningQ1", value: jobDraft.screeningQ1, patterns: [/screening\s*question\s*1/, /job-sq1/, /question\s*1\b/] },
    ];

    for (const el of elements) {
      if (!isFillableElement(el)) continue;
      if (el.type === "checkbox" || el.type === "radio") continue;
      const desc = getFieldDescriptor(el);
      if (!desc) continue;

      const rule = rules.find(
        (r) => r.value !== undefined && r.value !== null && String(r.value).trim() !== "" && matchesAny(desc, r.patterns)
      );
      if (!rule) continue;

      if (el.tagName.toLowerCase() === "select") {
        if (matchSelectOption(el, rule.value)) {
          filledEls.push(el);
          filledKeys.push(rule.key);
        }
      } else {
        setNativeValue(el, String(rule.value));
        filledEls.push(el);
        filledKeys.push(rule.key);
      }
    }

    if (jobDraft.workMode && filledKeys.indexOf("workMode") === -1) {
      if (checkMatchingRadio("workMode", jobDraft.workMode)) {
        filledKeys.push("workMode");
      }
    }

    if (filledEls.length > 0) {
      await highlightElements(filledEls);
      showToast(`Filled ${filledEls.length} job post field${filledEls.length === 1 ? "" : "s"}. Check tier/cities before publishing!`);
    } else {
      showToast("No job post form fields detected on this page.", true);
    }
    return { filledCount: filledEls.length, fields: filledKeys };
  }

  function extractJobClip() {
    const url = window.location.href;
    let title = "";
    let company = "";
    let location = "";
    let salary = "";
    let source = "webpage";

    const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
    for (const script of scripts) {
      try {
        const parsed = JSON.parse(script.textContent || "");
        const nodes = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.["@graph"]) ? parsed["@graph"] : [parsed];
        const jp = nodes.find((n) => n && (n["@type"] === "JobPosting" || (Array.isArray(n["@type"]) && n["@type"].includes("JobPosting"))));
        if (jp) {
          title = String(jp.title || "").trim();
          company = String(jp.hiringOrganization?.name || "").trim();
          const jl = Array.isArray(jp.jobLocation) ? jp.jobLocation[0] : jp.jobLocation;
          const addr = jl?.address || {};
          location = [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean).join(", ");
          const salVal = jp.baseSalary?.value;
          if (salVal) {
            const cur = jp.baseSalary.currency || "INR";
            const min = salVal.minValue ?? salVal.value ?? "";
            const max = salVal.maxValue ?? "";
            salary = min ? `${cur} ${min}${max ? ` - ${max}` : ""}` : "";
          }
          source = "schema.org";
          break;
        }
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }

    if (!title) {
      title =
        document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() ||
        document.querySelector("h1")?.textContent?.trim() ||
        document.title.trim();
    }
    if (!company) {
      company =
        document.querySelector('meta[property="og:site_name"]')?.getAttribute("content")?.trim() ||
        window.location.hostname.replace(/^www\./, "");
    }

    return {
      title: title.slice(0, 140),
      company: company.slice(0, 100),
      location: location.slice(0, 100),
      salary: salary.slice(0, 80),
      url,
      source,
      clippedAt: new Date().toISOString(),
    };
  }

  globalThis.__jobPortalAutofill = { fillApplication, fillJobPost, extractJobClip, showToast };
})();
