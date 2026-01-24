#!/bin/bash

# Stop all demo services

echo "🛑 Stopping Demo Services..."
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Stop services by PID files
stop_service() {
    local name=$1
    local pid_file="/tmp/${name}.pid"
    
    if [ -f "$pid_file" ]; then
        local pid=$(cat "$pid_file")
        if ps -p "$pid" > /dev/null 2>&1; then
            kill "$pid" 2>/dev/null
            echo -e "${GREEN}✅ Stopped $name (PID: $pid)${NC}"
        else
            echo -e "${YELLOW}⚠️  $name was not running${NC}"
        fi
        rm -f "$pid_file"
    else
        echo -e "${YELLOW}⚠️  No PID file for $name${NC}"
    fi
}

# Stop by process name (fallback)
stop_by_name() {
    local name=$1
    local pattern=$2
    
    if pgrep -f "$pattern" > /dev/null; then
        pkill -f "$pattern"
        echo -e "${GREEN}✅ Stopped $name${NC}"
    else
        echo -e "${YELLOW}⚠️  $name was not running${NC}"
    fi
}

# Stop services
stop_service "streamlit"
stop_service "fastapi"
stop_service "ngrok"

# Fallback: stop by process name
stop_by_name "Streamlit" "streamlit run"
stop_by_name "FastAPI" "uvicorn api.powerpoint_server"
stop_by_name "ngrok" "ngrok http"

echo ""
echo "✅ All services stopped!"
echo ""

