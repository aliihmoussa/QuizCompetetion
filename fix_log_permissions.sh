#!/bin/bash

# Fix log file permissions

echo "🔧 Fixing log file permissions..."
echo ""

cd "/home/alimoussa/Documents/M2- 2026/Projects2026/quiz-competition-app"

# Check if log file exists and is owned by root
if [ -f "logs/app.log" ] && [ "$(stat -c '%U' logs/app.log 2>/dev/null)" = "root" ]; then
    echo "⚠️  Log file is owned by root. Fixing permissions..."
    echo ""
    echo "Please run this command with sudo:"
    echo "  sudo chown $USER:$USER logs/app.log"
    echo "  sudo chmod 644 logs/app.log"
    echo ""
    echo "Or delete the file to recreate it:"
    echo "  sudo rm logs/app.log"
    echo ""
    read -p "Do you want to delete the root-owned log file? (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        sudo rm -f logs/app.log && echo "✅ Log file removed. It will be recreated with correct permissions."
    fi
else
    echo "✅ Log file permissions are correct"
fi

echo ""
echo "✅ Done! You can now restart Streamlit."

