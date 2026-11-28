(function () {
  const STORAGE_LOCAL_RESUMES = "rb_local_resumes_v1";

  let state = structuredClone(window.DEFAULT_RESUME_DATA);
  let resumeList = [];
  let autosaveTimer = null;

  // Elements
  const resumeSelector = document.getElementById("resumeSelector");
  const syncStatus = document.getElementById("syncStatus");
  const resumeSheet = document.getElementById("resumeSheet");
  const toastEl = document.getElementById("toast");

  function getApiBaseUrl() {
    return (window.RESUME_BUILDER_CONFIG?.API_BASE_URL || "").trim().replace(/\/+$/, "");
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add("hidden"), 2800);
  }

  function setStatus(mode, text) {
    syncStatus.className = `status-pill status-${mode}`;
    syncStatus.textContent = text;
  }

  function uid(prefix) {
    return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeUrl(url) {
    const trimmed = String(url || "").trim();
    if (!trimmed) return "";
    if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  }

  function displayUrl(url) {
    return String(url || "")
      .trim()
      .replace(/^https?:\/\/(www\.)?/i, "")
      .replace(/\/$/, "");
  }

  // Convert plain text URLs inside descriptions into clickable links
  function linkifyText(text) {
    const escaped = escapeHtml(text);
    return escaped.replace(
      /(https?:\/\/[^\s<]+)/g,
      (m) => `<a class="r-link" href="${m}" target="_blank" rel="noopener">${m}</a>`
    );
  }

  // =========================================================
  // API & Storage Layer (DynamoDB via API Gateway, or localStorage fallback)
  // =========================================================
  async function apiRequest(path, options = {}) {
    const base = getApiBaseUrl();
    if (!base) throw new Error("NO_API");
    const res = await fetch(`${base}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function getLocalMap() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_LOCAL_RESUMES) || "{}");
    } catch {
      return {};
    }
  }

  function saveLocalMap(map) {
    localStorage.setItem(STORAGE_LOCAL_RESUMES, JSON.stringify(map));
  }

  async function loadResumeList() {
    const base = getApiBaseUrl();
    if (!base) {
      setStatus("local", "Local Mode");
      const map = getLocalMap();
      if (!Object.keys(map).length) {
        map[state.resumeId] = state;
        saveLocalMap(map);
      }
      resumeList = Object.values(map).map((r) => ({
        resumeId: r.resumeId,
        title: r.title || r.personal?.fullName || "Untitled",
      }));
      renderSelector();
      return;
    }

    try {
      setStatus("saving", "Connecting...");
      const data = await apiRequest("/resumes");
      resumeList = data.resumes || [];
      setStatus("cloud", "DynamoDB Connected");
      renderSelector();
      if (resumeList.length > 0) {
        await loadResumeById(resumeList[0].resumeId);
      }
    } catch (err) {
      console.error(err);
      setStatus("local", "API Error (Local)");
      showToast(`API connection failed: ${err.message}`);
    }
  }

  async function loadResumeById(resumeId) {
    if (!resumeId) return;
    const base = getApiBaseUrl();
    if (!base) {
      const map = getLocalMap();
      if (map[resumeId]) {
        state = structuredClone(map[resumeId]);
        syncFormFromState();
        renderPreview();
      }
      return;
    }

    try {
      setStatus("saving", "Loading...");
      const data = await apiRequest(`/resumes/${encodeURIComponent(resumeId)}`);
      if (data.resume) {
        state = data.resume;
        syncFormFromState();
        renderPreview();
      }
      setStatus("cloud", "DynamoDB Connected");
    } catch (err) {
      showToast(`Failed to load resume: ${err.message}`);
      setStatus("local", "API Error");
    }
  }

  async function saveCurrentResume(silent = false) {
    if (!state.resumeId) {
      state.resumeId = uid("res");
    }
    const base = getApiBaseUrl();

    if (!base) {
      const map = getLocalMap();
      map[state.resumeId] = structuredClone(state);
      saveLocalMap(map);
      resumeList = Object.values(map).map((r) => ({
        resumeId: r.resumeId,
        title: r.title || r.personal?.fullName || "Untitled",
      }));
      renderSelector();
      setStatus("local", "Saved Locally");
      if (!silent) showToast("Saved locally! Add API Gateway URL to sync to DynamoDB.");
      return;
    }

    try {
      setStatus("saving", "Saving to DB...");
      const data = await apiRequest(`/resumes/${encodeURIComponent(state.resumeId)}`, {
        method: "PUT",
        body: JSON.stringify(state),
      });
      if (data.resume) state = data.resume;
      const idx = resumeList.findIndex((r) => r.resumeId === state.resumeId);
      const summaryItem = {
        resumeId: state.resumeId,
        title: state.title || state.personal?.fullName || "Untitled",
      };
      if (idx >= 0) resumeList[idx] = summaryItem;
      else resumeList.unshift(summaryItem);
      renderSelector();
      setStatus("cloud", "Saved to DynamoDB");
      if (!silent) showToast("All resume details saved to DynamoDB!");
    } catch (err) {
      setStatus("local", "Save Failed");
      showToast(`Save failed: ${err.message}`);
    }
  }

  async function deleteCurrentResume() {
    if (!state.resumeId) return;
    if (!confirm(`Delete "${state.title || state.resumeId}"?`)) return;

    const base = getApiBaseUrl();
    if (!base) {
      const map = getLocalMap();
      delete map[state.resumeId];
      saveLocalMap(map);
    } else {
      try {
        await apiRequest(`/resumes/${encodeURIComponent(state.resumeId)}`, {
          method: "DELETE",
        });
      } catch (err) {
        showToast(`Delete failed: ${err.message}`);
        return;
      }
    }

    showToast("Resume deleted");
    state = structuredClone(window.EMPTY_RESUME_DATA);
    state.resumeId = uid("res");
    await loadResumeList();
    syncFormFromState();
    renderPreview();
  }

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => saveCurrentResume(true), 1200);
  }

  function renderSelector() {
    resumeSelector.innerHTML = "";
    if (!resumeList.length) {
      const opt = document.createElement("option");
      opt.value = state.resumeId || "";
      opt.textContent = state.title || "Current Resume";
      resumeSelector.appendChild(opt);
      return;
    }
    resumeList.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item.resumeId;
      opt.textContent = item.title || item.personal?.fullName || item.resumeId;
      if (item.resumeId === state.resumeId) opt.selected = true;
      resumeSelector.appendChild(opt);
    });
  }

  // =========================================================
  // Form Binding & Dynamic Repeaters
  // =========================================================
  const scalarBindings = [
    ["resumeTitle", () => state.title, (v) => (state.title = v)],
    ["fullName", () => state.personal.fullName, (v) => (state.personal.fullName = v)],
    ["credential", () => state.personal.credential, (v) => (state.personal.credential = v)],
    ["jobTitle", () => state.personal.jobTitle, (v) => (state.personal.jobTitle = v)],
    ["email", () => state.personal.email, (v) => (state.personal.email = v)],
    ["phone", () => state.personal.phone, (v) => (state.personal.phone = v)],
    ["dob", () => state.personal.dob, (v) => (state.personal.dob = v)],
    ["location", () => state.personal.location, (v) => (state.personal.location = v)],
    ["linkedinUrl", () => state.personal.linkedinUrl, (v) => (state.personal.linkedinUrl = v)],
    ["githubUrl", () => state.personal.githubUrl, (v) => (state.personal.githubUrl = v)],
    ["portfolioUrl", () => state.personal.portfolioUrl, (v) => (state.personal.portfolioUrl = v)],
    ["summary", () => state.summary, (v) => (state.summary = v)],
  ];

  scalarBindings.forEach(([id, , setter]) => {
    const el = document.getElementById(id);
    el.addEventListener("input", (e) => {
      setter(e.target.value);
      renderPreview();
      scheduleAutosave();
    });
  });

  function renderRepeater(section, containerId, fields, itemTitleFn) {
    const container = document.getElementById(containerId);
    container.innerHTML = "";
    const list = state[section] || [];

    list.forEach((item, index) => {
      const card = document.createElement("div");
      card.className = "repeater-item";

      const top = document.createElement("div");
      top.className = "repeater-item-top";
      top.innerHTML = `<span class="repeater-item-title">${escapeHtml(itemTitleFn(item, index))}</span>`;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-remove";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        state[section].splice(index, 1);
        renderAllRepeaters();
        renderPreview();
        scheduleAutosave();
      });
      top.appendChild(removeBtn);
      card.appendChild(top);

      const grid = document.createElement("div");
      grid.className = "field-grid";

      fields.forEach((f) => {
        const label = document.createElement("label");
        label.className = `field${f.full ? " full" : ""}`;
        label.innerHTML = `<span>${f.label}</span>`;
        const input = document.createElement(f.type === "textarea" ? "textarea" : "input");
        if (f.type === "textarea") input.rows = f.rows || 3;
        else input.type = f.type || "text";
        input.placeholder = f.placeholder || "";
        input.value = item[f.key] || "";
        input.addEventListener("input", (e) => {
          item[f.key] = e.target.value;
          top.querySelector(".repeater-item-title").textContent = itemTitleFn(item, index);
          renderPreview();
          scheduleAutosave();
        });
        label.appendChild(input);
        grid.appendChild(label);
      });

      card.appendChild(grid);
      container.appendChild(card);
    });
  }

  function renderAllRepeaters() {
    renderRepeater(
      "skills",
      "skillsList",
      [
        { key: "category", label: "Category (optional)", placeholder: "Cloud & AWS" },
        { key: "items", label: "Skills (separated by |)", placeholder: "Lambda | API Gateway | DynamoDB", full: true },
      ],
      (item, i) => item.category || `Skill Row #${i + 1}`
    );

    renderRepeater(
      "experience",
      "experienceList",
      [
        { key: "role", label: "Role / Title", placeholder: "E-commerce Associate" },
        { key: "company", label: "Company", placeholder: "Giordano Saudi Arabia" },
        { key: "startDate", label: "Start Date", placeholder: "April 2024" },
        { key: "endDate", label: "End Date", placeholder: "Present" },
        { key: "location", label: "Location", placeholder: "Jeddah, Saudi Arabia", full: true },
        { key: "description", label: "Description", type: "textarea", rows: 4, full: true },
      ],
      (item, i) => item.role || `Experience #${i + 1}`
    );

    renderRepeater(
      "projects",
      "projectsList",
      [
        { key: "title", label: "Project Title", placeholder: "Serverless Resume Builder", full: true },
        { key: "startDate", label: "Start Date", placeholder: "2026-05-01" },
        { key: "endDate", label: "End Date", placeholder: "2026-07-15" },
        { key: "githubUrl", label: "GitHub Link (clickable in PDF)", type: "url", placeholder: "https://github.com/user/repo", full: true },
        { key: "liveUrl", label: "Live / Demo Link (optional)", type: "url", placeholder: "https://demo.example.com", full: true },
        { key: "description", label: "Description", type: "textarea", rows: 3, full: true },
      ],
      (item, i) => item.title || `Project #${i + 1}`
    );

    renderRepeater(
      "education",
      "educationList",
      [
        { key: "degree", label: "Degree", placeholder: "BTECH" },
        { key: "year", label: "Year", placeholder: "2023" },
        { key: "institution", label: "Institution", placeholder: "University Name", full: true },
        { key: "field", label: "Field of Study", placeholder: "Information Technology" },
        { key: "location", label: "Location", placeholder: "Chennai, India" },
      ],
      (item, i) => item.degree || `Education #${i + 1}`
    );

    renderRepeater(
      "certifications",
      "certificationsList",
      [
        { key: "name", label: "Certification Name", placeholder: "Google IT Support" },
        { key: "issuer", label: "Issuer", placeholder: "Google" },
      ],
      (item, i) => item.name || `Certification #${i + 1}`
    );

    renderRepeater(
      "languages",
      "languagesList",
      [
        { key: "name", label: "Language", placeholder: "English" },
        { key: "level", label: "Proficiency (optional)", placeholder: "Native / Basic" },
      ],
      (item, i) => item.name || `Language #${i + 1}`
    );

    renderRepeater(
      "awards",
      "awardsList",
      [{ key: "text", label: "Award / Achievement", placeholder: "First Place - CodeFest 2022", full: true }],
      (item, i) => item.text || `Award #${i + 1}`
    );
  }

  function syncFormFromState() {
    scalarBindings.forEach(([id, getter]) => {
      document.getElementById(id).value = getter() || "";
    });
    renderAllRepeaters();
    renderSelector();
  }

  // Add buttons
  document.querySelectorAll("[data-add]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const section = btn.getAttribute("data-add");
      const templates = {
        skills: { id: uid("sk"), category: "", items: "" },
        experience: { id: uid("exp"), role: "", company: "", startDate: "", endDate: "", location: "", description: "" },
        projects: { id: uid("proj"), title: "", startDate: "", endDate: "", description: "", githubUrl: "", liveUrl: "" },
        education: { id: uid("edu"), degree: "", institution: "", field: "", year: "", location: "" },
        certifications: { id: uid("cert"), name: "", issuer: "" },
        languages: { id: uid("lang"), name: "", level: "" },
        awards: { id: uid("awd"), text: "" },
      };
      state[section] = state[section] || [];
      state[section].push(templates[section]);
      renderAllRepeaters();
      renderPreview();
      scheduleAutosave();
    });
  });

  // =========================================================
  // Live Resume Sheet Renderer (Matches resume.pdf)
  // =========================================================
  function sectionHeading(title) {
    return `<h2 class="r-section-title"><span class="r-section-bar"></span>${escapeHtml(title)}</h2>`;
  }

  function renderPreview() {
    const p = state.personal || {};
    const nameLine = [p.fullName, p.credential].filter(Boolean).map(escapeHtml).join(" | ");

    const contactLine1Parts = [];
    if (p.email) {
      contactLine1Parts.push(`<a class="r-link" href="mailto:${escapeHtml(p.email)}">${escapeHtml(p.email)}</a>`);
    }
    if (p.phone) contactLine1Parts.push(escapeHtml(p.phone));
    if (p.dob) contactLine1Parts.push(`DOB - ${escapeHtml(p.dob)}`);
    if (p.location) contactLine1Parts.push(`Current Location: ${escapeHtml(p.location)}`);

    const contactLine2Parts = [];
    if (p.linkedinUrl) {
      const href = normalizeUrl(p.linkedinUrl);
      contactLine2Parts.push(`<a class="r-link" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(displayUrl(href))}</a>`);
    }
    if (p.githubUrl) {
      const href = normalizeUrl(p.githubUrl);
      contactLine2Parts.push(`<a class="r-link" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(displayUrl(href))}</a>`);
    }
    if (p.portfolioUrl) {
      const href = normalizeUrl(p.portfolioUrl);
      contactLine2Parts.push(`<a class="r-link" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(displayUrl(href))}</a>`);
    }

    let html = `
      <header class="r-header">
        <h1 class="r-name">${nameLine || "YOUR NAME"}</h1>
        ${p.jobTitle ? `<div class="r-job-title">${escapeHtml(p.jobTitle)}</div>` : ""}
        ${contactLine1Parts.length ? `<div class="r-contact-line">${contactLine1Parts.join('<span class="r-sep">|</span>')}</div>` : ""}
        ${contactLine2Parts.length ? `<div class="r-contact-line">${contactLine2Parts.join('<span class="r-sep">|</span>')}</div>` : ""}
      </header>
    `;

    if (state.summary && state.summary.trim()) {
      html += `
        <section class="r-section">
          ${sectionHeading("PROFESSIONAL SUMMARY")}
          <p class="r-summary">${linkifyText(state.summary)}</p>
        </section>
      `;
    }

    if (state.skills?.length) {
      const rows = state.skills
        .filter((s) => s.category || s.items)
        .map((s) => {
          const cat = s.category ? `<span class="r-skill-cat">${escapeHtml(s.category)}:</span> ` : "";
          return `<div class="r-skill-row">${cat}${escapeHtml(s.items)}</div>`;
        })
        .join("");
      if (rows) {
        html += `<section class="r-section">${sectionHeading("SKILLS")}<div class="r-skills-list">${rows}</div></section>`;
      }
    }

    if (state.education?.length) {
      const entries = state.education
        .map((edu) => `
          <article class="r-entry">
            <div class="r-entry-header">
              <div>
                <div class="r-entry-title">${escapeHtml(edu.degree)}</div>
                ${edu.institution ? `<div class="r-entry-sub">${escapeHtml(edu.institution)}</div>` : ""}
                ${edu.field ? `<div class="r-entry-sub-italic">${escapeHtml(edu.field)}</div>` : ""}
              </div>
              <div class="r-entry-meta">
                ${edu.year ? `<div>${escapeHtml(edu.year)}</div>` : ""}
                ${edu.location ? `<div>${escapeHtml(edu.location)}</div>` : ""}
              </div>
            </div>
          </article>
        `)
        .join("");
      html += `<section class="r-section">${sectionHeading("EDUCATION")}${entries}</section>`;
    }

    if (state.experience?.length) {
      const entries = state.experience
        .map((exp) => {
          const dateRange = [exp.startDate, exp.endDate].filter(Boolean).join(" - ");
          return `
            <article class="r-entry">
              <div class="r-entry-header">
                <div>
                  <div class="r-entry-title">${escapeHtml(exp.role)}</div>
                  ${exp.company ? `<div class="r-entry-sub">${escapeHtml(exp.company)}</div>` : ""}
                </div>
                <div class="r-entry-meta">
                  ${dateRange ? `<div>${escapeHtml(dateRange)}</div>` : ""}
                  ${exp.location ? `<div>${escapeHtml(exp.location)}</div>` : ""}
                </div>
              </div>
              ${exp.description ? `<p class="r-entry-desc">${linkifyText(exp.description)}</p>` : ""}
            </article>
          `;
        })
        .join("");
      html += `<section class="r-section">${sectionHeading("EXPERIENCE")}${entries}</section>`;
    }

    if (state.projects?.length) {
      const entries = state.projects
        .map((proj) => {
          const dateRange = [proj.startDate, proj.endDate].filter(Boolean).join(" - ");
          const links = [];
          if (proj.githubUrl) {
            const href = normalizeUrl(proj.githubUrl);
            links.push(
              `<span>Github link - <a class="r-link" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(href)}</a></span>`
            );
          }
          if (proj.liveUrl) {
            const href = normalizeUrl(proj.liveUrl);
            links.push(
              `<span>Live link - <a class="r-link" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(href)}</a></span>`
            );
          }
          return `
            <article class="r-entry">
              <div class="r-entry-header">
                <div class="r-entry-title">${escapeHtml(proj.title)}</div>
                ${dateRange ? `<div class="r-entry-meta">${escapeHtml(dateRange)}</div>` : ""}
              </div>
              ${proj.description ? `<p class="r-entry-desc">${linkifyText(proj.description)}</p>` : ""}
              ${links.length ? `<div class="r-project-links">${links.join("")}</div>` : ""}
            </article>
          `;
        })
        .join("");
      html += `<section class="r-section">${sectionHeading("PROJECTS")}${entries}</section>`;
    }

    if (state.certifications?.length) {
      const cards = state.certifications
        .filter((c) => c.name || c.issuer)
        .map((c) => `
          <div class="r-cert-card">
            <div class="r-cert-name">${escapeHtml(c.name)}</div>
            ${c.issuer ? `<div class="r-cert-issuer">${escapeHtml(c.issuer)}</div>` : ""}
          </div>
        `)
        .join("");
      if (cards) {
        html += `<section class="r-section">${sectionHeading("CERTIFICATIONS")}<div class="r-cards-row">${cards}</div></section>`;
      }
    }

    if (state.languages?.length) {
      const pills = state.languages
        .filter((l) => l.name)
        .map((l) => {
          const text = l.level ? `${l.name} (${l.level})` : l.name;
          return `<span class="r-lang-pill">${escapeHtml(text)}</span>`;
        })
        .join("");
      if (pills) {
        html += `<section class="r-section">${sectionHeading("LANGUAGES")}<div class="r-cards-row">${pills}</div></section>`;
      }
    }

    if (state.awards?.length) {
      const items = state.awards
        .filter((a) => a.text)
        .map((a) => `<li>${escapeHtml(a.text)}</li>`)
        .join("");
      if (items) {
        html += `<section class="r-section">${sectionHeading("AWARDS")}<ul class="r-awards-list">${items}</ul></section>`;
      }
    }

    resumeSheet.innerHTML = html;
  }

  // =========================================================
  // Topbar & Modal Actions
  // =========================================================
  resumeSelector.addEventListener("change", (e) => {
    loadResumeById(e.target.value);
  });

  document.getElementById("newResumeBtn").addEventListener("click", () => {
    state = structuredClone(window.EMPTY_RESUME_DATA);
    state.resumeId = uid("res");
    syncFormFromState();
    renderPreview();
    showToast("Started a new blank resume");
  });

  document.getElementById("loadTemplateBtn").addEventListener("click", () => {
    state = structuredClone(window.DEFAULT_RESUME_DATA);
    state.resumeId = uid("res");
    syncFormFromState();
    renderPreview();
    showToast("Loaded sample resume template");
  });

  document.getElementById("saveDbBtn").addEventListener("click", () => saveCurrentResume(false));
  document.getElementById("deleteResumeBtn").addEventListener("click", deleteCurrentResume);

  document.getElementById("downloadPdfBtn").addEventListener("click", () => {
    const prevTitle = document.title;
    const cleanName = (state.personal?.fullName || "Resume").replace(/[^a-z0-9]+/gi, "_");
    document.title = `${cleanName}_Resume`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  });

  // Boot
  syncFormFromState();
  renderPreview();
  loadResumeList();
})();
