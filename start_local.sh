#!/bin/bash

# Local Development Startup Script (without Docker)
# Starts both Streamlit and FastAPI servers

echo "🏆 Starting Quiz Competition App (Local Development Mode)..."
echo ""

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed. Please install Python 3 first."
    exit 1
fi

# Check if virtual environment exists
if [ ! -d "venv" ]; then
    echo "📦 Creating virtual environment..."
    python3 -m venv venv
fi

# Activate virtual environment
echo "🔧 Activating virtual environment..."
source venv/bin/activate

# Install/update dependencies
echo "📥 Installing dependencies..."
pip install -q -r requirements.txt

# Check if .env file exists
if [ ! -f .env ]; then
    echo "📝 Creating .env file from env.example..."
    cp env.example .env
    echo "⚠️  Please update .env file with your database credentials"
fi

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Shutting down servers..."
    kill $STREAMLIT_PID $API_PID 2>/dev/null
    exit 0
}

trap cleanup SIGINT SIGTERM

# Start FastAPI server in background
echo ""
echo "🚀 Starting PowerPoint API server on http://localhost:8765"
python3 -m uvicorn api.powerpoint_server:app --host localhost --port 8765 --reload &
API_PID=$!

# Wait a moment for API server to start
sleep 2

# Start Streamlit app
echo "🚀 Starting Streamlit app on http://localhost:8501"
echo ""
echo "✅ Both servers are running!"
echo "🌐 Streamlit: http://localhost:8501"
echo "🌐 PowerPoint API: http://localhost:8765"
echo ""
echo "Press Ctrl+C to stop both servers"
echo ""

streamlit run app.py --server.port=8501

