#!/usr/bin/env python3
"""DocsDoctor CLI — score a README from the terminal or CI.

A dependency-free Python port of the structure scoring in
``assets/js/analyzer.js``: the same ten checks, the same 100 points,
the same pass/warn/fail rules (pass = full points, warn = half,
fail = 0). The browser app remains the full tool (link/format
issues, readability, fix generator); this CLI is the gate you can
run in a pipeline.

Usage:
    docsdoctor README.md                 # human-readable report
    docsdoctor README.md --min-score 70  # CI gate (default: 70)
    docsdoctor README.md --json          # machine-readable report
    cat README.md | docsdoctor -         # read from stdin

Exit codes:
    0  every file scored at or above --min-score
    1  at least one file scored below --min-score
    2  a file could not be read (or bad arguments)

Python 3.8+ standard library only. MIT licensed, like the project.
"""

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass

CHECKS = [
    ("title", "Title (H1)", 10),
    ("description", "Description", 10),
    ("badges", "Badges", 5),
    ("features", "Features section", 10),
    ("install", "Installation", 15),
    ("usage", "Usage", 15),
    ("examples", "Code examples", 10),
    ("screenshots", "Screenshots / images", 5),
    ("contributing", "Contributing", 10),
    ("license", "License", 10),
]
MAX_BY_ID = {check_id: maximum for check_id, _label, maximum in CHECKS}
LABEL_BY_ID = {check_id: label for check_id, label, _maximum in CHECKS}

HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")
LINK_RE = re.compile(r"(!?)\[([^\]]*)\]\(([^)]*)\)")
BADGE_RE = re.compile(
    r"shields\.io|badge|img\.shields|badgen\.net|codecov|travis|circleci"
    r"|github\.com/[^)]*/actions",
    re.IGNORECASE,
)
LIST_ITEM_RE = re.compile(r"^\s*(?:[-*+]|\d+[.)])\s+", re.MULTILINE)
LICENSE_NAME_RE = re.compile(r"\b(MIT|Apache(?:\s*2\.0)?|GPL(?:v[23])?|BSD|ISC|MPL|Unlicense)\b")


@dataclass
class CheckResult:
    """One structure check: status, points earned, and what was found."""

    id: str
    label: str
    status: str  # "pass" | "warn" | "fail"
    points: float
    max: int
    found: str


def _result(check_id, status, found):
    maximum = MAX_BY_ID[check_id]
    points = maximum if status == "pass" else maximum / 2 if status == "warn" else 0
    return CheckResult(check_id, LABEL_BY_ID[check_id], status, points, maximum, found)


def _lines(md):
    return md.replace("\r\n", "\n").replace("\r", "\n").split("\n")


def _code_flags(lines):
    """True for lines inside (or delimiting) a fenced code block."""
    flags, in_code = [], False
    for line in lines:
        if FENCE_RE.match(line):
            flags.append(True)
            in_code = not in_code
        else:
            flags.append(in_code)
    return flags


def parse_headings(md):
    """Return [{level, text, line}] for ATX headings outside code fences."""
    lines, flags, headings = _lines(md), None, []
    flags = _code_flags(lines)
    for i, line in enumerate(lines):
        if flags[i]:
            continue
        match = HEADING_RE.match(line)
        if match:
            headings.append({
                "level": len(match.group(1)),
                "text": re.sub(r"[*_`]", "", match.group(2)).strip(),
                "line": i + 1,
            })
    return headings


def parse_sections(md):
    """Split markdown into sections keyed by heading; preamble heading is ''."""
    lines = _lines(md)
    flags = _code_flags(lines)
    sections = [{"heading": "", "level": 0, "line": 1, "body": []}]
    for i, line in enumerate(lines):
        match = None if flags[i] else HEADING_RE.match(line)
        if match:
            sections.append({
                "heading": re.sub(r"[*_`]", "", match.group(2)).strip(),
                "level": len(match.group(1)),
                "line": i + 1,
                "body": [],
            })
        else:
            sections[-1]["body"].append(line)
    for section in sections:
        section["text"] = "\n".join(section["body"]).strip()
    return sections


def _find_section(sections, keywords):
    for section in sections:
        heading = section["heading"].lower()
        if any(keyword in heading for keyword in keywords):
            return section
    return None


def extract_links(md):
    """Return markdown links/images outside code fences as dicts."""
    lines = _lines(md)
    flags = _code_flags(lines)
    links = []
    for i, line in enumerate(lines):
        if flags[i]:
            continue
        for match in LINK_RE.finditer(line):
            raw_target = match.group(3).strip()
            target = raw_target.split()[0].strip("<>") if raw_target.split() else ""
            links.append({
                "text": match.group(2),
                "target": target,
                "is_image": match.group(1) == "!",
                "line": i + 1,
            })
    return links


def count_code_blocks(md):
    fences = len(re.findall(r"^\s*(```|~~~)", md, re.MULTILINE))
    return fences // 2


def first_paragraph(md):
    """First prose paragraph, skipping headings, badges and lists."""
    lines = _lines(md)
    flags = _code_flags(lines)
    buf = []
    for i, raw in enumerate(lines):
        if flags[i]:
            continue
        line = raw.strip()
        if not line:
            if buf:
                break
            continue
        if re.match(r"^#{1,6}\s", line):
            if buf:
                break
            continue
        if re.match(r"^!\[.*\]\(.*\)$", line) or re.match(r"^\[!\[.*\]\(.*\)\]\(.*\)$", line):
            continue
        if re.match(r"^[-*+>]\s", line) or line.startswith("|"):
            if buf:
                break
            continue
        buf.append(re.sub(r"[*_`]", "", re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", line)))
    return " ".join(buf).strip()


def analyze_structure(md):
    """Score markdown structure. Returns (score:int, checks:[CheckResult]).

    Mirrors ``analyzeStructure`` in assets/js/analyzer.js check for check,
    so the CLI and the web app agree on the same document.
    """
    text = md or ""
    headings = parse_headings(text)
    sections = parse_sections(text)
    links = extract_links(text)
    images = [link for link in links if link["is_image"]]
    badges = [img for img in images if BADGE_RE.search(img["target"])]
    plain_images = [img for img in images if not BADGE_RE.search(img["target"])]
    code_blocks = count_code_blocks(text)
    h1s = [h for h in headings if h["level"] == 1]
    checks = []

    # Title
    if len(h1s) == 1:
        checks.append(_result("title", "pass",
                              f'H1 title: "{h1s[0]["text"]}" (line {h1s[0]["line"]}).'))
    elif len(h1s) > 1:
        checks.append(_result("title", "warn",
                              f"{len(h1s)} H1 headings found; keep exactly one title."))
    elif headings and headings[0]["level"] == 2:
        checks.append(_result("title", "warn",
                              f'First heading is H2 ("{headings[0]["text"]}"); '
                              "promote the title to H1."))
    else:
        checks.append(_result("title", "fail", "No '# Title' heading found."))

    # Description
    desc = first_paragraph(text)
    if len(desc) >= 80:
        checks.append(_result("description", "pass",
                              f"Opening paragraph is {len(desc)} characters."))
    elif len(desc) >= 30:
        checks.append(_result("description", "warn",
                              f"Opening paragraph is only {len(desc)} characters; "
                              "aim for 80+ explaining what and why."))
    else:
        checks.append(_result("description", "fail",
                              f"Opening text is too short ({len(desc)} characters)."
                              if desc else "No description paragraph found."))

    # Badges
    if len(badges) >= 2:
        checks.append(_result("badges", "pass", f"{len(badges)} badge images found."))
    elif len(badges) == 1:
        checks.append(_result("badges", "warn", "Only 1 badge found."))
    else:
        checks.append(_result("badges", "fail",
                              "No badges (license / build / version) found."))

    # Features
    features = _find_section(sections, ["feature", "what it does", "highlights"])
    feature_items = len(LIST_ITEM_RE.findall(features["text"])) if features else 0
    if features and feature_items >= 3:
        checks.append(_result("features", "pass",
                              f"Features section with {feature_items} list items."))
    elif features:
        checks.append(_result("features", "warn",
                              "Features section exists but lists fewer than 3 items."))
    elif len(LIST_ITEM_RE.findall(text)) >= 3:
        checks.append(_result("features", "warn",
                              "A list exists but there is no Features heading."))
    else:
        checks.append(_result("features", "fail", "No Features section found."))

    # Installation
    install = _find_section(sections, ["install", "setup", "getting started", "quick start"])
    if install and re.search(r"```|~~~", install["text"]):
        checks.append(_result("install", "pass",
                              f'"{install["heading"]}" section includes command code block(s).'))
    elif install:
        checks.append(_result("install", "warn",
                              f'"{install["heading"]}" section has no code block with commands.'))
    elif re.search(r"npm install|pip install|git clone|yarn add", text, re.IGNORECASE):
        checks.append(_result("install", "warn",
                              "Install commands appear, but there is no Install heading."))
    else:
        checks.append(_result("install", "fail", "No installation instructions found."))

    # Usage
    usage = _find_section(sections, ["usage", "how to use", "how it works",
                                     "documentation", "guide"])
    if usage and len(usage["text"]) >= 80:
        checks.append(_result("usage", "pass",
                              f'"{usage["heading"]}" section ({len(usage["text"])} characters).'))
    elif usage:
        checks.append(_result("usage", "warn",
                              f'"{usage["heading"]}" section is thin '
                              f'({len(usage["text"])} characters).'))
    else:
        checks.append(_result("usage", "fail", "No Usage section found."))

    # Code examples
    if code_blocks >= 2:
        checks.append(_result("examples", "pass", f"{code_blocks} fenced code blocks found."))
    elif code_blocks == 1:
        checks.append(_result("examples", "warn",
                              "Only 1 code block; add a usage example too."))
    else:
        checks.append(_result("examples", "fail", "No fenced code blocks found."))

    # Screenshots
    shot_section = _find_section(sections, ["screenshot", "demo", "preview", "gallery"])
    shot_image = next(
        (img for img in plain_images
         if re.search(r"screenshot|demo|preview|screen",
                      img["text"] + " " + img["target"], re.IGNORECASE)),
        None,
    )
    if shot_section or shot_image:
        checks.append(_result("screenshots", "pass",
                              f'"{shot_section["heading"]}" section found.'
                              if shot_section else f'Screenshot image: {shot_image["target"]}'))
    elif plain_images:
        checks.append(_result("screenshots", "warn",
                              f"{len(plain_images)} image(s) found, but none labelled "
                              "as a screenshot/demo."))
    else:
        checks.append(_result("screenshots", "fail", "No screenshots or images found."))

    # Contributing
    contrib = _find_section(sections, ["contribut"])
    contrib_link = next((l for l in links if re.search(r"CONTRIBUTING", l["target"], re.I)), None)
    if contrib or contrib_link:
        checks.append(_result("contributing", "pass",
                              "Contributing section found." if contrib
                              else f'Links to {contrib_link["target"]}.'))
    elif re.search(r"contribut", text, re.IGNORECASE):
        checks.append(_result("contributing", "warn",
                              "Contributing is mentioned but has no section or link."))
    else:
        checks.append(_result("contributing", "fail", "No Contributing section or link."))

    # License
    license_section = _find_section(sections, ["license", "licence"])
    license_name = LICENSE_NAME_RE.search(text)
    if license_section and license_name:
        checks.append(_result("license", "pass",
                              f"License section names {license_name.group(1)}."))
    elif license_section or license_name:
        checks.append(_result("license", "warn",
                              "License section does not name a license."
                              if license_section else
                              f"{license_name.group(1)} mentioned without a License section."))
    else:
        checks.append(_result("license", "fail", "No license information found."))

    score = round(sum(check.points for check in checks))
    return score, checks


def grade_for(score):
    """Same grade bands as the web app."""
    if score >= 90:
        return "Excellent"
    if score >= 75:
        return "Good"
    if score >= 55:
        return "Needs work"
    if score >= 35:
        return "Weak"
    return "Very weak"


def format_report(name, score, checks, min_score):
    lines = [f"{name}: {score}/100 ({grade_for(score)}) — "
             f"{'PASS' if score >= min_score else 'FAIL'} (min {min_score})"]
    for check in checks:
        points = int(check.points) if float(check.points).is_integer() else check.points
        lines.append(f"  [{check.status.upper():4}] {check.label:<24} "
                     f"{points:>4}/{check.max:<3} {check.found}")
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(
        prog="docsdoctor",
        description="Score README structure (10 checks, 100 points). "
                    "Exit 1 if any file scores below --min-score.",
    )
    parser.add_argument("files", nargs="+", metavar="FILE",
                        help="markdown file(s) to score; '-' reads stdin")
    parser.add_argument("--min-score", type=int, default=70, metavar="N",
                        help="minimum passing score, 0-100 (default: 70)")
    parser.add_argument("--json", action="store_true",
                        help="print a JSON report instead of text")
    args = parser.parse_args(argv)
    if not 0 <= args.min_score <= 100:
        parser.error("--min-score must be between 0 and 100")

    reports, exit_code = [], 0
    for path in args.files:
        try:
            if path == "-":
                text, name = sys.stdin.read(), "<stdin>"
            else:
                with open(path, encoding="utf-8", errors="replace") as handle:
                    text, name = handle.read(), path
        except OSError as error:
            print(f"docsdoctor: cannot read {path}: {error.strerror or error}",
                  file=sys.stderr)
            return 2
        score, checks = analyze_structure(text)
        passed = score >= args.min_score
        if not passed:
            exit_code = 1
        reports.append({
            "file": name,
            "score": score,
            "grade": grade_for(score),
            "min_score": args.min_score,
            "passed": passed,
            "checks": [asdict(check) for check in checks],
        })

    if args.json:
        print(json.dumps(reports if len(reports) > 1 else reports[0], indent=2))
    else:
        for report in reports:
            checks = [CheckResult(**check) for check in report["checks"]]
            print(format_report(report["file"], report["score"], checks,
                                args.min_score))
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
