"""Unit tests for the DocsDoctor CLI (stdlib unittest, no dependencies).

Run:  python3 -m unittest discover -s cli -v
"""

import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import docsdoctor  # noqa: E402

GOOD = """# StudyPlanner

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Build](https://img.shields.io/badge/build-passing-green.svg)

StudyPlanner is a small open-source web app that helps engineering
students plan revision sessions, track syllabus completion and stay
consistent before exams like GATE.

## Features

- Revision timetable builder
- Syllabus progress tracking
- Daily study streaks

## Installation

```bash
git clone https://github.com/example/studyplanner.git
cd studyplanner
npm install
```

## Usage

Run `npm start`, open the planner, add your subjects and exam date,
then follow the generated daily revision plan and tick off topics
as you finish them.

```bash
npm start
```

## Screenshots

![Screenshot of the StudyPlanner dashboard](docs/screenshot.png)

## Contributing

Pull requests are welcome. Please open an issue first for big changes.

## License

Distributed under the MIT License.
"""

WEAK = """studyplanner project

my project for college. it is very good project pls check.

run it somehow on your pc. open file and it works maybe.

demo at http://localhost:3000/home and screenshot ![](final2.png)

### thanks

made by me. dont copy.
"""


class AnalyzeStructureTests(unittest.TestCase):
    def test_good_readme_scores_high(self):
        score, checks = docsdoctor.analyze_structure(GOOD)
        self.assertGreaterEqual(score, 95)
        self.assertEqual(len(checks), 10)
        self.assertTrue(all(c.status == "pass" for c in checks))

    def test_weak_readme_scores_low(self):
        score, checks = docsdoctor.analyze_structure(WEAK)
        self.assertLessEqual(score, 10)
        by_id = {c.id: c for c in checks}
        self.assertEqual(by_id["title"].status, "fail")
        self.assertEqual(by_id["install"].status, "fail")
        self.assertEqual(by_id["license"].status, "fail")

    def test_empty_document_scores_zero(self):
        score, _checks = docsdoctor.analyze_structure("")
        self.assertEqual(score, 0)

    def test_warn_is_half_points(self):
        _score, checks = docsdoctor.analyze_structure("# Title\n\nA short but real description of the thing.\n")
        desc = next(c for c in checks if c.id == "description")
        self.assertEqual(desc.status, "warn")
        self.assertEqual(desc.points, desc.max / 2)

    def test_grade_bands_match_web_app(self):
        self.assertEqual(docsdoctor.grade_for(100), "Excellent")
        self.assertEqual(docsdoctor.grade_for(80), "Good")
        self.assertEqual(docsdoctor.grade_for(60), "Needs work")
        self.assertEqual(docsdoctor.grade_for(40), "Weak")
        self.assertEqual(docsdoctor.grade_for(3), "Very weak")


class CliTests(unittest.TestCase):
    def _write(self, text):
        handle = tempfile.NamedTemporaryFile(
            "w", suffix=".md", delete=False, encoding="utf-8")
        handle.write(text)
        handle.close()
        self.addCleanup(os.unlink, handle.name)
        return handle.name

    def test_exit_zero_when_passing(self):
        path = self._write(GOOD)
        with redirect_stdout(io.StringIO()) as out:
            code = docsdoctor.main([path, "--min-score", "70"])
        self.assertEqual(code, 0)
        self.assertIn("/100", out.getvalue())
        self.assertIn("PASS", out.getvalue())

    def test_exit_one_when_below_min_score(self):
        path = self._write(WEAK)
        with redirect_stdout(io.StringIO()):
            code = docsdoctor.main([path, "--min-score", "70"])
        self.assertEqual(code, 1)

    def test_exit_two_for_missing_file(self):
        with redirect_stderr(io.StringIO()):
            code = docsdoctor.main(["/nonexistent/README.md"])
        self.assertEqual(code, 2)

    def test_json_output(self):
        path = self._write(GOOD)
        with redirect_stdout(io.StringIO()) as out:
            code = docsdoctor.main([path, "--json"])
        self.assertEqual(code, 0)
        report = json.loads(out.getvalue())
        self.assertEqual(report["file"], path)
        self.assertTrue(report["passed"])
        self.assertEqual(len(report["checks"]), 10)


if __name__ == "__main__":
    unittest.main()
