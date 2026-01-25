#!/bin/bash

# Quick script to check ngrok tunnel status and extract URLs

echo "🔍 Checking ngrok tunnel status..."
echo ""

# Check if ngrok is running
if ! pgrep -x ngrok > /dev/null; then
    echo "❌ No ngrok processes running"
    echo ""
    echo "To start tunnels, run:"
    echo "  ./setup_ngrok.sh"
    exit 1
fi

echo "✅ ngrok is running"
echo ""

# Try to get tunnel info from ngrok API
# Check multiple possible ports (4040, 4041, etc.)
for port in 4040 4041 4042; do
    TUNNELS_JSON=$(curl -s http://localhost:${port}/api/tunnels 2>/dev/null)
    if [ ! -z "$TUNNELS_JSON" ]; then
        echo "📡 Found ngrok web interface on port $port"
        echo ""
        
        # Extract tunnel URLs
        ADDIN_URL=$(echo "$TUNNELS_JSON" | python3 -c "
import sys, json
try:
    data = json.load(sys.stdin)
    for tunnel in data.get('tunnels', []):
        addr = tunnel.get('config', {}).get('addr', '')
        if addr.endswith(':3000'):
            print(tunnel.get('public_url', ''))
            break
except:
    pass
" 2>/dev/null)
        
        API_URL=$(echo "$TUNNELS_JSON" | python3 -c "
import sys, json
try:
    data = json.load(sys.stdin)
    for tunnel in data.get('tunnels', []):
        addr = tunnel.get('config', {}).get('addr', '')
        if addr.endswith(':8765'):
            print(tunnel.get('public_url', ''))
            break
except:
    pass
" 2>/dev/null)
        
        echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
        echo "📋 ACTIVE NGROK TUNNELS"
        echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
        echo ""
        
        if [ ! -z "$ADDIN_URL" ]; then
            echo "✅ Add-in Server (port 3000):"
            echo "   $ADDIN_URL"
            echo ""
        else
            echo "⚠️  Add-in Server (port 3000): Not found"
            echo ""
        fi
        
        if [ ! -z "$API_URL" ]; then
            echo "✅ API Server (port 8765):"
            echo "   $API_URL"
            echo ""
        else
            echo "⚠️  API Server (port 8765): Not found"
            echo ""
        fi
        
        echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
        echo ""
        
        # Check manifest
        MANIFEST_FILE="addin/manifest/manifest.xml"
        if [ -f "$MANIFEST_FILE" ]; then
            MANIFEST_URL=$(grep -oP 'https://[^/]*\.ngrok[^/]*\.dev' "$MANIFEST_FILE" | head -1)
            if [ ! -z "$MANIFEST_URL" ]; then
                echo "📄 Manifest URL: $MANIFEST_URL"
                if [ ! -z "$ADDIN_URL" ] && [ "$MANIFEST_URL" != "$ADDIN_URL" ]; then
                    echo "   ⚠️  Mismatch! Manifest has different URL than active tunnel"
                    echo "   Run: ./setup_ngrok.sh to update manifest"
                else
                    echo "   ✅ Matches active tunnel"
                fi
                echo ""
            fi
        fi
        
        # Instructions
        if [ ! -z "$API_URL" ]; then
            echo "📋 Configuration Status:"
            echo ""
            echo "1. Manifest: $([ ! -z "$ADDIN_URL" ] && echo "✅ Up to date" || echo "⚠️  Needs update")"
            echo "2. API URL in add-in: Check PowerPoint add-in Settings"
            echo ""
            echo "💡 To configure API URL in PowerPoint:"
            echo "   - Open add-in task pane"
            echo "   - Go to Settings section"
            echo "   - Enter: $API_URL"
            echo "   - Click 'Save API URL'"
            echo ""
        fi
        
        # Save URLs
        cat > /tmp/ngrok_urls.txt << EOF
Add-in Server URL: $ADDIN_URL
API Server URL: $API_URL

Checked: $(date)
EOF
        echo "✅ URLs saved to: /tmp/ngrok_urls.txt"
        
        exit 0
    fi
done

echo "⚠️  Could not connect to ngrok web interface"
echo "   Tunnels might be starting up, or running on different port"
echo ""
echo "View all ngrok processes:"
ps aux | grep ngrok | grep -v grep

