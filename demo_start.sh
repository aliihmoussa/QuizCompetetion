#!/bin/bash

# Quick Start Script for Demo
# This script helps you start all services needed for the PowerPoint Online demo

echo "🎯 Quiz Competition App - Demo Quick Start"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check prerequisites
echo "📋 Checking prerequisites..."
echo ""

# Check Python
if ! command -v python3 &> /dev/null; then
    echo -e "${RED}❌ Python 3 is not installed${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Python 3 found${NC}"

# Check PostgreSQL (optional - can use Docker)
if ! command -v psql &> /dev/null && ! docker ps &> /dev/null; then
    echo -e "${YELLOW}⚠️  PostgreSQL not found. Make sure database is running.${NC}"
else
    echo -e "${GREEN}✅ Database check passed${NC}"
fi

# Check ngrok
if ! command -v ngrok &> /dev/null; then
    echo -e "${RED}❌ ngrok is not installed${NC}"
    echo "   Install from: https://ngrok.com/download"
    exit 1
fi
echo -e "${GREEN}✅ ngrok found${NC}"

# Check ngrok configuration
if ! ngrok config check &> /dev/null; then
    echo -e "${YELLOW}⚠️  ngrok is not configured${NC}"
    echo "   Run: ./ngrok_config_helper.sh"
    echo "   Or: ngrok config add-authtoken YOUR_TOKEN"
    exit 1
fi
echo -e "${GREEN}✅ ngrok configured${NC}"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Get project directory
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

# Check virtual environment
if [ ! -d "venv" ]; then
    echo "📦 Creating virtual environment..."
    python3 -m venv venv
fi

# Activate virtual environment
echo "🔧 Activating virtual environment..."
source venv/bin/activate

# Install dependencies (quietly)
echo "📥 Checking dependencies..."
pip install -q -r requirements.txt

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🚀 Starting Services"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check if ports are in use
check_port() {
    local port=$1
    if lsof -ti :$port > /dev/null 2>&1; then
        echo -e "${YELLOW}⚠️  Port $port is already in use${NC}"
        read -p "   Kill existing process? (y/n) " -n 1 -r
        echo ""
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            lsof -ti :$port | xargs kill -9 2>/dev/null
            sleep 1
            echo -e "${GREEN}✅ Port $port freed${NC}"
        else
            echo -e "${RED}❌ Cannot start - port $port is in use${NC}"
            return 1
        fi
    fi
    return 0
}

# Check ports
check_port 8501 || exit 1
check_port 8765 || exit 1

echo ""
echo "Starting services in background..."
echo ""

# Function to start service in background
start_service() {
    local name=$1
    local command=$2
    local log_file="/tmp/${name}.log"
    
    echo "🚀 Starting $name..."
    eval "$command" > "$log_file" 2>&1 &
    local pid=$!
    echo "$pid" > "/tmp/${name}.pid"
    echo -e "${GREEN}✅ $name started (PID: $pid)${NC}"
    echo "   Logs: tail -f $log_file"
    return $pid
}

# Start Streamlit
start_service "streamlit" "streamlit run app.py --server.port=8501"

# Wait a moment
sleep 2

# Start FastAPI
start_service "fastapi" "python3 -m uvicorn api.powerpoint_server:app --host localhost --port 8765 --reload"

# Wait for services to start
echo ""
echo "⏳ Waiting for services to start..."
sleep 5

# Check if services are running
check_service() {
    local port=$1
    local name=$2
    if timeout 2 bash -c "cat < /dev/null > /dev/tcp/localhost/$port" 2>/dev/null; then
        echo -e "${GREEN}✅ $name is running on port $port${NC}"
        return 0
    else
        echo -e "${RED}❌ $name is not responding on port $port${NC}"
        return 1
    fi
}

echo ""
echo "🔍 Verifying services..."
check_service 8501 "Streamlit" || echo "   Check logs: tail -f /tmp/streamlit.log"
check_service 8765 "FastAPI" || echo "   Check logs: tail -f /tmp/fastapi.log"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🌐 Starting ngrok Tunnel"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check if ngrok is already running
if pgrep -f "ngrok http 8765" > /dev/null; then
    echo -e "${YELLOW}⚠️  ngrok tunnel is already running${NC}"
    read -p "   Kill existing tunnel and restart? (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        pkill -f "ngrok http 8765"
        sleep 2
    else
        echo "   Using existing tunnel..."
        EXISTING_NGROK=true
    fi
fi

if [ "$EXISTING_NGROK" != "true" ]; then
    echo "🚀 Starting ngrok tunnel for port 8765..."
    ngrok http 8765 > /tmp/ngrok.log 2>&1 &
    NGROK_PID=$!
    echo "$NGROK_PID" > /tmp/ngrok.pid
    echo -e "${GREEN}✅ ngrok started (PID: $NGROK_PID)${NC}"
    
    # Wait for ngrok to start
    echo "⏳ Waiting for ngrok to initialize..."
    sleep 5
fi

# Try to get ngrok URL
echo ""
echo "🔍 Getting ngrok URL..."
NGROK_URL=""
for i in {1..10}; do
    sleep 1
    NGROK_URL=$(curl -s http://localhost:4040/api/tunnels 2>/dev/null | \
        python3 -c "import sys, json; \
        data = json.load(sys.stdin); \
        tunnels = [t for t in data.get('tunnels', []) if t.get('config', {}).get('addr', '').endswith(':8765')]; \
        print(tunnels[0]['public_url'] if tunnels else '')" 2>/dev/null | \
        grep -E 'https://.*\.ngrok.*\.dev' | head -1)
    
    if [ ! -z "$NGROK_URL" ]; then
        break
    fi
done

if [ -z "$NGROK_URL" ]; then
    echo -e "${YELLOW}⚠️  Could not automatically get ngrok URL${NC}"
    echo "   Check ngrok web interface: http://localhost:4040"
    echo "   Or check logs: tail -f /tmp/ngrok.log"
    echo ""
    read -p "Enter your ngrok HTTPS URL manually: " NGROK_URL
else
    echo -e "${GREEN}✅ Found ngrok URL: $NGROK_URL${NC}"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "📝 Updating Manifest"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

MANIFEST_FILE="addin/manifest/manifest.xml"
if [ -f "$MANIFEST_FILE" ]; then
    # Backup manifest
    cp "$MANIFEST_FILE" "${MANIFEST_FILE}.backup.$(date +%Y%m%d_%H%M%S)"
    
    # Get old URL
    OLD_URL=$(grep -oP 'https://[^/]*\.ngrok[^/]*\.dev' "$MANIFEST_FILE" | head -1)
    
    if [ ! -z "$OLD_URL" ] && [ "$OLD_URL" != "$NGROK_URL" ]; then
        echo "📝 Updating manifest with new ngrok URL..."
        echo "   Old: $OLD_URL"
        echo "   New: $NGROK_URL"
        
        # Replace all occurrences
        sed -i "s|$OLD_URL|$NGROK_URL|g" "$MANIFEST_FILE"
        sed -i "s|https://[^/]*\.ngrok[^/]*\.dev|$NGROK_URL|g" "$MANIFEST_FILE"
        
        echo -e "${GREEN}✅ Manifest updated${NC}"
    else
        echo -e "${GREEN}✅ Manifest already has correct URL${NC}"
    fi
else
    echo -e "${YELLOW}⚠️  Manifest file not found: $MANIFEST_FILE${NC}"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ DEMO SETUP COMPLETE!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "📋 Service URLs:"
echo "   Streamlit:  http://localhost:8501"
echo "   FastAPI:    http://localhost:8765"
echo "   ngrok:      $NGROK_URL"
echo ""
echo "📋 Next Steps:"
echo "   1. Open PowerPoint Online: https://office.live.com/start/PowerPoint.aspx"
echo "   2. Upload add-in: Insert → Add-ins → Upload My Add-in"
echo "      - Select: $MANIFEST_FILE"
echo "      - Or use URL: $NGROK_URL/manifest/manifest.xml"
echo "   3. Configure API URL in add-in Settings: $NGROK_URL"
echo "   4. Login and start creating quizzes!"
echo ""
echo "📊 View Status:"
echo "   - Streamlit logs: tail -f /tmp/streamlit.log"
echo "   - FastAPI logs:   tail -f /tmp/fastapi.log"
echo "   - ngrok status:   http://localhost:4040"
echo ""
echo "🛑 To Stop All Services:"
echo "   ./demo_stop.sh"
echo "   Or: pkill -f streamlit && pkill -f uvicorn && pkill -f ngrok"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Save URLs to file
cat > /tmp/demo_urls.txt << EOF
Streamlit URL: http://localhost:8501
FastAPI URL: http://localhost:8765
ngrok URL: $NGROK_URL
Manifest URL: $NGROK_URL/manifest/manifest.xml

Generated: $(date)
EOF

echo "💾 URLs saved to: /tmp/demo_urls.txt"
echo ""

