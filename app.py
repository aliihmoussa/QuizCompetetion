"""
Main Streamlit application entry point for Quiz Competition App
"""
import streamlit as st
from database import init_db, SessionLocal
from database.enums import UserRole
from shared.styles import inject_custom_css, COLORS
from shared.notifications import display_notifications

# -----------------------------
# Streamlit page configuration
# -----------------------------
st.set_page_config(
    page_title="Quiz Competition",
    page_icon="🏆",
    layout="wide",
    initial_sidebar_state="collapsed"  # Hide sidebar by default
)

# -----------------------------
# Inject custom CSS
# -----------------------------
inject_custom_css()

# -----------------------------
# Initialize database
# -----------------------------
try:
    init_db()
except Exception as e:
    st.error(f"Database initialization error: {e}")

# -----------------------------
# Initialize session state
# -----------------------------
if 'user_id' not in st.session_state:
    st.session_state.user_id = None
if 'username' not in st.session_state:
    st.session_state.username = None
if 'role' not in st.session_state:
    st.session_state.role = None
if 'authenticated' not in st.session_state:
    st.session_state.authenticated = False
if 'login_success' not in st.session_state:
    st.session_state.login_success = False
if 'current_page' not in st.session_state:
    st.session_state.current_page = 'overview'

# -----------------------------
# Logout function
# -----------------------------
def logout():
    """Logout user and clear session"""
    # Clear all session state
    for key in list(st.session_state.keys()):
        del st.session_state[key]
    st.rerun()

# -----------------------------
# Top Navigation Bar
# -----------------------------
def render_top_nav():
    """Render modern top navigation bar"""
    # Navigation container
    st.markdown(
        f"""
        <div class="top-nav">
            <div style="display: flex; align-items: center; justify-content: space-between;">
                <div style="font-size: 1.5rem; font-weight: 700; color: {COLORS['primary']}; display: flex; align-items: center;">
                    <span style="margin-right: 0.5rem;">🏆</span>
                    Quiz Competition
                </div>
                <div style="display: flex; align-items: center; gap: 1rem;">
                    <span style="color: {COLORS['text_secondary']}; font-weight: 500;">
                        {st.session_state.username}
                    </span>
                    <span style="padding: 0.25rem 0.75rem; background: {COLORS['primary_light']}; color: {COLORS['primary']}; border-radius: 9999px; font-size: 0.75rem; font-weight: 600;">
                        {st.session_state.role.upper() if st.session_state.role else ''}
                    </span>
                </div>
            </div>
        </div>
        """,
        unsafe_allow_html=True
    )

# -----------------------------
# Main Application Logic
# -----------------------------
def main():
    """Main Streamlit application logic"""
    # Display any queued notifications
    display_notifications()
    
    # Handle PowerPoint redirects (session_id from URL query params)
    query_params = st.query_params
    if 'session_id' in query_params and 'powerpoint' in query_params:
        session_id = query_params['session_id']
        # Store session_id for later use (even if not authenticated yet)
        st.session_state.pending_powerpoint_session_id = session_id
        
        # If authenticated as instructor, navigate directly to session
        if st.session_state.authenticated and st.session_state.role == UserRole.INSTRUCTOR:
            st.session_state.active_session_id = session_id
            # Clear query params to avoid re-triggering
            st.query_params.clear()
            st.query_params.update({})
            st.success("✅ Quiz session launched from PowerPoint!")
            # Navigate to Active Session tab
            st.rerun()
    
    # Show authentication page if user not logged in
    # Check authenticated flag (handle both missing and False values)
    if not st.session_state.get('authenticated', False):
        # Check if there's a pending PowerPoint session (show helpful message)
        if 'pending_powerpoint_session_id' in st.session_state:
            st.info("🔐 Please log in to access the quiz session launched from PowerPoint.")
        from pages.auth import show_auth_page
        show_auth_page()
        return
    
    # Render top navigation
    render_top_nav()
    
    # Get and convert role to enum for comparison
    role_value = st.session_state.get('role')
    if not role_value:
        st.error("❌ User role not set. Please log in again.")
        logout()
        return
    
    # Convert string role to enum if needed
    try:
        if isinstance(role_value, str):
            user_role = UserRole(role_value)
        else:
            user_role = role_value
    except (ValueError, AttributeError) as e:
        st.error(f"❌ Invalid user role: {role_value}")
        logout()
        return
    
    # Show welcome message after successful login (only once)
    if 'login_welcome_shown' not in st.session_state:
        st.session_state.login_welcome_shown = True
        if 'pending_powerpoint_session_id' not in st.session_state:
            st.success(f"✅ Welcome back, {st.session_state.username}!")
    
    # Render page based on user role
    if user_role == UserRole.INSTRUCTOR:
        # Check if we should navigate to a specific session (PowerPoint launch)
        if 'active_session_id' in st.session_state and 'pending_powerpoint_session_id' not in st.session_state:
            # Show success message if just launched from PowerPoint
            if 'powerpoint_launch_success' not in st.session_state:
                st.success("✅ Quiz session launched from PowerPoint! Opening Active Session...")
                st.session_state.powerpoint_launch_success = True
        
        from pages.instructor_dashboard import show_instructor_dashboard
        show_instructor_dashboard()
    
    elif user_role == UserRole.STUDENT:
        from pages.student_dashboard import show_student_dashboard
        show_student_dashboard()
    
    else:
        st.error("Invalid user role")
        logout()
    
    # Logout button in sidebar (hidden by default but accessible)
    with st.sidebar:
        st.divider()
        if st.button("🚪 Logout", key="main_logout_button", use_container_width=True):
            logout()

# -----------------------------
# Entry Point
# -----------------------------
if __name__ == "__main__":
    main()
