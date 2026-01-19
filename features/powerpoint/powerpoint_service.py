"""
PowerPoint Service
Business logic for PowerPoint integration
"""
from typing import Optional, Dict, Any, List
from sqlalchemy.orm import Session
from pptx import Presentation
from shared.powerpoint_utils import (
    add_quiz_button_to_slide,
    create_presentation_from_file,
    save_presentation,
    get_slide_count,
    get_slide_preview_info,
    validate_powerpoint_file,
    generate_launch_url
)
from features.quiz import QuizService
import uuid
import os
import tempfile


class PowerPointService:
    """
    Service for PowerPoint-related business logic.
    Handles quiz-to-slide mapping and PowerPoint file operations.
    """
    
    def __init__(self, db_session: Session):
        """
        Initialize service with database session
        
        Args:
            db_session: SQLAlchemy database session
        """
        self.db = db_session
        self.quiz_service = QuizService(db_session)
    
    def validate_powerpoint_file(self, file_path: str) -> dict:
        """
        Validate a PowerPoint file
        
        Args:
            file_path: Path to the PowerPoint file
            
        Returns:
            Dictionary with 'valid' boolean and 'message' if invalid
        """
        if not os.path.exists(file_path):
            return {'valid': False, 'message': 'File not found'}
        
        if not validate_powerpoint_file(file_path):
            return {'valid': False, 'message': 'Invalid PowerPoint file'}
        
        try:
            presentation = create_presentation_from_file(file_path)
            slide_count = get_slide_count(presentation)
            
            if slide_count == 0:
                return {'valid': False, 'message': 'Presentation has no slides'}
            
            return {
                'valid': True,
                'slide_count': slide_count
            }
        
        except Exception as e:
            return {'valid': False, 'message': f'Error reading file: {str(e)}'}
    
    def get_slide_previews(self, file_path: str) -> List[Dict[str, Any]]:
        """
        Get preview information for all slides
        
        Args:
            file_path: Path to the PowerPoint file
            
        Returns:
            List of dictionaries with slide information
        """
        presentation = create_presentation_from_file(file_path)
        slides = []
        
        for i in range(len(presentation.slides)):
            slide_info = get_slide_preview_info(presentation, i)
            slides.append(slide_info)
        
        return slides
    
    def embed_quiz_in_slide(
        self,
        file_path: str,
        slide_index: int,
        quiz_id: str,
        instructor_id: str,
        token: str,
        output_path: Optional[str] = None
    ) -> str:
        """
        Embed a quiz button in a specific slide
        
        Args:
            file_path: Path to the input PowerPoint file
            slide_index: Index of the slide (0-based)
            quiz_id: UUID of the quiz
            instructor_id: UUID of the instructor
            token: Authentication token
            output_path: Optional output path (if None, creates temp file)
            
        Returns:
            Path to the modified PowerPoint file
            
        Raises:
            ValueError: If quiz not found or invalid slide index
        """
        # Validate quiz exists
        quiz = self.quiz_service.get_quiz(quiz_id)
        if not quiz:
            raise ValueError(f"Quiz {quiz_id} not found")
        
        # Load presentation
        presentation = create_presentation_from_file(file_path)
        
        # Validate slide index
        if slide_index >= len(presentation.slides):
            raise ValueError(f"Slide index {slide_index} is out of range")
        
        # Add quiz button to slide
        add_quiz_button_to_slide(
            presentation,
            slide_index,
            quiz_id,
            quiz.title,
            instructor_id,
            token
        )
        
        # Determine output path
        if output_path is None:
            # Create temporary file
            temp_dir = tempfile.gettempdir()
            output_path = os.path.join(
                temp_dir,
                f"quiz_presentation_{uuid.uuid4().hex[:8]}.pptx"
            )
        
        # Save modified presentation
        save_presentation(presentation, output_path)
        
        return output_path
    
    def embed_multiple_quizzes(
        self,
        file_path: str,
        quiz_mappings: List[Dict[str, Any]],
        instructor_id: str,
        token: str,
        output_path: Optional[str] = None
    ) -> str:
        """
        Embed multiple quiz buttons in different slides
        
        Args:
            file_path: Path to the input PowerPoint file
            quiz_mappings: List of dicts with 'slide_index' and 'quiz_id'
            instructor_id: UUID of the instructor
            token: Authentication token
            output_path: Optional output path
            
        Returns:
            Path to the modified PowerPoint file
        """
        # Load presentation
        presentation = create_presentation_from_file(file_path)
        
        # Validate all quizzes exist and slides are valid
        for mapping in quiz_mappings:
            quiz_id = mapping['quiz_id']
            slide_index = mapping['slide_index']
            
            quiz = self.quiz_service.get_quiz(quiz_id)
            if not quiz:
                raise ValueError(f"Quiz {quiz_id} not found")
            
            if slide_index >= len(presentation.slides):
                raise ValueError(f"Slide index {slide_index} is out of range")
        
        # Add all quiz buttons
        for mapping in quiz_mappings:
            quiz_id = mapping['quiz_id']
            slide_index = mapping['slide_index']
            
            quiz = self.quiz_service.get_quiz(quiz_id)
            add_quiz_button_to_slide(
                presentation,
                slide_index,
                quiz_id,
                quiz.title,
                instructor_id,
                token
            )
        
        # Determine output path
        if output_path is None:
            temp_dir = tempfile.gettempdir()
            output_path = os.path.join(
                temp_dir,
                f"quiz_presentation_{uuid.uuid4().hex[:8]}.pptx"
            )
        
        # Save modified presentation
        save_presentation(presentation, output_path)
        
        return output_path
    
    def generate_launch_url(
        self,
        quiz_id: str,
        instructor_id: str,
        token: str
    ) -> str:
        """
        Generate launch URL for a quiz
        
        Args:
            quiz_id: UUID of the quiz
            instructor_id: UUID of the instructor
            token: Authentication token
            
        Returns:
            Launch URL
        """
        return generate_launch_url(quiz_id, instructor_id, token)

