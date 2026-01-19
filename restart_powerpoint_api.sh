#!/bin/bash
# Restart PowerPoint API server to load static file serving

echo "🔄 Restarting PowerPoint API Server..."

# Find and kill existing server
PID=$(pgrep -f "uvicorn.*powerpoint_server" | head -1)
if [ ! -z "$PID" ]; then
    echo "Stopping existing server (PID: $PID)..."
    sudo kill $PID 2>/dev/null || kill $PID 2>/dev/null
    sleep 2
fi

# Start new server
echo "Starting new server..."
cd "$(dirname "$0")"
nohup python3 -m uvicorn api.powerpoint_server:app --host 0.0.0.0 --port 8765 > /tmp/powerpoint_api.log 2>&1 &

sleep 3

# Check if server started
if pgrep -f "uvicorn.*powerpoint_server" > /dev/null; then
    echo "✅ Server restarted successfully"
    echo "📋 Testing endpoints..."
    curl -s http://localhost:8765/powerpoint/status | python3 -m json.tool
    echo ""
    echo "📁 Testing static files..."
    curl -s -o /dev/null -w "taskpane.html: %{http_code}\n" http://localhost:8765/taskpane.html
    curl -s -o /dev/null -w "components/auth-section.html: %{http_code}\n" http://localhost:8765/components/auth-section.html
    curl -s -o /dev/null -w "src/js/component-loader.js: %{http_code}\n" http://localhost:8765/src/js/component-loader.js
else
    echo "❌ Server failed to start. Check logs: /tmp/powerpoint_api.log"
    tail -20 /tmp/powerpoint_api.log
fi

