#!/bin/bash

# Quick fix script for port 8765 conflict

echo "🔍 Checking for processes using port 8765..."

# Find processes using port 8765
PIDS=$(lsof -ti :8765 2>/dev/null)

if [ -z "$PIDS" ]; then
    echo "✅ Port 8765 is free!"
    exit 0
fi

echo "⚠️  Found processes using port 8765:"
ps -p $PIDS -o pid,cmd

echo ""
read -p "Kill these processes? (y/n) " -n 1 -r
echo ""

if [[ $REPLY =~ ^[Yy]$ ]]; then
    kill $PIDS 2>/dev/null
    sleep 1
    
    # Check if still running
    if lsof -ti :8765 2>/dev/null; then
        echo "⚠️  Processes still running, force killing..."
        kill -9 $PIDS 2>/dev/null
        sleep 1
    fi
    
    if lsof -ti :8765 2>/dev/null; then
        echo "❌ Could not free port 8765"
        exit 1
    else
        echo "✅ Port 8765 is now free!"
    fi
else
    echo "ℹ️  Port 8765 is still in use. You can:"
    echo "   1. Change POWERPOINT_API_PORT in .env file"
    echo "   2. Manually kill the processes: kill $PIDS"
fi

