"""
PowerPoint utility functions for adding interactive quiz buttons to slides
"""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.enum.shapes import MSO_SHAPE
from pptx.dml.color import RGBColor
from typing import Optional
import config


def add_quiz_button_to_slide(
    presentation: Presentation,
    slide_index: int,
    quiz_id: str,
    quiz_title: str,
    instructor_id: str,
    token: str
) -> None:
    """
    Add an interactive quiz launch button to a specific slide
    
    Args:
        presentation: PowerPoint presentation object
        slide_index: Index of the slide (0-based)
        quiz_id: UUID of the quiz
        quiz_title: Title of the quiz (used as button text)
        instructor_id: UUID of the instructor
        token: Authentication token
    """
    if slide_index >= len(presentation.slides):
        raise ValueError(f"Slide index {slide_index} is out of range")
    
    slide = presentation.slides[slide_index]
    
    # Generate launch URL
    launch_url = generate_launch_url(quiz_id, instructor_id, token)
    
    # Calculate button position (bottom right area)
    left = Inches(6.5)
    top = Inches(6.0)
    width = Inches(1.5)
    height = Inches(0.6)
    
    # Add rectangle shape for button
    button_shape = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE,
        left, top, width, height
    )
    
    # Set button fill color (primary color)
    fill = button_shape.fill
    fill.solid()
    fill.fore_color.rgb = RGBColor(59, 130, 246)  # Blue color
    
    # Set button text
    text_frame = button_shape.text_frame
    text_frame.text = quiz_title[:20]  # Truncate if too long
    text_frame.word_wrap = True
    
    # Format text
    paragraph = text_frame.paragraphs[0]
    paragraph.font.size = Pt(11)
    paragraph.font.bold = True
    paragraph.font.color.rgb = RGBColor(255, 255, 255)  # White text
    paragraph.alignment = 1  # Center alignment
    
    # Add hyperlink to button
    button_shape.click_action.hyperlink.address = launch_url


def generate_launch_url(quiz_id: str, instructor_id: str, token: str) -> str:
    """
    Generate the launch URL for a quiz button
    
    Args:
        quiz_id: UUID of the quiz
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Full launch URL
    """
    base_url = f"http://{config.POWERPOINT_API_HOST}:{config.POWERPOINT_API_PORT}"
    endpoint = f"/powerpoint/launch-quiz/{quiz_id}"
    params = f"?instructor_id={instructor_id}&token={token}"
    
    return f"{base_url}{endpoint}{params}"


def create_presentation_from_file(file_path: str) -> Presentation:
    """
    Load a PowerPoint presentation from file
    
    Args:
        file_path: Path to the .pptx file
        
    Returns:
        Presentation object
    """
    return Presentation(file_path)


def save_presentation(presentation: Presentation, output_path: str) -> None:
    """
    Save a PowerPoint presentation to file
    
    Args:
        presentation: Presentation object to save
        output_path: Path where to save the file
    """
    presentation.save(output_path)


def get_slide_count(presentation: Presentation) -> int:
    """
    Get the number of slides in a presentation
    
    Args:
        presentation: Presentation object
        
    Returns:
        Number of slides
    """
    return len(presentation.slides)


def get_slide_preview_info(presentation: Presentation, slide_index: int) -> dict:
    """
    Get preview information for a slide
    
    Args:
        presentation: Presentation object
        slide_index: Index of the slide
        
    Returns:
        Dictionary with slide information
    """
    if slide_index >= len(presentation.slides):
        raise ValueError(f"Slide index {slide_index} is out of range")
    
    slide = presentation.slides[slide_index]
    
    # Extract text from slide (first 100 characters)
    slide_text = ""
    for shape in slide.shapes:
        if hasattr(shape, "text"):
            slide_text += shape.text[:100] + " "
    
    return {
        "index": slide_index,
        "number": slide_index + 1,
        "preview_text": slide_text.strip()[:100]
    }


def validate_powerpoint_file(file_path: str) -> bool:
    """
    Validate that a file is a valid PowerPoint file
    
    Args:
        file_path: Path to the file
        
    Returns:
        True if valid, False otherwise
    """
    try:
        if not file_path.lower().endswith('.pptx'):
            return False
        
        # Try to open the file
        presentation = Presentation(file_path)
        return len(presentation.slides) > 0
    
    except Exception:
        return False

