#!/bin/bash

# Quiz Competition App Startup Script
# Supports both Docker and local development modes

echo "🏆 Starting Quiz Competition App..."
echo ""

# Check if user wants Docker mode (default) or local mode
if [ "$1" == "--local" ] || [ "$1" == "-l" ]; then
    echo "📦 Starting in LOCAL development mode..."
    echo ""
    ./start_local.sh
    exit 0
fi

# Docker mode (default)
echo "🐳 Starting in DOCKER mode..."
echo ""

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    echo "💡 Alternatively, use './start.sh --local' for local development mode"
    exit 1
fi

# Check if Docker Compose is installed (try both old and new versions)
if command -v docker-compose &> /dev/null; then
    COMPOSE_CMD="docker-compose"
elif docker compose version &> /dev/null; then
    COMPOSE_CMD="docker compose"
else
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    echo "💡 Alternatively, use './start.sh --local' for local development mode"
    exit 1
fi

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file from env.example..."
    cp env.example .env
fi

# Check if images exist (skip build if they do)
if docker images | grep -q "quiz-competition-app-streamlit-app"; then
    echo "📦 Using existing Docker images (skip rebuild with --build flag if needed)"
    BUILD_FLAG=""
else
    echo "🔨 Building Docker images for the first time (this may take 5-10 minutes)..."
    BUILD_FLAG="--build"
fi

# Check if port 8765 is in use
if lsof -ti :8765 > /dev/null 2>&1; then
    echo "⚠️  Port 8765 is already in use!"
    echo "   This might be from a previous run of start_powerpoint_api.sh"
    echo ""
    echo "   Options:"
    echo "   1. Kill existing process: ./fix_port_conflict.sh"
    echo "   2. Change port in .env: POWERPOINT_API_PORT=8766"
    echo "   3. Use local mode instead: ./start.sh --local"
    echo ""
    read -p "   Kill existing process and continue? (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        lsof -ti :8765 | xargs kill -9 2>/dev/null
        sleep 2
        echo "✅ Port freed, continuing..."
    else
        echo "❌ Cannot start - port 8765 is in use"
        exit 1
    fi
fi

# Start services
echo "🚀 Starting Docker containers (Streamlit + FastAPI + PostgreSQL + Add-in Server)..."
echo "⏳ This may take 1-2 minutes on first run..."
echo ""

# Start in background and show logs
$COMPOSE_CMD up -d $BUILD_FLAG

# Wait for services to be ready
echo ""
echo "⏳ Waiting for services to start..."
sleep 5

# Check service status (simple port check)
MAX_WAIT=90
WAITED=0
echo -n "Checking services"
while [ $WAITED -lt $MAX_WAIT ]; do
    # Check if ports are listening
    if (timeout 1 bash -c "cat < /dev/null > /dev/tcp/localhost/8501" 2>/dev/null) && \
       (timeout 1 bash -c "cat < /dev/null > /dev/tcp/localhost/8765" 2>/dev/null); then
        echo ""
        echo "✅ Quiz Competition App is running!"
        echo "🌐 Streamlit app: http://localhost:8501"
        echo "🌐 PowerPoint API: http://localhost:8765"
        echo "🌐 Add-in server: http://localhost:3000"
        echo ""
        echo "📊 View logs: $COMPOSE_CMD logs -f"
        echo "🛑 Stop: $COMPOSE_CMD down"
        echo ""
        echo "💡 For PowerPoint integration setup, see POWERPOINT_SETUP.md"
        exit 0
    fi
    echo -n "."
    sleep 2
    WAITED=$((WAITED + 2))
done

echo ""
echo "⚠️  Services are starting (may take a bit longer on first run)"
echo "📊 Check status: $COMPOSE_CMD ps"
echo "📋 View logs: $COMPOSE_CMD logs"
echo ""
echo "🌐 Streamlit app: http://localhost:8501"
echo "🌐 PowerPoint API: http://localhost:8765"
echo "🌐 Add-in server: http://localhost:3000"
echo ""
echo "💡 For PowerPoint integration setup, see POWERPOINT_SETUP.md"

