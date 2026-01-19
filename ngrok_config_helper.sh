#!/bin/bash

# Helper script to configure ngrok authtoken
# This script helps you set up ngrok without exposing your token

echo "🔐 ngrok Authtoken Configuration Helper"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check if already configured
if ngrok config check &> /dev/null; then
    echo "✅ ngrok is already configured!"
    echo ""
    read -p "Do you want to reconfigure? (y/n) " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Keeping existing configuration."
        exit 0
    fi
fi

echo "To get your ngrok authtoken:"
echo "1. Go to: https://dashboard.ngrok.com/get-started/your-authtoken"
echo "2. Sign in (or create account at https://dashboard.ngrok.com/signup)"
echo "3. Copy your authtoken"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

read -sp "Enter your ngrok authtoken (hidden): " authtoken
echo ""

if [ -z "$authtoken" ]; then
    echo "❌ No token provided. Exiting."
    exit 1
fi

echo "Configuring ngrok..."
ngrok config add-authtoken "$authtoken"

if [ $? -eq 0 ]; then
    echo "✅ ngrok configured successfully!"
    echo ""
    echo "You can now run:"
    echo "  ./setup_ngrok.sh        # Automated setup"
    echo "  ./start_ngrok_tunnels.sh  # Manual setup in terminals"
else
    echo "❌ Failed to configure ngrok"
    echo "   Please check your authtoken and try again"
    exit 1
fi

