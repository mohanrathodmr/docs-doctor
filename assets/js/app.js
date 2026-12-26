/* DocsDoctor app — UI wiring for the eight modules.
 * Analysis logic lives in analyzer.js, persistence in store.js,
 * charts in charts.js, helpers in utils.js. No CDN, no network calls. */
(function () {
  "use strict";

  var U = window.DDUtils;
  var A = window.DDAnalyzer;
  var Store = window.DDStore;
  var esc = U.escapeHtml;

  var state = Store.load();
  var current = null; /* { name, text, result } */

  var VIEWS = {
    dashboard: ["Dashboard", "Documentation health at a glance"],
    analyzer: ["README Analyzer", "Transparent structure scoring — every point explained"],
    links: ["Link & Format Checker", "Malformed links, localhost URLs, heading jumps, alt text"],
    readability: ["Readability Stats", "Word count, sentence length and an honest Flesch estimate"],
    fixer: ["Fix Generator", "Keep your sections, template the gaps, download the result"],
    samples: ["Samples", "A good README vs a weak README, scored side by side"],
    history: ["History & Reports", "Saved analyses and exportable reports"],
    settings: ["Settings", "Thresholds, autosave and the scoring formula"]
  };
  var VIEW_ORDER = Object.keys(VIEWS);

  function $(id) { return document.getElementById(id); }

  var toastTimer = null;
  function toast(message) {
    var el = $("toast");
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3400);
  }

  /* ---------- navigation (mouse, touch and Alt+1…8 keyboard) ---------- */
  function showView(name) {
    if (!VIEWS[name]) name = "dashboard";
    document.querySelectorAll(".view").forEach(function (v) {
      v.classList.toggle("is-active", v.id === "view-" + name);
    });
    document.querySelectorAll(".nav-item").forEach(function (item) {
      var active = item.dataset.view === name;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    $("viewTitle").textContent = VIEWS[name][0];
    $("viewSubtitle").textContent = VIEWS[name][1];
    closeSidebar();
    if (name === "dashboard") renderDashboard();
    if (name === "history") renderHistory();
    if (name === "samples") renderSamples();
  }

  function closeSidebar() {
    $("sidebar").classList.remove("is-open");
    $("scrim").hidden = true;
    $("menuBtn").setAttribute("aria-expanded", "false");
  }

  document.querySelectorAll(".nav-item").forEach(function (item) {
    item.addEventListener("click", function () { showView(item.dataset.view); });
  });
  document.querySelectorAll("[data-goto]").forEach(function (btn) {
    btn.addEventListener("click", function () { showView(btn.dataset.goto); });
  });
  $("menuBtn").addEventListener("click", function () {
    var open = $("sidebar").classList.toggle("is-open");
    $("scrim").hidden = !open;
    $("menuBtn").setAttribute("aria-expanded", String(open));
  });
  $("scrim").addEventListener("click", closeSidebar);
  document.addEventListener("keydown", function (event) {
    if (event.altKey && /^[1-8]$/.test(event.key)) {
      event.preventDefault();
      showView(VIEW_ORDER[Number(event.key) - 1]);
    }
    if (event.key === "Escape") closeSidebar();
  });

  /* ---------- shared rendering helpers ---------- */
  function statCard(label, value, sub, color) {
    return '<div class="stat-card"><div class="stat-label"><i style="background:' + color +
      '"></i>' + esc(label) + '</div><div class="stat-value">' + esc(value) +
      '</div><div class="stat-sub">' + esc(sub) + "</div></div>";
  }

  function scorePill(score) {
    var cls = score >= 75 ? "pill--pass" : score >= 50 ? "pill--warn" : "pill--fail";
    return '<span class="pill ' + cls + '">' + esc(score) + " / 100</span>";
  }

  function renderBadges() {
    $("badgeScore").textContent = current ? String(current.result.score) : "—";
    $("badgeIssues").textContent = current
      ? String(current.result.errorCount + current.result.warnCount) : "0";
    $("badgeHistory").textContent = String(state.history.length);
    $("currentDocChip").textContent = current
      ? current.name + " · " + current.result.score + "/100"
      : "No document loaded";
  }

  /* ---------- 1. dashboard ---------- */
  function renderDashboard() {
    var history = state.history;
    var avg = history.length
      ? Math.round(history.reduce(function (s, h) { return s + h.score; }, 0) / history.length)
      : 0;
    var best = history.length ? Math.max.apply(null, history.map(function (h) { return h.score; })) : 0;
    var passing = history.filter(function (h) { return h.score >= state.settings.passScore; }).length;

    $("statGrid").innerHTML =
      statCard("Docs analyzed", history.length, "Saved in this browser", "#14120e") +
      statCard("Average score", history.length ? avg : "—", "Across saved analyses", "#14120e") +
      statCard("Best score", history.length ? best : "—", "Highest README score", "#8a7f6a") +
      statCard("Passing (" + state.settings.passScore + "+)", passing,
        history.length ? "of " + history.length + " analyses" : "Analyze a README to start", "#c8102e") +
      statCard("Current document", current ? current.result.score : "—",
        current ? current.name + " · " + current.result.grade : "None loaded yet", "#8a7f6a");

    var recent = history.slice(0, 10).reverse();
    window.DDCharts.renderBars($("scoreChart"), recent.map(function (h) {
      return { label: U.formatDate(h.when), value: h.score, max: 100 };
    }));
    $("scoreChartSummary").textContent = history.length
      ? "Average " + avg + "/100 across " + history.length + " saved analyses. " +
        "Ink for 75 and over, taupe 50–74, red pencil below 50."
      : "Analyze a README and its score will appear here.";

    $("recentRows").innerHTML = history.slice(0, 6).map(function (h) {
      return "<tr><td class='cell-strong'>" + esc(h.name) + "</td><td>" + scorePill(h.score) +
        "</td><td>" + esc(h.grade) + "</td><td>" + esc(h.errorCount + h.warnCount) +
        " (" + esc(h.errorCount) + " errors)</td><td>" + esc(U.formatDateTime(h.when)) + "</td></tr>";
    }).join("");
    $("recentEmpty").hidden = history.length > 0;
    renderBadges();
  }

  /* ---------- 2. analyzer ---------- */
  function setDocument(name, text, analyzeNow) {
    $("docName").value = name;
    $("docInput").value = text;
    updateCharCount();
    if (analyzeNow) runAnalysis(true);
  }

  function updateCharCount() {
    var text = $("docInput").value;
    var words = (text.match(/\S+/g) || []).length;
    $("charCount").textContent = text.length.toLocaleString() + " characters · " +
      words.toLocaleString() + " words";
  }

  var saveDraft = U.debounce(function () {
    state.draft = { name: $("docName").value.trim() || "README.md", text: $("docInput").value };
    Store.save(state);
  }, 400);

  $("docInput").addEventListener("input", function () {
    updateCharCount();
    saveDraft();
  });
  $("docName").addEventListener("input", saveDraft);

  $("docFile").addEventListener("change", function (event) {
    var file = event.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showAnalyzeError("That file is larger than 2 MB. READMEs are text — please pick a smaller .md/.txt file.");
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      setDocument(file.name, String(reader.result || ""), true);
      toast("Loaded " + file.name + " — analysis complete.");
    };
    reader.onerror = function () { showAnalyzeError("Could not read that file in the browser."); };
    reader.readAsText(file);
    event.target.value = "";
  });

  $("clearDoc").addEventListener("click", function () {
    setDocument("README.md", "", false);
    current = null;
    $("scorePanel").hidden = true;
    renderAll();
    toast("Document cleared.");
  });

  function showAnalyzeError(message) {
    var el = $("analyzeError");
    el.textContent = message;
    el.hidden = !message;
  }

  $("analyzeBtn").addEventListener("click", function () { runAnalysis(true); });

  function runAnalysis(saveToHistory) {
    var text = $("docInput").value;
    var name = $("docName").value.trim() || "README.md";
    if (!text.trim()) {
      showAnalyzeError("Paste some markdown first, upload a file, or load a sample from the Samples module.");
      return;
    }
    showAnalyzeError("");
    var result = A.analyze(text, { maxLineLength: state.settings.maxLineLength });
    current = { name: name, text: text, result: result };
    state.draft = { name: name, text: text };

    if (saveToHistory && state.settings.autosaveHistory) {
      Store.addHistory(state, {
        id: U.uid("analysis"),
        name: name,
        score: result.score,
        grade: result.grade,
        errorCount: result.errorCount,
        warnCount: result.warnCount,
        wordCount: result.readability.wordCount,
        when: new Date().toISOString(),
        checks: result.checks.map(function (c) {
          return { id: c.id, label: c.label, status: c.status, points: c.points, max: c.max };
        })
      });
    }
    Store.save(state);
    renderAll();
  }

  function renderScore() {
    var panel = $("scorePanel");
    if (!current) { panel.hidden = true; return; }
    panel.hidden = false;
    var r = current.result;
    $("scoreValue").textContent = r.score;
    var ring = $("scoreRing");
    ring.className = "score-ring " + (r.score >= 90 ? "score-ring--good"
      : r.score >= 70 ? "score-ring--ok" : r.score >= 45 ? "score-ring--warn" : "score-ring--bad");
    ring.setAttribute("aria-label", "README score " + r.score + " out of 100, grade " + r.grade);
    ring.style.animation = "none"; void ring.offsetWidth; ring.style.animation = ""; /* stamp lands last, each time */
    $("scoreGrade").textContent = r.grade + " — " + current.name;
    var failed = r.checks.filter(function (c) { return c.status === "fail"; });
    var warned = r.checks.filter(function (c) { return c.status === "warn"; });
    $("scoreSummary").textContent =
      r.checks.filter(function (c) { return c.status === "pass"; }).length + " of 10 checks pass" +
      (warned.length ? ", " + warned.length + " warning(s)" : "") +
      (failed.length ? ", missing: " + failed.map(function (c) { return c.label; }).join(", ") + "." : ".") +
      " Plus " + r.errorCount + " link/format error(s) and " + r.warnCount + " warning(s).";

    $("checkRows").innerHTML = r.checks.map(function (c) {
      return "<tr><td class='cell-strong'>" + esc(c.label) + "</td>" +
        "<td><span class='pill pill--" + c.status + "'>" +
          (c.status === "pass" ? "Pass" : c.status === "warn" ? "Warn" : "Fail") + "</span></td>" +
        "<td class='cell-mono'>" + esc(c.points) + " / " + esc(c.max) + "</td>" +
        "<td>" + esc(c.found) + "</td><td>" + esc(c.rule) + "</td><td>" + esc(c.advice) + "</td></tr>";
    }).join("");
  }

  /* ---------- 3. link & format checker ---------- */
  function renderIssues() {
    var issues = current ? current.result.issues : [];
    var links = current ? current.result.links : [];
    var errors = issues.filter(function (i) { return i.severity === "error"; }).length;
    var warns = issues.filter(function (i) { return i.severity === "warn"; }).length;
    var infos = issues.filter(function (i) { return i.severity === "info"; }).length;

    $("issuesTag").textContent = current
      ? errors + " errors · " + warns + " warnings · " + infos + " info"
      : "No document";
    $("linkStats").innerHTML =
      statCard("Links found", links.length, "Markdown links + images", "#14120e") +
      statCard("Errors", errors, "Broken or unsafe targets", "#c8102e") +
      statCard("Warnings", warns, "Fix before publishing", "#8a7f6a") +
      statCard("Info", infos, "Verify manually", "#c8102e");

    var sev = $("issueFilter").value;
    var type = $("issueType").value;
    var filtered = issues.filter(function (i) {
      return (!sev || i.severity === sev) && (!type || i.type === type);
    });
    $("issueRows").innerHTML = filtered.map(function (i) {
      return "<tr><td><span class='pill pill--" + (i.severity === "error" ? "error" : i.severity) + "'>" +
        esc(i.severity) + "</span></td><td>" + esc(i.type) + "</td>" +
        "<td class='cell-mono'>" + (i.line ? esc(i.line) : "—") + "</td>" +
        "<td class='cell-strong'>" + esc(i.issue) + "</td><td>" + esc(i.detail) + "</td></tr>";
    }).join("");
    $("issueEmpty").hidden = filtered.length > 0;
    $("issueEmpty").textContent = current
      ? "No issues match these filters. Nice work."
      : "Analyze a document first — issues will appear here.";

    $("linksTag").textContent = links.length + " extracted";
    $("linkRows").innerHTML = links.map(function (l) {
      return "<tr><td>" + esc(l.text || "(empty)") + "</td>" +
        "<td class='cell-mono'>" + esc(l.target || "(empty)") + "</td>" +
        "<td>" + (l.isImage ? "Image" : "Link") + "</td>" +
        "<td class='cell-mono'>" + esc(l.line) + "</td></tr>";
    }).join("");
    $("linksEmpty").hidden = links.length > 0;
  }

  var debouncedIssues = U.debounce(renderIssues, 200);
  $("issueFilter").addEventListener("change", debouncedIssues);
  $("issueType").addEventListener("change", debouncedIssues);

  /* ---------- 4. readability ---------- */
  function renderReadability() {
    var has = !!current;
    $("readabilityEmpty").hidden = has;
    var r = has ? current.result.readability : null;
    $("readabilityStats").innerHTML = has
      ? statCard("Words (prose)", r.wordCount.toLocaleString(), "Code and markdown stripped", "#14120e") +
        statCard("Sentences", r.sentenceCount, r.longSentences + " over 25 words", "#c8102e") +
        statCard("Avg sentence", r.avgSentenceLength + " words", "Aim under ~20 for docs", "#8a7f6a") +
        statCard("Reading time", "~" + r.readingTimeMinutes + " min", "At 200 words/minute", "#14120e") +
        statCard("Flesch estimate", r.flesch === null ? "—" : r.flesch, "Higher = easier (heuristic)", "#8a7f6a") +
        statCard("Grade level", r.gradeLevel === null ? "—" : r.gradeLevel, "Flesch–Kincaid estimate", "#8a7f6a")
      : statCard("Words (prose)", "—", "Analyze a document first", "#14120e");

    $("fleschBar").style.width = (r && r.flesch !== null ? r.flesch : 0) + "%";
    $("fleschNote").textContent = has
      ? A.fleschLabel(r.flesch) + (r.syllablesPerWord
          ? " Average " + r.syllablesPerWord + " syllables per word." : "")
      : "";
    $("ratioProse").style.width = (r ? r.proseRatio : 100) + "%";
    $("ratioCode").style.width = (r ? r.codeRatio : 0) + "%";
    $("ratioNote").textContent = has
      ? r.proseRatio + "% prose, " + r.codeRatio + "% code across " + r.codeBlocks + " code block(s). " +
        (r.codeRatio > 60 ? "Very code-heavy — add explanation around the examples."
          : r.codeBlocks === 0 ? "No code at all — most READMEs need at least install + usage commands."
          : "A healthy mix for a README.")
      : "";
  }

  /* ---------- 5. fix generator ---------- */
  function updateFixPreview() {
    var md = $("fixOutput").value;
    var preview = $("fixPreview");
    var stamp = $("proofStamp");
    preview.innerHTML = md.trim()
      ? A.renderMarkdown(md)
      : '<p class="empty-note">The proof will be laid out here, pencil and all.</p>';
    /* red-pencil markup: headings underline themselves in turn,
       then the proof stamp lands (CSS animations, restarted here) */
    preview.classList.remove("is-marked");
    if (stamp) stamp.classList.remove("is-stamped");
    if (md.trim()) {
      void preview.offsetWidth; /* restart the pencil */
      preview.classList.add("is-marked");
      if (stamp) stamp.classList.add("is-stamped");
    }
  }
  var debouncedPreview = U.debounce(updateFixPreview, 250);
  $("fixOutput").addEventListener("input", debouncedPreview);

  $("generateFix").addEventListener("click", function () {
    var source = current ? current.text : $("docInput").value;
    if (!source.trim()) {
      toast("Analyze a README first, then generate the fix.");
      showView("analyzer");
      return;
    }
    $("fixOutput").value = A.generateFix(source);
    updateFixPreview();
    $("fixScore").textContent = "";
    $("fixScore").classList.remove("is-stamped");
    toast("Improved skeleton generated — fill in the TODO templates.");
  });

  $("rescoreFix").addEventListener("click", function () {
    var md = $("fixOutput").value;
    if (!md.trim()) { toast("Generate or paste a draft first."); return; }
    var result = A.analyze(md, { maxLineLength: state.settings.maxLineLength });
    var fixScore = $("fixScore");
    fixScore.textContent = "Draft score: " + result.score + "/100 (" + result.grade + ")" +
      (current ? " — was " + current.result.score + "/100" : "");
    fixScore.classList.remove("is-stamped");
    void fixScore.offsetWidth;
    fixScore.classList.add("is-stamped");
  });

  $("downloadFix").addEventListener("click", function () {
    var md = $("fixOutput").value;
    if (!md.trim()) { toast("Nothing to download yet — generate the fix first."); return; }
    U.downloadText("README.md", md, "text/markdown");
    toast("README.md downloaded.");
  });

  /* ---------- 6. samples ---------- */
  function sampleCard(title, label, labelClass, md, note, loadId) {
    var result = A.analyze(md, { maxLineLength: state.settings.maxLineLength });
    return '<div class="sample-card"><h3>' + esc(title) +
      ' <span class="pill ' + labelClass + '">' + esc(label) + "</span></h3>" +
      '<div class="sample-score">' + result.score + " <small>/ 100 · " + esc(result.grade) + "</small></div>" +
      "<p>" + esc(note) + " " + result.errorCount + " error(s), " + result.warnCount + " warning(s).</p>" +
      "<pre>" + esc(md) + "</pre>" +
      '<button class="btn btn-secondary" id="' + loadId + '" type="button">Load into Analyzer</button></div>';
  }

  function renderSamples() {
    $("sampleGrid").innerHTML =
      sampleCard("StudyPlanner README", "Good sample", "pill--pass", A.SAMPLE_GOOD,
        "Invented example with title, description, badges, features, install + usage code, screenshot, contributing and license.",
        "loadGoodSample") +
      sampleCard("studyplanner project", "Weak sample", "pill--fail", A.SAMPLE_WEAK,
        "Invented example with no title heading, thin description, a localhost link and an image without alt text.",
        "loadWeakSample");

    $("loadGoodSample").addEventListener("click", function () {
      setDocument("sample-good-README.md", A.SAMPLE_GOOD, true);
      showView("analyzer");
      toast("Good sample loaded and analyzed.");
    });
    $("loadWeakSample").addEventListener("click", function () {
      setDocument("sample-weak-README.md", A.SAMPLE_WEAK, true);
      showView("analyzer");
      toast("Weak sample loaded — see which checks fail, then try the Fix Generator.");
    });

    var good = A.analyzeStructure(A.SAMPLE_GOOD).checks;
    var weak = A.analyzeStructure(A.SAMPLE_WEAK).checks;
    $("sampleCompareRows").innerHTML = good.map(function (g, i) {
      var w = weak[i];
      function cell(c) {
        return "<span class='pill pill--" + c.status + "'>" + c.status + "</span> " +
          "<span class='cell-mono'>" + c.points + "/" + c.max + "</span>";
      }
      return "<tr><td class='cell-strong'>" + esc(g.label) + "</td><td class='cell-mono'>" +
        esc(g.max) + "</td><td>" + cell(g) + "</td><td>" + cell(w) + "</td></tr>";
    }).join("");
  }

  /* ---------- 7. history & reports ---------- */
  function filteredHistory() {
    var q = $("historySearch").value.trim().toLowerCase();
    if (!q) return state.history;
    return state.history.filter(function (h) {
      return h.name.toLowerCase().indexOf(q) !== -1 ||
        h.grade.toLowerCase().indexOf(q) !== -1;
    });
  }

  function renderHistory() {
    var rows = filteredHistory();
    $("historyRows").innerHTML = rows.map(function (h) {
      return "<tr><td class='cell-strong'>" + esc(h.name) + "</td><td>" + scorePill(h.score) +
        "</td><td>" + esc(h.grade) + "</td><td>" + esc(h.errorCount) + "</td><td>" +
        esc(h.warnCount) + "</td><td>" + esc(h.wordCount) + "</td><td>" +
        esc(U.formatDateTime(h.when)) + "</td>" +
        "<td><button class='btn btn-ghost btn-sm' data-delete-history='" + esc(h.id) +
        "' type='button'>Delete</button></td></tr>";
    }).join("");
    $("historyEmpty").hidden = rows.length > 0;
    $("historyEmpty").textContent = state.history.length
      ? "No history entries match your search."
      : "No saved analyses yet.";
    document.querySelectorAll("[data-delete-history]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.history = state.history.filter(function (h) { return h.id !== btn.dataset.deleteHistory; });
        Store.save(state);
        renderHistory();
        renderDashboard();
        toast("History entry deleted.");
      });
    });
    renderBadges();
  }

  $("historySearch").addEventListener("input", U.debounce(renderHistory, 250));

  $("clearHistory").addEventListener("click", function () {
    if (!state.history.length) { toast("History is already empty."); return; }
    if (!window.confirm("Clear all saved analysis history in this browser?")) return;
    state.history = [];
    Store.save(state);
    renderHistory();
    renderDashboard();
    toast("History cleared.");
  });

  $("exportHistoryJson").addEventListener("click", function () {
    U.downloadText("docs-doctor-history.json", JSON.stringify({
      exportedAt: new Date().toISOString(),
      tool: "DocsDoctor",
      history: state.history
    }, null, 2), "application/json");
    toast("History JSON exported.");
  });

  $("exportReportMd").addEventListener("click", function () {
    var lines = ["# DocsDoctor Report", "",
      "Generated " + new Date().toLocaleString() + " · Analysis ran locally in the browser.", ""];
    if (current) {
      var r = current.result;
      lines.push("## Current document: " + current.name, "",
        "**Score: " + r.score + "/100 (" + r.grade + ")**", "",
        "| Check | Result | Points | What was found |",
        "|---|---|---|---|");
      r.checks.forEach(function (c) {
        lines.push("| " + c.label + " | " + c.status + " | " + c.points + "/" + c.max +
          " | " + c.found.replace(/\|/g, "\\|") + " |");
      });
      lines.push("", "### Link & format issues (" + r.issues.length + ")", "");
      if (r.issues.length) {
        r.issues.forEach(function (i) {
          lines.push("- **" + i.severity + "**" + (i.line ? " (line " + i.line + ")" : "") +
            ": " + i.issue + " — " + i.detail);
        });
      } else {
        lines.push("- None found.");
      }
      lines.push("", "### Readability", "",
        "- Words (prose): " + r.readability.wordCount,
        "- Average sentence: " + r.readability.avgSentenceLength + " words",
        "- Flesch estimate: " + (r.readability.flesch === null ? "n/a" : r.readability.flesch),
        "- Code ratio: " + r.readability.codeRatio + "%", "");
    }
    lines.push("## History (" + state.history.length + " analyses)", "",
      "| Document | Score | Grade | Errors | Warnings | When |",
      "|---|---|---|---|---|---|");
    state.history.forEach(function (h) {
      lines.push("| " + h.name.replace(/\|/g, "\\|") + " | " + h.score + " | " + h.grade +
        " | " + h.errorCount + " | " + h.warnCount + " | " + h.when + " |");
    });
    lines.push("");
    U.downloadText("docs-doctor-report.md", lines.join("\n"), "text/markdown");
    toast("Markdown report exported.");
  });

  /* ---------- 8. settings ---------- */
  function renderSettings() {
    $("settingLineLength").value = state.settings.maxLineLength;
    $("settingPassScore").value = state.settings.passScore;
    $("settingAutosave").checked = state.settings.autosaveHistory;
    $("formulaRows").innerHTML = A.CHECKS.map(function (c) {
      return "<tr><td class='cell-strong'>" + esc(c.label) + "</td><td class='cell-mono'>" +
        esc(c.max) + "</td></tr>";
    }).join("") + "<tr><td class='cell-strong'>Total</td><td class='cell-mono'>100</td></tr>";
    $("dataSummary").innerHTML = "<strong>Stored locally:</strong> " + state.history.length +
      " history entr" + (state.history.length === 1 ? "y" : "ies") +
      ", your settings, and the current draft. Keyboard: <strong>Alt+1…8</strong> switches modules.";
  }

  $("settingsForm").addEventListener("submit", function (event) {
    event.preventDefault();
    state.settings.maxLineLength = U.clamp(Number($("settingLineLength").value) || 120, 60, 300);
    state.settings.passScore = U.clamp(Number($("settingPassScore").value) || 0, 0, 100);
    state.settings.autosaveHistory = $("settingAutosave").checked;
    Store.save(state);
    if (current) runAnalysis(false);
    renderAll();
    toast("Settings saved.");
  });

  /* ---------- boot ---------- */
  var editionDate = $("editionDate");
  if (editionDate) {
    editionDate.textContent = new Date().toLocaleDateString(undefined,
      { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }
  function renderAll() {
    renderScore();
    renderIssues();
    renderReadability();
    renderDashboard();
    renderHistory();
    renderSettings();
    renderBadges();
  }

  if (state.draft.text.trim()) {
    $("docName").value = state.draft.name;
    $("docInput").value = state.draft.text;
    updateCharCount();
    runAnalysis(false); /* restore last document without duplicating history */
  } else {
    updateCharCount();
    renderAll();
  }
  renderSamples();
})();
