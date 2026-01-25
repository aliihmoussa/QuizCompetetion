#!/bin/bash

# Setup script for ngrok tunnels for PowerPoint integration
# This script helps set up both required ngrok tunnels

echo "🚀 Setting up ngrok tunnels for PowerPoint integration..."
echo ""

# Check if ngrok is installed
if ! command -v ngrok &> /dev/null; then
    echo "❌ ngrok is not installed."
    echo "   Install from: https://ngrok.com/download"
    exit 1
fi

# Check if ngrok is configured
if ! ngrok config check &> /dev/null; then
    echo "⚠️  ngrok is not configured with authtoken."
    echo ""
    echo "To configure:"
    echo "1. Sign up at: https://dashboard.ngrok.com/signup"
    echo "2. Get your authtoken from: https://dashboard.ngrok.com/get-started/your-authtoken"
    echo "3. Run: ngrok config add-authtoken YOUR_AUTH_TOKEN"
    echo ""
    read -p "Do you want to configure ngrok now? (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        read -p "Enter your ngrok authtoken: " authtoken
        ngrok config add-authtoken "$authtoken"
        if [ $? -eq 0 ]; then
            echo "✅ ngrok configured successfully!"
        else
            echo "❌ Failed to configure ngrok"
            exit 1
        fi
    else
        echo "Please configure ngrok first, then run this script again."
        exit 1
    fi
fi

echo "✅ ngrok is configured"
echo ""

# Extract existing ngrok URL from manifest
MANIFEST_FILE="addin/manifest/manifest.xml"
if [ -f "$MANIFEST_FILE" ]; then
    EXISTING_NGROK_URL=$(grep -oP 'https://[^/]*\.ngrok[^/]*\.dev' "$MANIFEST_FILE" | head -1)
    if [ ! -z "$EXISTING_NGROK_URL" ]; then
        echo "📋 Found existing ngrok URL in manifest:"
        echo "   $EXISTING_NGROK_URL"
        echo ""
        echo "ℹ️  Note: Free ngrok accounts get new URLs each time."
        echo "   If you have a reserved domain, we'll use it."
        echo "   Otherwise, we'll update the manifest with new URLs."
        echo ""
    fi
fi

# Check if ports are in use
if lsof -ti :3000 > /dev/null 2>&1; then
    echo "✅ Port 3000 is in use (add-in server running)"
else
    echo "⚠️  Port 3000 is not in use - make sure add-in server is running!"
    echo "   Start with: cd addin && python3 -m http.server 3000 &"
    echo "   Or via Docker: docker-compose up addin-server"
    echo ""
fi

if lsof -ti :8765 > /dev/null 2>&1; then
    echo "✅ Port 8765 is in use (API server running)"
else
    echo "⚠️  Port 8765 is not in use - make sure API server is running!"
    echo "   Start with: docker-compose up powerpoint-api"
    echo "   Or manually: python features/powerpoint/powerpoint_server.py"
    echo ""
fi

# Check if ngrok tunnels are already running
if pgrep -f "ngrok http 3000" > /dev/null; then
    echo "⚠️  ngrok tunnel for port 3000 is already running"
    read -p "   Kill existing tunnel and restart? (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        pkill -f "ngrok http 3000"
        sleep 1
    else
        echo "   Using existing tunnel..."
        EXISTING_3000=true
    fi
fi

if pgrep -f "ngrok http 8765" > /dev/null; then
    echo "⚠️  ngrok tunnel for port 8765 is already running"
    read -p "   Kill existing tunnel and restart? (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        pkill -f "ngrok http 8765"
        sleep 1
    else
        echo "   Using existing tunnel..."
        EXISTING_8765=true
    fi
fi

echo ""
echo "Starting ngrok tunnels..."
echo ""

# Function to start tunnel in background and capture URL
start_tunnel() {
    local port=$1
    local name=$2
    
    echo "Starting $name tunnel (port $port)..."
    
    # Start ngrok in background
    ngrok http $port --log=stdout > /tmp/ngrok_${port}.log 2>&1 &
    local ngrok_pid=$!
    
    # Wait for ngrok to start
    sleep 3
    
    # Try to get URL from ngrok API
    local url=""
    for i in {1..10}; do
        sleep 1
        url=$(curl -s http://localhost:4040/api/tunnels 2>/dev/null | \
              python3 -c "import sys, json; data = json.load(sys.stdin); \
              tunnels = [t for t in data.get('tunnels', []) if t.get('config', {}).get('addr', '').endswith(':$port')]; \
              print(tunnels[0]['public_url'] if tunnels else '')" 2>/dev/null | \
              grep -E 'https://.*\.ngrok.*\.dev' | head -1)
        
        if [ ! -z "$url" ]; then
            break
        fi
    done
    
    if [ -z "$url" ]; then
        echo "   ⚠️  Could not automatically get URL. Check ngrok web interface: http://localhost:4040"
        echo "   PID: $ngrok_pid"
        return 1
    else
        echo "   ✅ $name URL: $url"
        echo "$url" > /tmp/ngrok_${port}_url.txt
        echo "$ngrok_pid" > /tmp/ngrok_${port}_pid.txt
        return 0
    fi
}

# Start add-in server tunnel (port 3000) if not already running
if [ "$EXISTING_3000" != "true" ]; then
    start_tunnel 3000 "Add-in Server"
else
    echo "Using existing tunnel for port 3000"
    # Try to get URL from existing tunnel
    sleep 2
    ADDIN_URL_TEMP=$(curl -s http://localhost:4040/api/tunnels 2>/dev/null | \
          python3 -c "import sys, json; data = json.load(sys.stdin); \
          tunnels = [t for t in data.get('tunnels', []) if t.get('config', {}).get('addr', '').endswith(':3000')]; \
          print(tunnels[0]['public_url'] if tunnels else '')" 2>/dev/null)
    if [ ! -z "$ADDIN_URL_TEMP" ]; then
        echo "$ADDIN_URL_TEMP" > /tmp/ngrok_3000_url.txt
        echo "   ✅ Found existing URL: $ADDIN_URL_TEMP"
    fi
fi

# Wait a moment
sleep 2

# Start API server tunnel (port 8765) if not already running
if [ "$EXISTING_8765" != "true" ]; then
    start_tunnel 8765 "API Server"
else
    echo "Using existing tunnel for port 8765"
    # Try to get URL from existing tunnel (might be on different port if multiple tunnels)
    sleep 2
    API_URL_TEMP=$(curl -s http://localhost:4040/api/tunnels 2>/dev/null | \
          python3 -c "import sys, json; data = json.load(sys.stdin); \
          tunnels = [t for t in data.get('tunnels', []) if t.get('config', {}).get('addr', '').endswith(':8765')]; \
          print(tunnels[0]['public_url'] if tunnels else '')" 2>/dev/null)
    if [ ! -z "$API_URL_TEMP" ]; then
        echo "$API_URL_TEMP" > /tmp/ngrok_8765_url.txt
        echo "   ✅ Found existing URL: $API_URL_TEMP"
    fi
fi

echo ""
echo "⏳ Waiting for tunnels to stabilize..."
sleep 3

# Get URLs
ADDIN_URL=$(cat /tmp/ngrok_3000_url.txt 2>/dev/null || echo "")
API_URL=$(cat /tmp/ngrok_8765_url.txt 2>/dev/null || echo "")

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "📋 NGROK TUNNELS SETUP"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

if [ ! -z "$ADDIN_URL" ]; then
    echo "✅ Add-in Server Tunnel:"
    echo "   URL: $ADDIN_URL"
    echo "   → http://localhost:3000"
    echo ""
else
    echo "⚠️  Add-in Server Tunnel: Check http://localhost:4040"
    echo ""
fi

if [ ! -z "$API_URL" ]; then
    echo "✅ API Server Tunnel:"
    echo "   URL: $API_URL"
    echo "   → http://localhost:8765"
    echo ""
else
    echo "⚠️  API Server Tunnel: Check http://localhost:4040"
    echo ""
fi

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Update manifest if add-in URL is available and different
if [ ! -z "$ADDIN_URL" ]; then
    if [ "$ADDIN_URL" != "$EXISTING_NGROK_URL" ]; then
        echo "📝 Updating manifest.xml with new add-in URL..."
        echo "   Old: $EXISTING_NGROK_URL"
        echo "   New: $ADDIN_URL"
        # Backup manifest first
        cp "$MANIFEST_FILE" "${MANIFEST_FILE}.backup"
        # Replace all occurrences
        sed -i "s|$EXISTING_NGROK_URL|$ADDIN_URL|g" "$MANIFEST_FILE"
        sed -i "s|https://[^/]*\.ngrok[^/]*\.dev|$ADDIN_URL|g" "$MANIFEST_FILE"
        sed -i "s|http://localhost:3000|$ADDIN_URL|g" "$MANIFEST_FILE"
        echo "✅ Manifest updated (backup saved to ${MANIFEST_FILE}.backup)"
        echo ""
        echo "⚠️  IMPORTANT: Re-upload manifest in PowerPoint Online!"
        echo "   Go to: Insert → Add-ins → Upload My Add-in"
        echo "   Upload: $MANIFEST_FILE"
        echo ""
    else
        echo "✅ Manifest already has correct URL: $ADDIN_URL"
        echo ""
    fi
fi

# Instructions
echo "📋 NEXT STEPS:"
echo ""
if [ ! -z "$ADDIN_URL" ] && [ "$ADDIN_URL" != "$EXISTING_NGROK_URL" ]; then
    echo "1. Re-upload manifest in PowerPoint Online:"
    echo "   - Go to: Insert → Add-ins → Upload My Add-in"
    echo "   - Click 'Browse...' and select: addin/manifest/manifest.xml"
    echo "   - Or use URL: $ADDIN_URL/manifest.xml"
    echo ""
else
    echo "1. Manifest URL is up to date: $ADDIN_URL"
    echo ""
fi

if [ ! -z "$API_URL" ]; then
    echo "2. Configure API URL in PowerPoint add-in:"
    echo "   - Open PowerPoint add-in (Insert → Add-ins → Quiz Platform)"
    echo "   - Open task pane (click 'Quiz Settings' button)"
    echo "   - Scroll to 'Settings' section"
    echo "   - Enter API URL: $API_URL"
    echo "   - Click 'Save API URL'"
    echo "   - Verify connection works"
    echo ""
fi
echo "3. Both tunnels are running in background"
echo "   - View status: http://localhost:4040 (add-in tunnel)"
echo "   - View status: http://localhost:4041 (API tunnel, if separate)"
echo ""
echo "4. To stop tunnels:"
echo "   - pkill ngrok"
echo "   - Or: kill \$(cat /tmp/ngrok_3000_pid.txt) \$(cat /tmp/ngrok_8765_pid.txt)"
echo ""

# Save URLs to file for easy reference
cat > /tmp/ngrok_urls.txt << EOF
Add-in Server URL: $ADDIN_URL
API Server URL: $API_URL

Generated: $(date)
EOF

echo "✅ URLs saved to: /tmp/ngrok_urls.txt"
echo ""
echo "🎉 Setup complete! You can now use PowerPoint add-in."

