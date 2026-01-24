#!/bin/bash

# Stop all services for clean restart

echo "🛑 Stopping all services..."
echo ""

# Stop Streamlit
echo "Stopping Streamlit (port 8501)..."
sudo lsof -ti :8501 | xargs sudo kill -9 2>/dev/null && echo "✅ Stopped Streamlit" || echo "⚠️  No Streamlit process found"

# Stop FastAPI
echo "Stopping FastAPI (port 8765)..."
sudo lsof -ti :8765 | xargs sudo kill -9 2>/dev/null && echo "✅ Stopped FastAPI" || echo "⚠️  No FastAPI process found"

# Stop ngrok
echo "Stopping ngrok..."
pkill -f "ngrok http" 2>/dev/null && echo "✅ Stopped ngrok" || echo "⚠️  No ngrok process found"

# Also kill by process name
pkill -f "streamlit run" 2>/dev/null
pkill -f "uvicorn api.powerpoint_server" 2>/dev/null

echo ""
echo "✅ All services stopped!"
echo ""
echo "You can now start services manually in separate terminals."

