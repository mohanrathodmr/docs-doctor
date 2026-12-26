/* DocsDoctor analyzer — pure documentation analysis logic.
 *
 * No DOM access in this file: every function takes markdown text and
 * returns plain data, so the same code runs in the browser and in
 * Node unit tests (tests/analyzer.test.js).
 *
 * Scoring is a transparent heuristic (see docs/SCORING.md):
 * 100 points across 10 structure checks. Pass = full points,
 * Warn = half points, Fail = 0.
 */
(function (global) {
  "use strict";

  var CHECKS = [
    { id: "title", label: "Title (H1)", max: 10,
      rule: "Pass: exactly one '# Title' heading. Warn: title only as H2/bold, or multiple H1s. Fail: no title heading." },
    { id: "description", label: "Description", max: 10,
      rule: "Pass: a prose paragraph of 80+ characters near the top. Warn: 30–79 characters. Fail: missing or shorter." },
    { id: "badges", label: "Badges", max: 5,
      rule: "Pass: 2+ badge images (e.g. shields.io). Warn: 1 badge. Fail: none. Optional but signals a maintained project." },
    { id: "features", label: "Features section", max: 10,
      rule: "Pass: Features heading with 3+ list items. Warn: heading or list present but thin. Fail: neither." },
    { id: "install", label: "Installation", max: 15,
      rule: "Pass: Install/Setup section containing a code block with commands. Warn: section without commands. Fail: no install guidance." },
    { id: "usage", label: "Usage", max: 15,
      rule: "Pass: Usage/How-to section with 80+ characters. Warn: section present but thin. Fail: missing." },
    { id: "examples", label: "Code examples", max: 10,
      rule: "Pass: 2+ fenced code blocks. Warn: 1 code block. Fail: none." },
    { id: "screenshots", label: "Screenshots / images", max: 5,
      rule: "Pass: screenshot/demo image or Screenshots section. Warn: some other image. Fail: no images (badges do not count)." },
    { id: "contributing", label: "Contributing", max: 10,
      rule: "Pass: Contributing section or link to CONTRIBUTING.md. Warn: contributing only mentioned. Fail: absent." },
    { id: "license", label: "License", max: 10,
      rule: "Pass: License section naming a license (MIT, Apache, …). Warn: license only mentioned. Fail: absent." }
  ];

  /* ---------- low-level parsing ---------- */

  function splitLines(md) {
    return String(md || "").replace(/\r\n?/g, "\n").split("\n");
  }

  /* Mark which lines are inside fenced code blocks. */
  function codeLineFlags(lines) {
    var flags = [];
    var inCode = false;
    lines.forEach(function (line) {
      if (/^\s*(```|~~~)/.test(line)) {
        flags.push(true);
        inCode = !inCode;
      } else {
        flags.push(inCode);
      }
    });
    return flags;
  }

  function parseHeadings(md) {
    var lines = splitLines(md);
    var flags = codeLineFlags(lines);
    var headings = [];
    lines.forEach(function (line, i) {
      if (flags[i]) return;
      var m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (m) {
        headings.push({
          level: m[1].length,
          text: m[2].replace(/[*_`]/g, "").trim(),
          line: i + 1
        });
      }
    });
    return headings;
  }

  /* Split markdown into sections keyed by normalised heading text.
   * Content before the first heading is stored under "" (preamble). */
  function parseSections(md) {
    var lines = splitLines(md);
    var flags = codeLineFlags(lines);
    var sections = [];
    var current = { heading: "", level: 0, line: 1, body: [] };
    sections.push(current);
    lines.forEach(function (line, i) {
      var m = !flags[i] && line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (m) {
        current = {
          heading: m[2].replace(/[*_`]/g, "").trim(),
          level: m[1].length,
          line: i + 1,
          body: []
        };
        sections.push(current);
      } else {
        current.body.push(line);
      }
    });
    sections.forEach(function (s) { s.text = s.body.join("\n").trim(); });
    return sections;
  }

  function findSection(sections, keywords) {
    for (var i = 0; i < sections.length; i++) {
      var h = sections[i].heading.toLowerCase();
      for (var j = 0; j < keywords.length; j++) {
        if (h.indexOf(keywords[j]) !== -1) return sections[i];
      }
    }
    return null;
  }

  function countCodeBlocks(md) {
    var matches = String(md || "").match(/^\s*(```|~~~)/gm);
    return matches ? Math.floor(matches.length / 2) : 0;
  }

  /* Extract markdown links and images: [text](target) and ![alt](target). */
  function extractLinks(md) {
    var lines = splitLines(md);
    var flags = codeLineFlags(lines);
    var links = [];
    var re = /(!?)\[([^\]]*)\]\(([^)]*)\)/g;
    lines.forEach(function (line, i) {
      if (flags[i]) return;
      var m;
      var seenOnLine = {};
      re.lastIndex = 0;
      while ((m = re.exec(line)) !== null) {
        var rawTarget = m[3].trim();
        /* Strip optional "title" part: (url "title") */
        var target = rawTarget.split(/\s+/)[0].replace(/^<|>$/g, "");
        seenOnLine[target] = true;
        links.push({
          text: m[2],
          target: target,
          rawTarget: rawTarget,
          isImage: m[1] === "!",
          line: i + 1
        });
      }
      /* Bare URLs in prose (not already captured as markdown links),
       * so a pasted http://localhost:3000 still gets flagged. */
      var bare = /https?:\/\/[^\s)\]<>"']+/g;
      while ((m = bare.exec(line)) !== null) {
        var url = m[0].replace(/[.,;:]$/, "");
        if (seenOnLine[url]) continue;
        seenOnLine[url] = true;
        links.push({
          text: "(bare URL)",
          target: url,
          rawTarget: url,
          isImage: false,
          line: i + 1
        });
      }
    });
    return links;
  }

  function isBadge(link) {
    return /shields\.io|badge|img\.shields|badgen\.net|codecov|travis|circleci|github\.com\/[^)]*\/actions/i
      .test(link.target);
  }

  function listItemCount(text) {
    var m = String(text || "").match(/^\s*(?:[-*+]|\d+[.)])\s+/gm);
    return m ? m.length : 0;
  }

  /* First prose paragraph: skips headings, badges/images, blank lines. */
  function firstParagraph(md) {
    var lines = splitLines(md);
    var flags = codeLineFlags(lines);
    var buf = [];
    for (var i = 0; i < lines.length; i++) {
      if (flags[i]) continue;
      var line = lines[i].trim();
      if (!line) {
        if (buf.length) break;
        continue;
      }
      if (/^#{1,6}\s/.test(line)) { if (buf.length) break; continue; }
      if (/^!\[.*\]\(.*\)$/.test(line) || /^\[!\[.*\]\(.*\)\]\(.*\)$/.test(line)) continue;
      if (/^[-*+>]\s/.test(line) || /^\|/.test(line)) { if (buf.length) break; continue; }
      buf.push(line.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, ""));
    }
    return buf.join(" ").trim();
  }

  /* ---------- structure checks ---------- */

  /* Per-section explanation: why points were gained/lost and how to earn
   * them back, in plain language for first-time README authors. */
  var ADVICE = {
    title: {
      pass: "Full points: one clear H1 gives the project an identity and a screen-reader entry point.",
      warn: "Half points lost: heading structure is ambiguous. Keep one '# Title' and use H2 for sections to earn them back.",
      fail: "All points lost: visitors and search engines cannot tell what this project is called. Add '# Project Name' as the first line."
    },
    description: {
      pass: "Full points: the opening paragraph answers 'what and why' in the first ten seconds.",
      warn: "Half points lost: the description is too thin to convince a visitor. Expand it to 80+ characters: what it does, who it is for.",
      fail: "All points lost: there is no real description. Add two sentences under the title explaining what the project does and why it exists."
    },
    badges: {
      pass: "Full points: badges signal a maintained project (license, build, version) at a glance.",
      warn: "Half points lost: one badge is a start. Add a second (e.g. license + build) to earn the rest.",
      fail: "All points lost: no maintenance signals. Add shields.io badges for license/build — worth only 5 points, so do the bigger sections first."
    },
    features: {
      pass: "Full points: a concrete feature list lets visitors scan capabilities in seconds.",
      warn: "Half points lost: features are implied, not listed. Add a '## Features' heading with at least 3 bullet points.",
      fail: "All points lost: visitors cannot tell what the project can do. List at least 3 concrete features as bullets."
    },
    install: {
      pass: "Full points: install commands in a code block mean a visitor can run the project immediately.",
      warn: "Half points lost: installation is mentioned without copy-paste commands. Add a fenced code block with the exact commands, in order.",
      fail: "All 15 points lost — the biggest single loss. Add '## Installation' with clone + install commands in a code block."
    },
    usage: {
      pass: "Full points: a substantive usage section turns an installed project into a used one.",
      warn: "Half points lost: the usage section is a stub. Explain the main workflow step by step (80+ characters).",
      fail: "All 15 points lost: nobody knows how to use it after installing. Add '## Usage' with the common workflow."
    },
    examples: {
      pass: "Full points: multiple code blocks mean install and usage are concrete, copy-paste ready.",
      warn: "Half points lost: only one code block. Add a second — usually a usage example next to the install commands.",
      fail: "All points lost: no code blocks at all. Developers copy-paste first; give them commands in fenced blocks."
    },
    screenshots: {
      pass: "Full points: a labelled screenshot/demo shows the result before anyone installs anything.",
      warn: "Half points lost: an image exists but is not labelled as a screenshot/demo. Rename it or add a '## Screenshots' section with alt text.",
      fail: "All points lost: no visuals. For UI projects add a screenshot with descriptive alt text; libraries lose only 5 points here by design."
    },
    contributing: {
      pass: "Full points: contributors know how to help, which is an open-source health signal.",
      warn: "Half points lost: contributing is mentioned without guidance. Add a '## Contributing' section or link CONTRIBUTING.md.",
      fail: "All points lost: potential contributors have no path in. Add a short contributing section or link."
    },
    license: {
      pass: "Full points: a named license makes reuse legally clear.",
      warn: "Half points lost: license is mentioned but not named/linked clearly. Name it (e.g. MIT) in a '## License' section and link the LICENSE file.",
      fail: "All points lost: without a license, others legally cannot reuse the code. Add a LICENSE file and a '## License' section naming it."
    }
  };

  function result(id, status, found) {
    var meta = CHECKS.filter(function (c) { return c.id === id; })[0];
    var points = status === "pass" ? meta.max : status === "warn" ? meta.max / 2 : 0;
    return {
      id: id, label: meta.label, max: meta.max, rule: meta.rule,
      status: status, points: points, found: found,
      advice: ADVICE[id][status]
    };
  }

  /**
   * Score README structure: 10 checks, 100 points.
   * @param {string} md - Markdown source.
   * @returns {{score:number, checks:Array<{id:string,label:string,max:number,
   *   rule:string,status:('pass'|'warn'|'fail'),points:number,found:string,
   *   advice:string}>}} Rounded score and per-check results.
   * Mirrored check-for-check by cli/docsdoctor.py (Python CLI).
   */
  function analyzeStructure(md) {
    var text = String(md || "");
    var headings = parseHeadings(text);
    var sections = parseSections(text);
    var links = extractLinks(text);
    var images = links.filter(function (l) { return l.isImage; });
    var badges = images.filter(isBadge);
    var plainImages = images.filter(function (l) { return !isBadge(l); });
    var codeBlocks = countCodeBlocks(text);
    var h1s = headings.filter(function (h) { return h.level === 1; });
    var checks = [];

    /* Title */
    if (h1s.length === 1) {
      checks.push(result("title", "pass", "H1 title: “" + h1s[0].text + "” (line " + h1s[0].line + ")."));
    } else if (h1s.length > 1) {
      checks.push(result("title", "warn", h1s.length + " H1 headings found; keep exactly one title."));
    } else if (headings.length && headings[0].level === 2) {
      checks.push(result("title", "warn", "First heading is H2 (“" + headings[0].text + "”); promote the title to H1."));
    } else {
      checks.push(result("title", "fail", "No '# Title' heading found."));
    }

    /* Description */
    var desc = firstParagraph(text);
    if (desc.length >= 80) {
      checks.push(result("description", "pass", "Opening paragraph is " + desc.length + " characters."));
    } else if (desc.length >= 30) {
      checks.push(result("description", "warn", "Opening paragraph is only " + desc.length + " characters; aim for 80+ explaining what and why."));
    } else {
      checks.push(result("description", "fail", desc ? "Opening text is too short (" + desc.length + " characters)." : "No description paragraph found."));
    }

    /* Badges */
    if (badges.length >= 2) checks.push(result("badges", "pass", badges.length + " badge images found."));
    else if (badges.length === 1) checks.push(result("badges", "warn", "Only 1 badge found."));
    else checks.push(result("badges", "fail", "No badges (license / build / version) found."));

    /* Features */
    var features = findSection(sections, ["feature", "what it does", "highlights"]);
    if (features && listItemCount(features.text) >= 3) {
      checks.push(result("features", "pass", "Features section with " + listItemCount(features.text) + " list items."));
    } else if (features) {
      checks.push(result("features", "warn", "Features section exists but lists fewer than 3 items."));
    } else if (listItemCount(text) >= 3) {
      checks.push(result("features", "warn", "A list exists but there is no Features heading."));
    } else {
      checks.push(result("features", "fail", "No Features section found."));
    }

    /* Install */
    var install = findSection(sections, ["install", "setup", "getting started", "quick start"]);
    if (install && /```|~~~/.test(install.text)) {
      checks.push(result("install", "pass", "“" + install.heading + "” section includes command code block(s)."));
    } else if (install) {
      checks.push(result("install", "warn", "“" + install.heading + "” section has no code block with commands."));
    } else if (/npm install|pip install|git clone|yarn add/i.test(text)) {
      checks.push(result("install", "warn", "Install commands appear, but there is no Install heading."));
    } else {
      checks.push(result("install", "fail", "No installation instructions found."));
    }

    /* Usage */
    var usage = findSection(sections, ["usage", "how to use", "how it works", "documentation", "guide"]);
    if (usage && usage.text.length >= 80) {
      checks.push(result("usage", "pass", "“" + usage.heading + "” section (" + usage.text.length + " characters)."));
    } else if (usage) {
      checks.push(result("usage", "warn", "“" + usage.heading + "” section is thin (" + usage.text.length + " characters)."));
    } else {
      checks.push(result("usage", "fail", "No Usage section found."));
    }

    /* Examples */
    if (codeBlocks >= 2) checks.push(result("examples", "pass", codeBlocks + " fenced code blocks found."));
    else if (codeBlocks === 1) checks.push(result("examples", "warn", "Only 1 code block; add a usage example too."));
    else checks.push(result("examples", "fail", "No fenced code blocks found."));

    /* Screenshots */
    var shotSection = findSection(sections, ["screenshot", "demo", "preview", "gallery"]);
    var shotImage = plainImages.filter(function (l) {
      return /screenshot|demo|preview|screen/i.test(l.text + " " + l.target);
    })[0];
    if (shotSection || shotImage) {
      checks.push(result("screenshots", "pass", shotSection ? "“" + shotSection.heading + "” section found." : "Screenshot image: " + shotImage.target));
    } else if (plainImages.length) {
      checks.push(result("screenshots", "warn", plainImages.length + " image(s) found, but none labelled as a screenshot/demo."));
    } else {
      checks.push(result("screenshots", "fail", "No screenshots or images found."));
    }

    /* Contributing */
    var contrib = findSection(sections, ["contribut"]);
    var contribLink = links.filter(function (l) { return /CONTRIBUTING/i.test(l.target); })[0];
    if (contrib || contribLink) {
      checks.push(result("contributing", "pass", contrib ? "Contributing section found." : "Links to " + contribLink.target + "."));
    } else if (/contribut/i.test(text)) {
      checks.push(result("contributing", "warn", "Contributing is mentioned but has no section or link."));
    } else {
      checks.push(result("contributing", "fail", "No Contributing section or link."));
    }

    /* License */
    var license = findSection(sections, ["license", "licence"]);
    var licenseName = text.match(/\b(MIT|Apache(?:\s*2\.0)?|GPL(?:v[23])?|BSD|ISC|MPL|Unlicense)\b/);
    if (license && licenseName) {
      checks.push(result("license", "pass", "License section names " + licenseName[1] + "."));
    } else if (license || licenseName) {
      checks.push(result("license", "warn", license ? "License section does not name a license." : licenseName[1] + " mentioned without a License section."));
    } else {
      checks.push(result("license", "fail", "No license information found."));
    }

    var score = checks.reduce(function (sum, c) { return sum + c.points; }, 0);
    return { score: Math.round(score), checks: checks };
  }

  /**
   * Map a 0-100 score to its grade band.
   * @param {number} score
   * @returns {string} Excellent | Good | Needs work | Weak | Very weak
   */
  function gradeFor(score) {
    if (score >= 90) return "Excellent";
    if (score >= 75) return "Good";
    if (score >= 55) return "Needs work";
    if (score >= 35) return "Weak";
    return "Very weak";
  }

  /* ---------- link & format issues ---------- */

  /**
   * Link & format issues, judged by shape only (links are never fetched).
   * @param {string} md - Markdown source.
   * @param {{maxLineLength?:number}} [options]
   * @returns {Array<{severity:string,type:string,line:number,issue:string,detail:string}>}
   */
  function analyzeIssues(md, options) {
    var opts = options || {};
    var maxLine = opts.maxLineLength || 120;
    var text = String(md || "");
    var lines = splitLines(text);
    var flags = codeLineFlags(lines);
    var headings = parseHeadings(text);
    var links = extractLinks(text);
    var issues = [];

    function add(severity, type, line, issue, detail) {
      issues.push({ severity: severity, type: type, line: line, issue: issue, detail: detail });
    }

    links.forEach(function (link) {
      var t = link.target;
      if (!t) {
        add("error", "link", link.line, "Empty link target", "[" + link.text + "]() points nowhere.");
        return;
      }
      if (/\s/.test(link.rawTarget) && !/^<[^>]+>(\s+"[^"]*")?$/.test(link.rawTarget) &&
          !/^[^\s]+\s+"[^"]*"$/.test(link.rawTarget)) {
        add("error", "link", link.line, "Malformed link target", "Target contains spaces: " + link.rawTarget);
      }
      if (/^(javascript|data|vbscript):/i.test(t)) {
        add("error", "link", link.line, "Unsafe link scheme", t.split(":")[0] + ": links must never appear in documentation.");
      } else if (/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(t)) {
        add("error", "link", link.line, "Localhost link", t + " only works on your machine; publish a real URL or use a placeholder you replace before release.");
      } else if (/^file:/i.test(t)) {
        add("error", "link", link.line, "Local file link", t + " exposes a path on your computer.");
      } else if (/^[a-z]:[\\/]/i.test(t) || /^\\\\/.test(t)) {
        add("error", "link", link.line, "Windows file path as link", t + " will not work for readers.");
      } else if (/^https?:\/\//i.test(t)) {
        try { new URL(t); } catch (e) {
          add("error", "link", link.line, "Malformed URL", t + " is not a valid URL.");
        }
      } else if (/^mailto:/i.test(t)) {
        if (!/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(t)) {
          add("warn", "link", link.line, "Suspicious email link", t + " does not look like a valid email address.");
        }
      } else if (t.charAt(0) === "#") {
        var anchor = t.slice(1).toLowerCase();
        var known = headings.some(function (h) {
          return h.text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") === anchor;
        });
        if (!known) add("warn", "link", link.line, "Anchor may not exist", t + " does not match any heading in this document.");
      } else {
        add("info", "link", link.line, "Relative link — verify target exists",
          t + " (DocsDoctor cannot see your repository files).");
      }
      if (link.isImage && !link.text.trim()) {
        add("warn", "image", link.line, "Image missing alt text",
          "Add alt text inside ![...] so screen readers can describe " + (t || "the image") + ".");
      }
      if (!link.isImage && /^(click here|here|link|this)$/i.test(link.text.trim())) {
        add("warn", "link", link.line, "Non-descriptive link text",
          "“" + link.text + "” tells screen-reader users nothing; describe the destination.");
      }
    });

    /* Heading hierarchy */
    var h1Count = headings.filter(function (h) { return h.level === 1; }).length;
    if (headings.length && h1Count === 0) {
      add("warn", "heading", headings[0].line, "No H1 title heading", "Start the document with a single '# Title'.");
    }
    if (h1Count > 1) {
      add("warn", "heading", headings.filter(function (h) { return h.level === 1; })[1].line,
        "Multiple H1 headings", "Found " + h1Count + " H1s; use one title and H2 for sections.");
    }
    for (var i = 1; i < headings.length; i++) {
      if (headings[i].level > headings[i - 1].level + 1) {
        add("warn", "heading", headings[i].line, "Heading level jump",
          "H" + headings[i - 1].level + " → H" + headings[i].level + " at “" + headings[i].text +
          "” skips a level, which breaks screen-reader navigation.");
      }
    }
    var seenHeadings = {};
    headings.forEach(function (h) {
      var key = h.text.toLowerCase();
      if (seenHeadings[key]) {
        add("info", "heading", h.line, "Duplicate heading", "“" + h.text + "” also appears on line " + seenHeadings[key] + ".");
      } else {
        seenHeadings[key] = h.line;
      }
    });

    /* Long prose lines + trailing whitespace */
    var longLines = 0;
    lines.forEach(function (line, idx) {
      if (flags[idx]) return;
      var trimmed = line.trim();
      if (!trimmed) return;
      if (/^\|/.test(trimmed)) return;               /* tables */
      if (/https?:\/\//.test(line) && trimmed.indexOf(" ") === -1) return;
      if (line.length > maxLine && !/^\s*(?:[-*+]|\d+[.)])\s+https?:/.test(line)) {
        longLines++;
        if (longLines <= 20) {
          add("info", "format", idx + 1, "Long line (" + line.length + " chars)",
            "Over the " + maxLine + "-character threshold; wrapping prose keeps diffs readable.");
        }
      }
    });
    if (longLines > 20) {
      add("info", "format", 0, "More long lines", (longLines - 20) + " additional lines exceed " + maxLine + " characters (first 20 listed).");
    }
    if (!/\n$/.test(text) && text.length) {
      add("info", "format", lines.length, "No trailing newline", "End the file with a newline to keep diffs clean.");
    }

    var order = { error: 0, warn: 1, info: 2 };
    issues.sort(function (a, b) {
      return order[a.severity] - order[b.severity] || a.line - b.line;
    });
    return { issues: issues, links: links };
  }

  /* ---------- readability ---------- */

  function countSyllables(word) {
    var w = String(word).toLowerCase().replace(/[^a-z]/g, "");
    if (!w) return 0;
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]e|ed|es)$/, "");
    var groups = w.match(/[aeiouy]{1,2}/g);
    return Math.max(1, groups ? groups.length : 1);
  }

  function stripMarkdown(md) {
    var lines = splitLines(md);
    var flags = codeLineFlags(lines);
    var prose = [];
    lines.forEach(function (line, i) {
      if (flags[i]) return;
      var t = line
        .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/<[^>]+>/g, " ")
        .replace(/^#{1,6}\s+/, "")
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")
        .replace(/[*_`>|]/g, " ")
        .trim();
      if (t) prose.push(t);
    });
    return prose.join(" ");
  }

  /**
   * Readability statistics over prose only (code/markdown stripped).
   * Flesch values are heuristic estimates and are labelled as such in the UI.
   * @param {string} md - Markdown source.
   * @returns {Object} Word/sentence counts, Flesch estimate, code-vs-prose ratio.
   */
  function analyzeReadability(md) {
    var text = String(md || "");
    var lines = splitLines(text);
    var flags = codeLineFlags(lines);
    var codeChars = 0;
    lines.forEach(function (line, i) { if (flags[i]) codeChars += line.length + 1; });
    var totalChars = text.length;
    var prose = stripMarkdown(text);
    var words = prose.match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) || [];
    var sentences = prose.split(/[.!?]+/).map(function (s) { return s.trim(); })
      .filter(function (s) { return /[A-Za-z0-9]/.test(s); });
    var syllables = words.reduce(function (sum, w) { return sum + countSyllables(w); }, 0);
    var wordCount = words.length;
    var sentenceCount = Math.max(1, sentences.length);
    var avgSentence = wordCount ? wordCount / sentenceCount : 0;
    var longSentences = sentences.filter(function (s) {
      return (s.match(/\S+/g) || []).length > 25;
    }).length;

    var flesch = null;
    var gradeLevel = null;
    if (wordCount >= 20) {
      flesch = 206.835 - 1.015 * avgSentence - 84.6 * (syllables / wordCount);
      flesch = Math.round(Math.max(0, Math.min(100, flesch)) * 10) / 10;
      gradeLevel = Math.round((0.39 * avgSentence + 11.8 * (syllables / wordCount) - 15.59) * 10) / 10;
    }

    return {
      wordCount: wordCount,
      sentenceCount: sentences.length,
      avgSentenceLength: Math.round(avgSentence * 10) / 10,
      longSentences: longSentences,
      syllablesPerWord: wordCount ? Math.round((syllables / wordCount) * 100) / 100 : 0,
      flesch: flesch,
      gradeLevel: gradeLevel,
      readingTimeMinutes: Math.max(1, Math.round(wordCount / 200)),
      codeBlocks: countCodeBlocks(text),
      codeRatio: totalChars ? Math.round((codeChars / totalChars) * 1000) / 10 : 0,
      proseRatio: totalChars ? Math.round(((totalChars - codeChars) / totalChars) * 1000) / 10 : 0
    };
  }

  function fleschLabel(score) {
    if (score === null || score === undefined) return "Not enough prose to estimate (need 20+ words).";
    if (score >= 80) return "Very easy — conversational English.";
    if (score >= 60) return "Plain English — easy for most readers.";
    if (score >= 45) return "Fairly difficult — typical for technical documentation.";
    if (score >= 30) return "Difficult — dense technical writing; consider shorter sentences.";
    return "Very difficult — long sentences and heavy terminology.";
  }

  /* ---------- full analysis ---------- */

  /**
   * Full analysis: structure score + issues + readability in one pass.
   * @param {string} md - Markdown source.
   * @param {{maxLineLength?:number}} [options]
   * @returns {Object} Score, grade, checks, issues, links, readability, counts.
   */
  function analyze(md, options) {
    var structure = analyzeStructure(md);
    var linkData = analyzeIssues(md, options);
    var readability = analyzeReadability(md);
    return {
      score: structure.score,
      grade: gradeFor(structure.score),
      checks: structure.checks,
      issues: linkData.issues,
      links: linkData.links,
      readability: readability,
      errorCount: linkData.issues.filter(function (i) { return i.severity === "error"; }).length,
      warnCount: linkData.issues.filter(function (i) { return i.severity === "warn"; }).length
    };
  }

  /* ---------- fix generator ---------- */

  var TEMPLATES = {
    description: "<!-- TODO: One or two sentences — what does this project do, and who is it for? -->",
    badges: "<!-- TODO: Add badges, e.g. ![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg) -->",
    features: "## Features\n\n<!-- TODO: List what the project can do today. -->\n\n- Feature one\n- Feature two\n- Feature three",
    install: "## Installation\n\n<!-- TODO: Exact commands a new user runs, in order. -->\n\n```bash\n# clone the repository\ngit clone <repository-url>\ncd <project-folder>\n# install dependencies (replace with your stack's command)\n```",
    usage: "## Usage\n\n<!-- TODO: How to run it and the most common workflow, step by step. -->\n\n```bash\n# start the project (replace with your real command)\n```",
    screenshots: "## Screenshots\n\n<!-- TODO: Add screenshots with descriptive alt text. -->\n\n![Screenshot of the main screen](docs/screenshot.png)",
    contributing: "## Contributing\n\nContributions are welcome. Please open an issue to discuss larger changes before sending a pull request, and keep commits focused.",
    license: "## License\n\n<!-- TODO: Name your license, e.g. MIT, and link the LICENSE file. -->\n\nDistributed under the MIT License. See `LICENSE` for details."
  };

  /* Merge existing sections into a complete skeleton. Existing content is
   * preserved verbatim; missing sections become TODO templates. */
  /**
   * Build an improved README skeleton: existing sections are kept
   * word-for-word, missing ones become clearly marked TODO templates.
   * Nothing about the project is invented.
   * @param {string} md - Markdown source.
   * @returns {string} Improved markdown draft.
   */
  function generateFix(md) {
    var text = String(md || "");
    var sections = parseSections(text);
    var headings = parseHeadings(text);
    var h1 = headings.filter(function (h) { return h.level === 1; })[0];
    var links = extractLinks(text);
    var badges = links.filter(function (l) { return l.isImage && isBadge(l); });
    var used = {};

    function take(keywords) {
      var s = findSection(sections, keywords);
      if (s && !used[s.line]) {
        used[s.line] = true;
        return "## " + s.heading + "\n\n" + s.text;
      }
      return null;
    }

    var out = [];
    out.push("# " + (h1 ? h1.text : "<!-- TODO: Project name -->"));
    out.push("");

    var desc = firstParagraph(text);
    out.push(desc.length >= 30 ? desc : TEMPLATES.description);
    out.push("");

    if (badges.length) {
      out.push(badges.map(function (b) { return "![" + (b.text || "badge") + "](" + b.target + ")"; }).join(" "));
    } else {
      out.push(TEMPLATES.badges);
    }
    out.push("");

    out.push(take(["feature", "what it does", "highlights"]) || TEMPLATES.features);
    out.push("");
    out.push(take(["install", "setup", "getting started", "quick start"]) || TEMPLATES.install);
    out.push("");
    out.push(take(["usage", "how to use", "how it works", "guide"]) || TEMPLATES.usage);
    out.push("");
    out.push(take(["screenshot", "demo", "preview", "gallery"]) || TEMPLATES.screenshots);
    out.push("");

    /* Preserve every other original section (except the H1 preamble). */
    sections.forEach(function (s) {
      if (!s.heading || s.level === 1 || used[s.line]) return;
      if (/contribut|license|licence/i.test(s.heading)) return;
      used[s.line] = true;
      out.push("#".repeat(Math.max(2, s.level)) + " " + s.heading + "\n\n" + s.text);
      out.push("");
    });

    out.push(take(["contribut"]) || TEMPLATES.contributing);
    out.push("");
    out.push(take(["license", "licence"]) || TEMPLATES.license);
    out.push("");
    return out.join("\n");
  }

  /* ---------- safe markdown preview ----------
   * Escapes ALL HTML first, then applies a small markdown subset.
   * Only http/https/mailto/anchor/relative links become anchors, so
   * pasted markdown can never inject script into the preview. */
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    var u = String(url || "").trim();
    if (/^(https?:\/\/|mailto:|#|\.\/|\.\.\/|\/)/i.test(u)) return u;
    if (/^[A-Za-z0-9._~%/-]+$/.test(u) && !/:/.test(u)) return u;
    return null;
  }

  function renderInline(escaped) {
    var s = escaped;
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (m, alt, url) {
      var safe = safeUrl(url);
      return safe ? '<img src="' + safe + '" alt="' + alt + '" loading="lazy">' : alt;
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, label, url) {
      var safe = safeUrl(url);
      return safe ? '<a href="' + safe + '" target="_blank" rel="noopener noreferrer">' + label + "</a>" : label;
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    return s;
  }

  /**
   * Render a safe markdown subset to HTML for the proof preview.
   * All source HTML is escaped first; only http/https/mailto/relative
   * links become clickable, so previewed scripts can never run.
   * @param {string} md - Markdown source.
   * @returns {string} Escaped, rendered HTML.
   */
  function renderMarkdown(md) {
    var lines = splitLines(md);
    var html = [];
    var inCode = false;
    var codeBuf = [];
    var listType = null;

    function closeList() {
      if (listType) { html.push("</" + listType + ">"); listType = null; }
    }

    lines.forEach(function (raw) {
      if (/^\s*(```|~~~)/.test(raw)) {
        if (inCode) {
          html.push("<pre><code>" + escapeHtml(codeBuf.join("\n")) + "</code></pre>");
          codeBuf = [];
          inCode = false;
        } else {
          closeList();
          inCode = true;
        }
        return;
      }
      if (inCode) { codeBuf.push(raw); return; }

      var line = raw.trim();
      if (!line) { closeList(); return; }
      if (/^<!--/.test(line)) return; /* hide TODO comments in preview */

      var heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (heading) {
        closeList();
        var level = Math.min(6, heading[1].length);
        html.push("<h" + level + ">" + renderInline(escapeHtml(heading[2])) + "</h" + level + ">");
        return;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) { closeList(); html.push("<hr>"); return; }
      if (/^>\s?/.test(line)) {
        closeList();
        html.push("<blockquote>" + renderInline(escapeHtml(line.replace(/^>\s?/, ""))) + "</blockquote>");
        return;
      }
      var ul = line.match(/^[-*+]\s+(.+)$/);
      var ol = line.match(/^\d+[.)]\s+(.+)$/);
      if (ul || ol) {
        var type = ul ? "ul" : "ol";
        if (listType !== type) { closeList(); html.push("<" + type + ">"); listType = type; }
        html.push("<li>" + renderInline(escapeHtml((ul || ol)[1])) + "</li>");
        return;
      }
      closeList();
      html.push("<p>" + renderInline(escapeHtml(line)) + "</p>");
    });
    if (inCode) html.push("<pre><code>" + escapeHtml(codeBuf.join("\n")) + "</code></pre>");
    closeList();
    return html.join("\n");
  }

  /* ---------- samples (invented, labelled) ---------- */

  var SAMPLE_GOOD = [
    "# StudyPlanner",
    "",
    "![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg) ![Build](https://img.shields.io/badge/build-passing-green.svg)",
    "",
    "StudyPlanner is a small open-source web app that helps engineering students plan revision",
    "sessions, track syllabus completion and stay consistent before exams like GATE.",
    "",
    "## Features",
    "",
    "- Daily study plan generated from your syllabus checklist",
    "- Subject-wise progress bars with completion percentage",
    "- Revision reminders based on spaced repetition",
    "- Works offline; data stays in your browser",
    "",
    "## Installation",
    "",
    "```bash",
    "git clone https://github.com/example/studyplanner.git",
    "cd studyplanner",
    "# no build step — open index.html, or serve it:",
    "npx serve .",
    "```",
    "",
    "## Usage",
    "",
    "Open the app, add your subjects, and tick topics as you finish them. The dashboard",
    "shows today's plan and your overall completion so you always know what to study next.",
    "",
    "```text",
    "Dashboard → Add subject → Add topics → Tick done → Revise on schedule",
    "```",
    "",
    "## Screenshots",
    "",
    "![Screenshot of the StudyPlanner dashboard](docs/screenshot.png)",
    "",
    "## Contributing",
    "",
    "Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first and",
    "open an issue to discuss larger changes.",
    "",
    "## License",
    "",
    "Distributed under the MIT License. See `LICENSE` for details.",
    ""
  ].join("\n");

  var SAMPLE_WEAK = [
    "studyplanner project",
    "",
    "my project for college. it is very good project pls check.",
    "",
    "run it somehow on your pc. open file and it works maybe.",
    "",
    "demo at http://localhost:3000/home and screenshot ![](final2.png)",
    "",
    "### thanks",
    "",
    "made by me. dont copy.",
    ""
  ].join("\n");

  var api = {
    CHECKS: CHECKS,
    parseHeadings: parseHeadings,
    parseSections: parseSections,
    extractLinks: extractLinks,
    countCodeBlocks: countCodeBlocks,
    firstParagraph: firstParagraph,
    analyzeStructure: analyzeStructure,
    analyzeIssues: analyzeIssues,
    analyzeReadability: analyzeReadability,
    analyze: analyze,
    gradeFor: gradeFor,
    fleschLabel: fleschLabel,
    countSyllables: countSyllables,
    generateFix: generateFix,
    renderMarkdown: renderMarkdown,
    escapeHtml: escapeHtml,
    safeUrl: safeUrl,
    SAMPLE_GOOD: SAMPLE_GOOD,
    SAMPLE_WEAK: SAMPLE_WEAK
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.DDAnalyzer = api;
})(typeof window !== "undefined" ? window : globalThis);
