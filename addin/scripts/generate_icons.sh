#!/bin/bash
# Generate PNG icons from SVG for PowerPoint add-in
# Requires: ImageMagick (convert command) or Inkscape

SVG_FILE="assets/icon.svg"
ASSETS_DIR="assets"

# Check if ImageMagick is available
if command -v convert &> /dev/null; then
    echo "Using ImageMagick to generate icons..."
    
    # Generate icons in required sizes
    convert -background none "$SVG_FILE" -resize 16x16 "${ASSETS_DIR}/icon-16.png"
    convert -background none "$SVG_FILE" -resize 32x32 "${ASSETS_DIR}/icon-32.png"
    convert -background none "$SVG_FILE" -resize 64x64 "${ASSETS_DIR}/icon-64.png"
    convert -background none "$SVG_FILE" -resize 80x80 "${ASSETS_DIR}/icon-80.png"
    
    echo "Icons generated successfully!"
    
# Check if Inkscape is available
elif command -v inkscape &> /dev/null; then
    echo "Using Inkscape to generate icons..."
    
    inkscape --export-type=png --export-filename="${ASSETS_DIR}/icon-16.png" --export-width=16 --export-height=16 "$SVG_FILE"
    inkscape --export-type=png --export-filename="${ASSETS_DIR}/icon-32.png" --export-width=32 --export-height=32 "$SVG_FILE"
    inkscape --export-type=png --export-filename="${ASSETS_DIR}/icon-64.png" --export-width=64 --export-height=64 "$SVG_FILE"
    inkscape --export-type=png --export-filename="${ASSETS_DIR}/icon-80.png" --export-width=80 --export-height=80 "$SVG_FILE"
    
    echo "Icons generated successfully!"
    
else
    echo "Error: Neither ImageMagick nor Inkscape found."
    echo "Please install one of them:"
    echo "  - ImageMagick: sudo apt-get install imagemagick"
    echo "  - Inkscape: sudo apt-get install inkscape"
    echo ""
    echo "Or use an online SVG to PNG converter with the icon.svg file"
    exit 1
fi

