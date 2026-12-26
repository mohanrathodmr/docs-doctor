#!/usr/bin/env bash
# DocsDoctor CLI installer — copies cli/docsdoctor.py to a bin directory
# as `docsdoctor`. No downloads, no dependencies (Python 3.8+ stdlib only).
#
#   ./install.sh              # installs to ~/.local/bin
#   PREFIX=/usr/local ./install.sh   # installs to /usr/local/bin (may need sudo)
set -euo pipefail

PREFIX="${PREFIX:-$HOME/.local}"
BIN_DIR="$PREFIX/bin"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE="$SCRIPT_DIR/cli/docsdoctor.py"

if ! command -v python3 >/dev/null 2>&1; then
  echo "install.sh: python3 not found. Install Python 3.8+ first." >&2
  exit 1
fi
if [ ! -f "$SOURCE" ]; then
  echo "install.sh: $SOURCE not found — run this from the DocsDoctor repo." >&2
  exit 1
fi

mkdir -p "$BIN_DIR"
install -m 0755 "$SOURCE" "$BIN_DIR/docsdoctor"
echo "Installed: $BIN_DIR/docsdoctor"

case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "Note: $BIN_DIR is not on your PATH. Add it, e.g.:"
     echo "  export PATH=\"$BIN_DIR:\$PATH\"" ;;
esac

echo "Try it:  docsdoctor README.md --min-score 70"
