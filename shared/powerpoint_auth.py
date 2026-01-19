"""
PowerPoint integration authentication utilities
Using database storage for token persistence across containers
"""
import secrets
import time
import hashlib
from typing import Optional, Dict
import uuid
from datetime import datetime, timedelta
from database.connection import DatabaseManager
from features.student.student_data_access import StudentDataAccess
from database.enums import UserRole


def generate_token(instructor_id: str) -> str:
    """
    Generate a secure token for PowerPoint integration
    Token is self-validating using a time-based signature
    
    Args:
        instructor_id: UUID of the instructor
        
    Returns:
        Secure token string
    """
    # Create a time-based token that can be validated without shared state
    # Format: base64(hmac(instructor_id + timestamp))
    timestamp = str(int(time.time()))
    secret = "powerpoint_integration_secret_key_2026"  # In production, use env variable
    
    # Create token: instructor_id_timestamp_hash
    data = f"{instructor_id}_{timestamp}"
    hash_value = hashlib.sha256(f"{data}_{secret}".encode()).hexdigest()[:16]
    token = f"{timestamp}_{hash_value}"
    
    return token


def validate_token(token: str, instructor_id: str) -> bool:
    """
    Validate a token for PowerPoint integration
    Uses time-based validation that doesn't require shared state
    
    Args:
        token: Token to validate
        instructor_id: Expected instructor ID
        
    Returns:
        True if valid, False otherwise
    """
    try:
        # Parse token: timestamp_hash
        parts = token.split('_')
        if len(parts) != 2:
            return False
        
        timestamp_str, hash_value = parts
        
        # Check token age (24 hours)
        try:
            token_timestamp = int(timestamp_str)
            current_time = int(time.time())
            token_age = current_time - token_timestamp
            
            # Token expires after 24 hours
            if token_age > (24 * 60 * 60):
                return False
        except ValueError:
            return False
        
        # Verify token signature
        secret = "powerpoint_integration_secret_key_2026"  # Must match generation
        data = f"{instructor_id}_{timestamp_str}"
        expected_hash = hashlib.sha256(f"{data}_{secret}".encode()).hexdigest()[:16]
        
        # Use constant-time comparison to prevent timing attacks
        if len(hash_value) != len(expected_hash):
            return False
        
        # Constant-time comparison
        result = 0
        for x, y in zip(hash_value, expected_hash):
            result |= ord(x) ^ ord(y)
        if result != 0:
            return False
        
        # Additional validation: verify instructor exists and is valid
        return validate_instructor(instructor_id)
    
    except Exception:
        return False


def validate_instructor(instructor_id: str) -> bool:
    """
    Validate that an instructor exists and is an instructor
    
    Args:
        instructor_id: UUID string of the instructor
        
    Returns:
        True if valid instructor, False otherwise
    """
    try:
        # Convert string to UUID if needed
        try:
            instructor_uuid = uuid.UUID(instructor_id)
        except ValueError:
            return False
        
        db_manager = DatabaseManager()
        with db_manager.get_session() as db:
            student_data = StudentDataAccess(db)
            user = student_data.get_user_by_id(instructor_uuid)
            
            if not user:
                return False
            
            return user.role == UserRole.INSTRUCTOR
    
    except Exception as e:
        # Log error in production
        return False


def revoke_token(token: str) -> None:
    """
    Revoke a token (placeholder - tokens are self-validating)
    
    Args:
        token: Token to revoke
    """
    # Tokens are self-validating and expire after 24 hours
    # No persistent storage needed
    pass


def cleanup_expired_tokens() -> int:
    """
    Cleanup expired tokens (placeholder - handled by validation)
    
    Returns:
        Always returns 0 (no cleanup needed)
    """
    # Token expiration is checked during validation
    return 0
