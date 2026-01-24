#!/bin/bash

# Complete cleanup and fresh start script

echo "🧹 Cleaning up all services and processes..."
echo ""

# Stop Streamlit
echo "Stopping Streamlit..."
sudo lsof -ti :8501 | xargs sudo kill -9 2>/dev/null
pkill -f "streamlit run" 2>/dev/null
echo "✅ Streamlit stopped"

# Stop FastAPI
echo "Stopping FastAPI..."
sudo lsof -ti :8765 | xargs sudo kill -9 2>/dev/null
pkill -f "uvicorn api.powerpoint_server" 2>/dev/null
pkill -f "uvicorn" 2>/dev/null
echo "✅ FastAPI stopped"

# Stop ngrok
echo "Stopping ngrok..."
pkill -f "ngrok http" 2>/dev/null
pkill -f ngrok 2>/dev/null
echo "✅ ngrok stopped"

# Clean up PID files
echo "Cleaning up temporary files..."
rm -f /tmp/streamlit.pid
rm -f /tmp/fastapi.pid
rm -f /tmp/ngrok.pid
rm -f /tmp/ngrok_*.log
rm -f /tmp/ngrok_*_url.txt
rm -f /tmp/demo_urls.txt
echo "✅ Temporary files cleaned"

# Wait a moment
sleep 2

# Verify ports are free
echo ""
echo "🔍 Verifying ports are free..."
if lsof -ti :8501 > /dev/null 2>&1; then
    echo "⚠️  Port 8501 is still in use"
    lsof -ti :8501 | xargs sudo kill -9 2>/dev/null
else
    echo "✅ Port 8501 is free"
fi

if lsof -ti :8765 > /dev/null 2>&1; then
    echo "⚠️  Port 8765 is still in use"
    lsof -ti :8765 | xargs sudo kill -9 2>/dev/null
else
    echo "✅ Port 8765 is free"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ CLEANUP COMPLETE!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "All services have been stopped and ports are free."
echo ""
echo "📋 Next steps:"
echo "   1. Open Terminal 1: Start Streamlit"
echo "   2. Open Terminal 2: Start FastAPI"
echo "   3. Open Terminal 3: Start ngrok"
echo ""
echo "See MANUAL_DEMO_STEPS.md for detailed instructions."

