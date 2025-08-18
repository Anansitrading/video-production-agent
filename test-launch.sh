#!/bin/bash

# Quick test script to verify the launcher works
echo "Testing Video Production Agent launcher..."

# Test the launch script
/home/david/Projects/Kijko/video-production-agent/launch.sh &
LAUNCHER_PID=$!

echo "Launcher started with PID: $LAUNCHER_PID"
echo "Waiting 10 seconds to test..."
sleep 10

# Check if process is still running
if kill -0 $LAUNCHER_PID 2>/dev/null; then
    echo "✅ Launcher is running successfully"
    echo "🌐 App should be available at http://localhost:5173"
    echo "🖱️  You can now test the desktop shortcut"
    
    # Kill the test launcher
    kill $LAUNCHER_PID
    echo "Test launcher stopped"
else
    echo "❌ Launcher failed to start properly"
fi
