#!/bin/bash

# ============================================
# Camoufox Setup Script
# Downloads the Camoufox browser used by webmcp
# ============================================

set -e  # Exit on error

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "Installing Camoufox..."
npx camoufox-js fetch

echo ""
echo "Camoufox installed successfully."
echo "BrowserManager will download it automatically on first launch if missing."
