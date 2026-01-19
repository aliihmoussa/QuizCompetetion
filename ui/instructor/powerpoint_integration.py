"""
PowerPoint Integration UI Module
Allows instructors to embed quiz buttons in PowerPoint presentations
"""
import streamlit as st
import tempfile
import os
from typing import List, Dict, Any
from features.powerpoint import PowerPointService
from shared.powerpoint_auth import generate_token
from shared import ui_components as ui


class PowerPointIntegrationView:
    """View for PowerPoint integration features"""
    
    def __init__(self, powerpoint_service: PowerPointService, quiz_service):
        """
        Initialize PowerPoint integration view
        
        Args:
            powerpoint_service: PowerPointService instance
            quiz_service: QuizService instance
        """
        self.powerpoint_service = powerpoint_service
        self.quiz_service = quiz_service
    
    def render(self, instructor_id: str):
        """
        Render PowerPoint integration interface
        
        Args:
            instructor_id: UUID of the logged-in instructor
        """
        st.title("📊 PowerPoint Integration")
        st.markdown("### Embed interactive quiz buttons in your PowerPoint presentations")
        
        # Generate authentication token for instructor
        from shared.powerpoint_auth import generate_token
        token = generate_token(instructor_id)
        
        # Main workflow tabs
        tab1, tab2 = st.tabs(["📝 Add Quiz to Presentation", "ℹ️ How It Works"])
        
        with tab1:
            self._render_add_quiz_interface(instructor_id, token)
        
        with tab2:
            self._render_help_section()
    
    def _render_add_quiz_interface(self, instructor_id: str, token: str):
        """Render interface for adding quizzes to PowerPoint"""
        
        # Step 1: Upload PowerPoint file
        st.markdown("#### Step 1: Upload PowerPoint File")
        uploaded_file = st.file_uploader(
            "Choose a PowerPoint file (.pptx)",
            type=['pptx'],
            key="powerpoint_upload"
        )
        
        if not uploaded_file:
            st.info("👆 Please upload a PowerPoint file to continue")
            return
        
        # Save uploaded file temporarily
        temp_dir = tempfile.gettempdir()
        temp_file_path = os.path.join(temp_dir, f"uploaded_{uploaded_file.name}")
        
        with open(temp_file_path, "wb") as f:
            f.write(uploaded_file.getbuffer())
        
        # Validate file
        validation = self.powerpoint_service.validate_powerpoint_file(temp_file_path)
        
        if not validation['valid']:
            st.error(f"❌ {validation['message']}")
            os.remove(temp_file_path)
            return
        
        st.success(f"✅ File uploaded successfully! Found {validation['slide_count']} slides")
        
        # Step 2: Get slide previews
        slides = self.powerpoint_service.get_slide_previews(temp_file_path)
        
        # Step 3: Select quiz and slide
        st.markdown("#### Step 2: Select Quiz and Slide")
        
        # Get instructor's quizzes
        quizzes = self.quiz_service.get_instructor_quizzes(instructor_id)
        
        if not quizzes:
            st.warning("⚠️ You need to create at least one quiz before embedding it in PowerPoint")
            st.info("Go to 'My Quizzes' tab to create a quiz first")
            os.remove(temp_file_path)
            return
        
        col1, col2 = st.columns(2)
        
        with col1:
            quiz_options = {f"{q.title} ({len(self.quiz_service.get_quiz_questions(q.id))} questions)": q.id 
                           for q in quizzes}
            selected_quiz_name = st.selectbox(
                "Select Quiz",
                options=list(quiz_options.keys()),
                key="quiz_selection"
            )
            selected_quiz_id = quiz_options[selected_quiz_name]
        
        with col2:
            slide_options = {f"Slide {s['number']}: {s['preview_text'][:30]}...": s['index'] 
                            for s in slides}
            selected_slide_name = st.selectbox(
                "Select Slide",
                options=list(slide_options.keys()),
                key="slide_selection"
            )
            selected_slide_index = slide_options[selected_slide_name]
        
        # Preview selected quiz
        quiz = self.quiz_service.get_quiz(selected_quiz_id)
        st.info(f"📝 Selected quiz: **{quiz.title}**")
        
        # Step 4: Add button and download
        st.markdown("#### Step 3: Generate Presentation")
        
        if st.button("🚀 Add Quiz Button to Slide", type="primary", use_container_width=True):
            try:
                with st.spinner("Adding quiz button to presentation..."):
                    # Embed quiz button
                    output_path = self.powerpoint_service.embed_quiz_in_slide(
                        temp_file_path,
                        selected_slide_index,
                        selected_quiz_id,
                        instructor_id,
                        token
                    )
                    
                    # Read the modified file
                    with open(output_path, "rb") as f:
                        file_data = f.read()
                    
                    # Provide download button
                    st.success("✅ Quiz button added successfully!")
                    
                    st.download_button(
                        label="📥 Download Modified PowerPoint",
                        data=file_data,
                        file_name=f"quiz_presentation_{quiz.title[:20]}.pptx",
                        mime="application/vnd.openxmlformats-officedocument.presentationml.presentation",
                        use_container_width=True
                    )
                    
                    # Show instructions
                    st.markdown("---")
                    st.markdown("#### 📋 Next Steps:")
                    st.markdown("""
                    1. **Download** the modified PowerPoint file above
                    2. **Open** it in PowerPoint
                    3. **Start** your presentation
                    4. **Click** the quiz button on the slide during presentation
                    5. Your browser will open with the quiz session ready!
                    """)
                    
                    # Cleanup
                    os.remove(temp_file_path)
                    if output_path != temp_file_path:
                        try:
                            os.remove(output_path)
                        except:
                            pass
                
            except Exception as e:
                st.error(f"❌ Error adding quiz button: {e}")
                import traceback
                st.code(traceback.format_exc(), language="python")
                os.remove(temp_file_path)
        
        # Cleanup temp file on rerun if not used
        if 'quiz_button_added' not in st.session_state:
            try:
                if os.path.exists(temp_file_path):
                    # File will be cleaned up later or kept for download
                    pass
            except:
                pass
    
    def _render_help_section(self):
        """Render help and instructions section"""
        st.markdown("""
        ## 📚 How PowerPoint Integration Works
        
        ### Overview
        This feature allows you to embed interactive quiz buttons directly in your PowerPoint slides. 
        When you click these buttons during a presentation, they automatically launch quiz sessions 
        that your students can join.
        
        ### Step-by-Step Guide
        
        1. **Prepare Your Presentation**
           - Create your PowerPoint presentation as normal
           - Identify which slides need quiz interactions
        
        2. **Upload and Configure**
           - Upload your PowerPoint file here
           - Select which quiz to embed
           - Choose which slide should have the quiz button
        
        3. **Download Modified File**
           - Download the modified PowerPoint file
           - It will contain a clickable quiz button on the selected slide
        
        4. **During Presentation**
           - Open the modified PowerPoint file
           - Start your presentation
           - When you reach the slide with the quiz button, click it
           - A browser window will open showing the quiz session
           - Share the QR code or session code with students
        
        ### Features
        
        ✅ **Cross-platform**: Works on Windows, macOS, and Linux  
        ✅ **One-click launch**: Quiz session starts automatically  
        ✅ **No duplication**: Uses your existing quizzes and sessions  
        ✅ **Full compatibility**: All session features work normally  
        
        ### Requirements
        
        - PowerPoint installed on your computer
         - A quiz created in this system
        - FastAPI server running (started automatically with the app)
        
        ### Troubleshooting
        
        **Browser doesn't open?**
        - Make sure the FastAPI server is running (check console output)
        - Verify the PowerPoint button has the correct hyperlink
        
        **Session doesn't start?**
        - Check that your quiz has questions
        - Verify you're logged in as an instructor
        - Check browser console for errors
        
        ### Technical Details
        
        - Quiz buttons use hyperlinks that connect to a local API server
        - The API server creates quiz sessions using the same system as the web interface
        - All session management happens in your browser
        - Students join the same way they always do (via session code)
        
        ---
        
        **Note**: This is Phase 1 implementation. Future enhancements may include real-time 
        slide synchronization and advanced ClassPoint-like features.
        """)

