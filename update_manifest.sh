#!/bin/bash

# Quick script to update manifest.xml with ngrok URL
# Usage: ./update_manifest.sh [ngrok-url]

MANIFEST_FILE="addin/manifest/manifest.xml"

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo "📝 Manifest Update Script"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check if manifest exists
if [ ! -f "$MANIFEST_FILE" ]; then
    echo -e "${RED}❌ Manifest file not found: $MANIFEST_FILE${NC}"
    exit 1
fi

# Get ngrok URL
if [ -z "$1" ]; then
    # Try to get from ngrok API
    echo "🔍 Trying to get ngrok URL automatically..."
    NGROK_URL=$(curl -s http://localhost:4040/api/tunnels 2>/dev/null | \
        python3 -c "import sys, json; \
        data = json.load(sys.stdin); \
        tunnels = [t for t in data.get('tunnels', []) if t.get('config', {}).get('addr', '').endswith(':8765')]; \
        print(tunnels[0]['public_url'] if tunnels else '')" 2>/dev/null | \
        grep -E 'https://.*\.ngrok.*\.dev' | head -1)
    
    if [ -z "$NGROK_URL" ]; then
        echo -e "${YELLOW}⚠️  Could not get ngrok URL automatically${NC}"
        echo ""
        read -p "Enter your ngrok HTTPS URL: " NGROK_URL
    else
        echo -e "${GREEN}✅ Found ngrok URL: $NGROK_URL${NC}"
    fi
else
    NGROK_URL="$1"
fi

# Validate URL format
if [[ ! "$NGROK_URL" =~ ^https://.*\.ngrok.*\.(dev|io)$ ]]; then
    echo -e "${YELLOW}⚠️  Warning: URL doesn't look like a valid ngrok URL${NC}"
    echo "   URL: $NGROK_URL"
    read -p "Continue anyway? (y/n) " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Remove trailing slash if present
NGROK_URL="${NGROK_URL%/}"

# Get current URL from manifest
OLD_URL=$(grep -oP 'https://[^/]*\.ngrok[^/]*\.(dev|io)' "$MANIFEST_FILE" | head -1)

if [ -z "$OLD_URL" ]; then
    echo -e "${YELLOW}⚠️  No existing ngrok URL found in manifest${NC}"
    echo "   Will add new URL..."
else
    echo "📋 Current URL in manifest: $OLD_URL"
fi

echo "📋 New URL: $NGROK_URL"
echo ""

if [ "$OLD_URL" == "$NGROK_URL" ]; then
    echo -e "${GREEN}✅ Manifest already has the correct URL${NC}"
    exit 0
fi

# Backup manifest
BACKUP_FILE="${MANIFEST_FILE}.backup.$(date +%Y%m%d_%H%M%S)"
cp "$MANIFEST_FILE" "$BACKUP_FILE"
echo -e "${GREEN}✅ Backup created: $BACKUP_FILE${NC}"

# Update manifest
if [ ! -z "$OLD_URL" ]; then
    # Replace old URL
    sed -i "s|$OLD_URL|$NGROK_URL|g" "$MANIFEST_FILE"
    echo -e "${GREEN}✅ Replaced old URL${NC}"
fi

# Also replace any other ngrok patterns
sed -i "s|https://[^/]*\.ngrok[^/]*\.dev|$NGROK_URL|g" "$MANIFEST_FILE"
sed -i "s|https://[^/]*\.ngrok[^/]*\.io|$NGROK_URL|g" "$MANIFEST_FILE"

# Verify update
UPDATED_COUNT=$(grep -c "$NGROK_URL" "$MANIFEST_FILE" || echo "0")

if [ "$UPDATED_COUNT" -gt "0" ]; then
    echo -e "${GREEN}✅ Manifest updated successfully!${NC}"
    echo "   Found $UPDATED_COUNT occurrences of new URL"
    echo ""
    echo "📋 Next steps:"
    echo "   1. Re-upload manifest in PowerPoint Online:"
    echo "      Insert → Add-ins → Upload My Add-in"
    echo "   2. Select: $MANIFEST_FILE"
    echo "   3. Configure API URL in add-in: $NGROK_URL"
else
    echo -e "${RED}❌ Failed to update manifest${NC}"
    echo "   Restoring backup..."
    cp "$BACKUP_FILE" "$MANIFEST_FILE"
    exit 1
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

