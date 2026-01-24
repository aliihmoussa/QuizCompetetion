"""
Logging Configuration
Centralized logging setup for the application
"""
import logging
import sys
from pathlib import Path

# Create logs directory if it doesn't exist
log_dir = Path("logs")
log_dir.mkdir(exist_ok=True)

# Configure logging handlers
handlers = [
    # Log to console
    logging.StreamHandler(sys.stdout)
]

# Try to add file handler, but don't fail if we can't write to it
try:
    log_file = log_dir / "app.log"
    # Try to open file to check permissions
    if log_file.exists() and not log_file.is_file():
        # If it's not a regular file, skip file logging
        pass
    else:
        handlers.append(logging.FileHandler(log_file))
except (PermissionError, OSError) as e:
    # If we can't write to the log file, just use console logging
    print(f"Warning: Could not create log file: {e}")
    print("Continuing with console logging only...")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=handlers
)

# Create logger
logger = logging.getLogger("quiz_app")

def get_logger(name: str):
    """
    Get a logger instance for a specific module
    
    Args:
        name: Module name
        
    Returns:
        Logger instance
    """
    return logging.getLogger(f"quiz_app.{name}")

