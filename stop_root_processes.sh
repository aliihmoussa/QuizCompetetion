#!/bin/bash
# Stop root processes - run with: sudo ./stop_root_processes.sh

echo "Stopping root processes..."

# Kill by PID
kill -9 271799 271896 2>/dev/null

# Kill by process name
pkill -9 -f "streamlit run app.py"
pkill -9 -f "uvicorn api.powerpoint_server"

# Kill by port
lsof -ti :8501 | xargs kill -9 2>/dev/null
lsof -ti :8765 | xargs kill -9 2>/dev/null

echo "✅ Done!"
