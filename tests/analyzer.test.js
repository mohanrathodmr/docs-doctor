/* DocsDoctor analyzer unit tests — run with: node --test tests/
 * Uses only Node's built-in test runner and assert (zero dependencies). */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../assets/js/analyzer.js");
const U = require("../assets/js/utils.js");

test("scoring formula totals exactly 100 points", () => {
  const total = A.CHECKS.reduce((sum, c) => sum + c.max, 0);
  assert.equal(total, 100);
  assert.equal(A.CHECKS.length, 10);
});

test("good sample scores high (>= 90) with no errors", () => {
  const result = A.analyze(A.SAMPLE_GOOD);
  assert.ok(result.score >= 90, "score was " + result.score);
  assert.equal(result.grade, "Excellent");
  assert.equal(result.errorCount, 0);
});

test("weak sample scores low (< 35) and flags localhost + missing alt", () => {
  const result = A.analyze(A.SAMPLE_WEAK);
  assert.ok(result.score < 35, "score was " + result.score);
  const issues = result.issues.map((i) => i.issue);
  assert.ok(issues.some((i) => /localhost/i.test(i)), "localhost flagged");
  assert.ok(issues.some((i) => /alt text/i.test(i)), "missing alt flagged");
});

test("empty document scores 0 and fails every check", () => {
  const result = A.analyze("");
  assert.equal(result.score, 0);
  assert.ok(result.checks.every((c) => c.status === "fail" && c.points === 0));
});

test("warn earns exactly half points", () => {
  const md = "# Title\n\nShort description here ok.\n"; // 26 chars -> description warn/fail boundary
  const checks = A.analyzeStructure(md).checks;
  const title = checks.find((c) => c.id === "title");
  assert.equal(title.status, "pass");
  assert.equal(title.points, 10);
  checks.filter((c) => c.status === "warn").forEach((c) => {
    assert.equal(c.points, c.max / 2);
  });
});

test("multiple H1 headings warn on title and heading hierarchy", () => {
  const md = "# One\n\n# Two\n\nSome description that is long enough to count as a real opening paragraph for readers.\n";
  const result = A.analyze(md);
  assert.equal(result.checks.find((c) => c.id === "title").status, "warn");
  assert.ok(result.issues.some((i) => /Multiple H1/.test(i.issue)));
});

test("heading level jump H1 -> H3 is flagged", () => {
  const md = "# Title\n\n### Deep section\n\nText.\n";
  const result = A.analyze(md);
  assert.ok(result.issues.some((i) => /Heading level jump/.test(i.issue)));
});

test("headings inside code blocks are ignored", () => {
  const md = "# Real Title\n\n```md\n# Not A Heading\n```\n";
  const headings = A.parseHeadings(md);
  assert.equal(headings.length, 1);
  assert.equal(headings[0].text, "Real Title");
});

test("extractLinks finds links and images with line numbers", () => {
  const md = "# T\n\nSee [docs](https://example.com) and ![shot](img.png).\n";
  const links = A.extractLinks(md);
  assert.equal(links.length, 2);
  assert.equal(links[0].target, "https://example.com");
  assert.equal(links[0].isImage, false);
  assert.equal(links[1].isImage, true);
  assert.equal(links[1].line, 3);
});

test("unsafe and malformed links are errors; relative links are info", () => {
  const md = [
    "# T", "",
    "[x](javascript:alert(1))",
    "[y]()",
    "[z](docs/guide.md)",
    "[w](http://localhost:8080/app)"
  ].join("\n");
  const { issues } = A.analyzeIssues(md);
  const byIssue = (re) => issues.find((i) => re.test(i.issue));
  assert.equal(byIssue(/Unsafe/).severity, "error");
  assert.equal(byIssue(/Empty/).severity, "error");
  assert.equal(byIssue(/Localhost/).severity, "error");
  assert.equal(byIssue(/Relative/).severity, "info");
});

test("broken anchor link warns, valid anchor does not", () => {
  const md = "# Title\n\n## Installation\n\n[ok](#installation) [bad](#nope)\n";
  const { issues } = A.analyzeIssues(md);
  const anchors = issues.filter((i) => /Anchor/.test(i.issue));
  assert.equal(anchors.length, 1);
  assert.match(anchors[0].detail, /#nope/);
});

test("long prose lines flagged, code and table lines ignored", () => {
  const long = "word ".repeat(40).trim();
  const md = "# T\n\n" + long + "\n\n```\n" + long + "\n```\n\n| " + long + " |\n";
  const { issues } = A.analyzeIssues(md, { maxLineLength: 120 });
  const longIssues = issues.filter((i) => /Long line/.test(i.issue));
  assert.equal(longIssues.length, 1);
  assert.equal(longIssues[0].line, 3);
});

test("readability: counts words/sentences and estimates Flesch", () => {
  const md = "# Title\n\nThe cat sat on the mat. The dog ran in the park. " +
    "Birds sing in the morning light. We read books every single day at school.\n\n" +
    "```js\nconst ignored = 'code words should not count here at all';\n```\n";
  const r = A.analyzeReadability(md);
  assert.ok(r.wordCount >= 20, "words=" + r.wordCount);
  assert.equal(r.sentenceCount, 4);
  assert.ok(r.flesch !== null && r.flesch > 60, "flesch=" + r.flesch);
  assert.ok(r.codeRatio > 0 && r.proseRatio > 0);
  assert.equal(r.codeBlocks, 1);
});

test("readability: too little prose gives null Flesch, not a fake number", () => {
  const r = A.analyzeReadability("# Hi\n\nShort.\n");
  assert.equal(r.flesch, null);
  assert.match(A.fleschLabel(null), /Not enough prose/);
});

test("countSyllables heuristic sanity", () => {
  assert.equal(A.countSyllables("cat"), 1);
  assert.equal(A.countSyllables("hello"), 2);
  assert.ok(A.countSyllables("documentation") >= 4);
});

test("generateFix keeps existing sections and templates the gaps", () => {
  const md = "# MyApp\n\nMyApp does a useful thing for students who need it every day of the week.\n\n" +
    "## Installation\n\n```bash\nnpm install myapp\n```\n";
  const fixed = A.generateFix(md);
  assert.match(fixed, /# MyApp/);
  assert.match(fixed, /npm install myapp/);            // existing content preserved
  assert.match(fixed, /## Features/);                  // missing section added
  assert.match(fixed, /## License/);
  assert.match(fixed, /TODO/);                         // templates are marked
  const before = A.analyze(md).score;
  const after = A.analyze(fixed).score;
  assert.ok(after > before, `score ${before} -> ${after}`);
});

test("generateFix preserves unknown custom sections", () => {
  const md = "# App\n\n## Roadmap Notes\n\nShip version two in March with offline mode.\n";
  const fixed = A.generateFix(md);
  assert.match(fixed, /## Roadmap Notes/);
  assert.match(fixed, /offline mode/);
});

test("renderMarkdown escapes HTML — no XSS from pasted markdown", () => {
  const html = A.renderMarkdown('# Hi\n\n<script>alert("xss")</script>\n\n<img src=x onerror=alert(1)>\n');
  assert.ok(!html.includes("<script>"), "script tag escaped");
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!/<img src=x/.test(html), "raw img tag escaped");
});

test("renderMarkdown blocks javascript: links but allows https and relative", () => {
  const html = A.renderMarkdown("[bad](javascript:alert(1)) [good](https://example.com) [rel](docs/a.md)");
  assert.ok(!html.includes("javascript:"));
  assert.ok(html.includes('href="https://example.com"'));
  assert.ok(html.includes('href="docs/a.md"'));
});

test("renderMarkdown renders headings, lists, code and bold", () => {
  const html = A.renderMarkdown("# Title\n\n- **one**\n- two\n\n```\ncode <here>\n```\n");
  assert.match(html, /<h1>Title<\/h1>/);
  assert.match(html, /<li><strong>one<\/strong><\/li>/);
  assert.match(html, /<pre><code>code &lt;here&gt;<\/code><\/pre>/);
});

test("gradeFor boundaries", () => {
  assert.equal(A.gradeFor(100), "Excellent");
  assert.equal(A.gradeFor(90), "Excellent");
  assert.equal(A.gradeFor(75), "Good");
  assert.equal(A.gradeFor(55), "Needs work");
  assert.equal(A.gradeFor(35), "Weak");
  assert.equal(A.gradeFor(0), "Very weak");
});

test("utils escapeHtml and clamp", () => {
  assert.equal(U.escapeHtml('<a href="x">&\''), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  assert.equal(U.clamp(150, 0, 100), 100);
  assert.equal(U.clamp(-5, 0, 100), 0);
});

test("every check explains why points were gained or lost", () => {
  for (const md of [A.SAMPLE_GOOD, A.SAMPLE_WEAK, ""]) {
    for (const check of A.analyze(md).checks) {
      assert.ok(check.advice && check.advice.length > 30, check.id + " advice");
      if (check.status === "pass") assert.match(check.advice, /Full points/);
      if (check.status === "warn") assert.match(check.advice, /Half points lost/);
      if (check.status === "fail") assert.match(check.advice, /points lost/);
    }
  }
});
