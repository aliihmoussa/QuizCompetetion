#!/bin/bash
# Setup script for PowerPoint Online connection
# This script helps set up ngrok tunnels and update manifest

echo "🚀 PowerPoint Online Setup"
echo "========================="
echo ""

# Check if services are running
echo "📋 Checking services..."
if pgrep -f "uvicorn.*powerpoint_server" > /dev/null; then
    echo "✅ FastAPI server is running on port 8765"
else
    echo "❌ FastAPI server is NOT running"
    echo "   Start it with: python start_powerpoint_api.sh"
    exit 1
fi

if pgrep -f "streamlit.*app.py" > /dev/null; then
    echo "✅ Streamlit app is running on port 8501"
else
    echo "⚠️  Streamlit app is NOT running (optional for add-in)"
fi

# Check if add-in server is running
if lsof -i :3000 > /dev/null 2>&1; then
    echo "✅ Add-in server is running on port 3000"
    ADDIN_SERVER_RUNNING=true
else
    echo "⚠️  Add-in server is NOT running on port 3000"
    echo "   Starting add-in server..."
    cd addin && python3 -m http.server 3000 > /dev/null 2>&1 &
    sleep 2
    ADDIN_SERVER_RUNNING=true
    echo "✅ Add-in server started"
fi

echo ""
echo "🔗 Starting ngrok tunnels..."
echo ""

# Start ngrok for API server
echo "Starting ngrok for API server (port 8765)..."
ngrok http 8765 --log=stdout > /tmp/ngrok_api.log 2>&1 &
NGROK_API_PID=$!
sleep 3

# Start ngrok for add-in server
echo "Starting ngrok for add-in server (port 3000)..."
ngrok http 3000 --log=stdout > /tmp/ngrok_addin.log 2>&1 &
NGROK_ADDIN_PID=$!
sleep 3

# Get ngrok URLs
echo ""
echo "📡 Fetching ngrok URLs..."
sleep 2

API_URL=$(curl -s http://localhost:4040/api/tunnels 2>/dev/null | grep -o 'https://[^"]*\.ngrok[^"]*' | grep -v '://[0-9]' | head -1 | sed 's|https://||')
ADDIN_URL=$(curl -s http://localhost:4041/api/tunnels 2>/dev/null | grep -o 'https://[^"]*\.ngrok[^"]*' | grep -v '://[0-9]' | head -1 | sed 's|https://||')

if [ -z "$API_URL" ]; then
    # Try single ngrok instance
    API_URL=$(curl -s http://localhost:4040/api/tunnels 2>/dev/null | grep -o 'https://[^"]*\.ngrok[^"]*' | head -1 | sed 's|https://||')
    ADDIN_URL=$API_URL
fi

if [ -z "$API_URL" ]; then
    echo "❌ Could not get ngrok URLs automatically"
    echo ""
    echo "Please run ngrok manually:"
    echo "  Terminal 1: ngrok http 8765"
    echo "  Terminal 2: ngrok http 3000"
    echo ""
    echo "Then update manifest manually with the HTTPS URLs"
    exit 1
fi

echo "✅ API Server URL: https://$API_URL"
echo "✅ Add-in Server URL: https://$ADDIN_URL"
echo ""

# Update manifest
echo "📝 Updating manifest.xml..."
cd addin/manifest

# Backup original
cp manifest.xml manifest.xml.backup

# Update URLs
sed -i "s|https://[^/]*\.ngrok[^/]*|https://$ADDIN_URL|g" manifest.xml
sed -i "s|http://localhost:3000|https://$ADDIN_URL|g" manifest.xml

echo "✅ Manifest updated with new URLs"
echo ""

# Display next steps
echo "📋 Next Steps:"
echo "=============="
echo ""
echo "1. ✅ Services are running"
echo "2. ✅ ngrok tunnels are active"
echo "3. ✅ Manifest has been updated"
echo ""
echo "4. 📤 Upload manifest to PowerPoint Online:"
echo "   - Go to: https://office.live.com/start/PowerPoint.aspx"
echo "   - Click: Insert → Add-ins → My Add-ins"
echo "   - Click: Upload My Add-in"
echo "   - Select: addin/manifest/manifest.xml"
echo "   - Or enter URL: https://$ADDIN_URL/manifest/manifest.xml"
echo ""
echo "5. ⚙️  Configure API URL in add-in:"
echo "   - Open the add-in task pane"
echo "   - Scroll to Settings section"
echo "   - Enter API URL: https://$API_URL"
echo "   - Click 'Save API URL'"
echo "   - Click 'Test Connection' to verify"
echo ""
echo "📌 Important URLs:"
echo "   - Add-in: https://$ADDIN_URL"
echo "   - API: https://$API_URL"
echo ""
echo "⚠️  Note: ngrok free URLs change on restart"
echo "   Run this script again if you restart ngrok"
echo ""
echo "To stop ngrok tunnels, press Ctrl+C or run:"
echo "  kill $NGROK_API_PID $NGROK_ADDIN_PID"

