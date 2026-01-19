#!/bin/bash

# Simple script to start both ngrok tunnels in separate terminals
# This opens two terminal windows, one for each tunnel

echo "🚀 Starting ngrok tunnels for PowerPoint integration..."
echo ""

# Check if ngrok is configured
if ! ngrok config check &> /dev/null; then
    echo "❌ ngrok is not configured."
    echo "   Run: ngrok config add-authtoken YOUR_AUTH_TOKEN"
    echo "   Or run: ./setup_ngrok.sh"
    exit 1
fi

# Function to start tunnel in new terminal
start_tunnel_terminal() {
    local port=$1
    local name=$2
    
    if command -v gnome-terminal &> /dev/null; then
        gnome-terminal --title="ngrok: $name (port $port)" -- bash -c "echo 'Starting ngrok for $name (port $port)...'; ngrok http $port; exec bash" &
    elif command -v xterm &> /dev/null; then
        xterm -title "ngrok: $name (port $port)" -e "echo 'Starting ngrok for $name (port $port)...'; ngrok http $port; exec bash" &
    elif command -v konsole &> /dev/null; then
        konsole --new-tab -e bash -c "echo 'Starting ngrok for $name (port $port)...'; ngrok http $port; exec bash" &
    else
        echo "⚠️  Could not open new terminal. Starting in background..."
        ngrok http $port > /tmp/ngrok_${port}.log 2>&1 &
        echo "   Check logs: tail -f /tmp/ngrok_${port}.log"
        echo "   Or visit: http://localhost:4040"
    fi
}

# Start add-in server tunnel
echo "Starting add-in server tunnel (port 3000)..."
start_tunnel_terminal 3000 "Add-in Server"

sleep 2

# Start API server tunnel  
echo "Starting API server tunnel (port 8765)..."
start_tunnel_terminal 8765 "API Server"

echo ""
echo "✅ Both tunnels starting in separate terminals"
echo ""
echo "📋 Next steps:"
echo "1. Copy the HTTPS URLs from the terminal windows"
echo "2. Update manifest.xml with add-in URL (if needed)"
echo "3. Configure API URL in PowerPoint add-in Settings"
echo ""
echo "💡 Tip: You can also view tunnel status at:"
echo "   - http://localhost:4040 (first tunnel)"
echo "   - http://localhost:4041 (second tunnel, if available)"
echo ""

