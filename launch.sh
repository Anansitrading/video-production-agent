#!/bin/bash

# Video Production Agent Launcher Script
# This script launches the video production agent and opens it in the default browser

PROJECT_DIR="/home/david/Projects/Kijko/video-production-agent"
LOG_FILE="$PROJECT_DIR/launch.log"

# Load NVM and set up Node.js environment
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"

# Use the latest Node.js version available
NODE_PATH="/home/david/.nvm/versions/node/v24.4.1/bin"
export PATH="$NODE_PATH:$PATH"

# Function to log messages
log() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') - $1" | tee -a "$LOG_FILE"
}

# Function to cleanup on exit
cleanup() {
    log "Shutting down Video Production Agent..."
    if [ ! -z "$DEV_PID" ]; then
        kill $DEV_PID 2>/dev/null
    fi
    exit 0
}

# Set up signal handlers
trap cleanup SIGINT SIGTERM

log "Starting Video Production Agent..."

# Change to project directory
cd "$PROJECT_DIR" || {
    log "ERROR: Could not change to project directory: $PROJECT_DIR"
    zenity --error --text="Could not find project directory: $PROJECT_DIR"
    exit 1
}

# Check if node_modules exists, install if not
if [ ! -d "node_modules" ]; then
    log "Installing dependencies..."
    zenity --info --text="Installing dependencies for the first time. This may take a few minutes..." &
    npm install >> "$LOG_FILE" 2>&1
    if [ $? -ne 0 ]; then
        log "ERROR: Failed to install dependencies"
        zenity --error --text="Failed to install dependencies. Check $LOG_FILE for details."
        exit 1
    fi
fi

# Start the development server
log "Starting development server..."
npm run dev >> "$LOG_FILE" 2>&1 &
DEV_PID=$!

# Check if npm command succeeded
if [ $? -ne 0 ]; then
    log "ERROR: Failed to start npm run dev"
    zenity --error --text="Failed to start development server. Check $LOG_FILE for details."
    exit 1
fi

# Wait for server to start
log "Waiting for server to start..."
sleep 5

# Check if server is running
if ! kill -0 $DEV_PID 2>/dev/null; then
    log "ERROR: Development server failed to start"
    zenity --error --text="Failed to start development server. Check $LOG_FILE for details."
    exit 1
fi

# Wait a bit more for server to be ready
sleep 3

# Open browser
log "Opening browser..."
xdg-open "http://localhost:5173" || {
    log "Could not open browser automatically. Please navigate to http://localhost:5173"
    zenity --info --text="Video Production Agent is running at http://localhost:5173\nPlease open this URL in your browser."
}

log "Video Production Agent is now running. Close this terminal to stop the server."

# Show notification
notify-send "Video Production Agent" "Application started successfully at http://localhost:5173" --icon=applications-multimedia

# Keep script running until interrupted
wait $DEV_PID
