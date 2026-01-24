#!/bin/bash
# Simple HTTP server for Office.js add-in development
# This serves the add-in files on port 3000

cd "$(dirname "$0")"
echo "Starting Office.js add-in server on http://localhost:3000"
echo "Press Ctrl+C to stop"
python3 -m http.server 3000










