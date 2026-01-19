"""
PowerPoint Integration API Server
FastAPI server for handling PowerPoint quiz launch requests
"""
from fastapi import FastAPI, HTTPException, Query, Body
from fastapi.responses import RedirectResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from database.connection import DatabaseManager
from features.session import SessionService
from features.quiz import QuizService
from shared.powerpoint_auth import validate_token, validate_instructor, generate_token
from shared.auth_helpers import verify_password
from database.models.user import User
from database.enums import UserRole
import config
import logging
import os
from pathlib import Path
from typing import List, Dict, Optional
from pydantic import BaseModel

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize FastAPI app
app = FastAPI(
    title="Quiz Competition PowerPoint API",
    description="API server for PowerPoint integration with quiz competition app",
    version="1.0.0"
)

# Add CORS middleware for Office.js add-in
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify exact origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database manager
db_manager = DatabaseManager()

# Get add-in directory path
BASE_DIR = Path(__file__).parent.parent
ADDIN_DIR = BASE_DIR / "addin"

# Serve add-in entry files FIRST (before static mounts)
# These need to be registered before static file mounts
@app.get("/taskpane.html")
async def serve_taskpane():
    """Serve the main taskpane HTML file"""
    taskpane_path = ADDIN_DIR / "taskpane.html"
    if taskpane_path.exists():
        return FileResponse(taskpane_path, media_type="text/html")
    raise HTTPException(status_code=404, detail="taskpane.html not found")

@app.get("/ribbon.js")
async def serve_ribbon():
    """Serve the ribbon JavaScript file"""
    ribbon_path = ADDIN_DIR / "ribbon.js"
    if ribbon_path.exists():
        return FileResponse(ribbon_path, media_type="application/javascript")
    raise HTTPException(status_code=404, detail="ribbon.js not found")

# Mount static files for add-in AFTER specific routes
# This allows the FastAPI server to serve add-in files through ngrok
if ADDIN_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(ADDIN_DIR / "assets")), name="assets")
    app.mount("/components", StaticFiles(directory=str(ADDIN_DIR / "components")), name="components")
    app.mount("/src", StaticFiles(directory=str(ADDIN_DIR / "src")), name="src")
    app.mount("/manifest", StaticFiles(directory=str(ADDIN_DIR / "manifest")), name="manifest")
    logger.info(f"✅ Static files mounted from: {ADDIN_DIR}")
else:
    logger.warning(f"⚠️  Add-in directory not found: {ADDIN_DIR}")

# Pydantic models for request bodies
class AuthenticateRequest(BaseModel):
    email: str
    password: str

class CreateQuestionRequest(BaseModel):
    quiz_id: Optional[str] = None  # Optional for backward compatibility
    slide_index: int
    question_text: str
    options: List[Dict]
    time_limit: int = 30
    competition_mode: bool = True
    play_options: Optional[Dict] = None
    instructor_id: str
    token: str

class CreateQuizRequest(BaseModel):
    title: str
    description: str = ""
    instructor_id: str
    token: str

class CreateSessionRequest(BaseModel):
    quiz_id: str
    instructor_id: str
    token: str

class StartSessionRequest(BaseModel):
    session_id: str
    instructor_id: str
    token: str

class EndSessionRequest(BaseModel):
    session_id: str
    instructor_id: str
    token: str

class UpdateQuestionRequest(BaseModel):
    question_text: str
    options: List[Dict]
    time_limit: int = 30
    competition_mode: bool = True
    play_options: Optional[Dict] = None


@app.get("/powerpoint/status")
async def health_check():
    """
    Health check endpoint
    
    Returns:
        Status of the API server
    """
    return {
        "status": "online",
        "service": "powerpoint-api",
        "version": "1.0.0"
    }


@app.post("/powerpoint/validate/{quiz_id}")
async def validate_quiz(
    quiz_id: str,
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Validate that a quiz exists and is ready for launch
    
    Args:
        quiz_id: UUID of the quiz
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Validation result
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    # Validate instructor
    if not validate_instructor(instructor_id):
        raise HTTPException(status_code=403, detail="Invalid instructor")
    
    try:
        with db_manager.get_session() as db:
            quiz_service = QuizService(db)
            quiz = quiz_service.get_quiz(quiz_id)
            
            if not quiz:
                return {
                    "valid": False,
                    "message": "Quiz not found"
                }
            
            # Check if quiz belongs to instructor
            if str(quiz.instructor_id) != instructor_id:
                return {
                    "valid": False,
                    "message": "Quiz does not belong to this instructor"
                }
            
            # Validate quiz has questions
            questions = quiz_service.get_quiz_questions(quiz_id)
            if not questions:
                return {
                    "valid": False,
                    "message": "Quiz has no questions"
                }
            
            validation_result = quiz_service.validate_quiz_completeness(quiz_id)
            
            return {
                "valid": validation_result['valid'],
                "message": validation_result.get('message', 'Quiz is ready'),
                "quiz_title": quiz.title,
                "question_count": len(questions)
            }
    
    except Exception as e:
        logger.error(f"Error validating quiz: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/powerpoint/launch-quiz/{quiz_id}")
@app.post("/powerpoint/launch-quiz/{quiz_id}")
async def launch_quiz(
    quiz_id: str,
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token"),
    auto_start: bool = Query(False, description="Automatically start the session")
):
    """
    Launch a quiz session from PowerPoint
    Supports both GET (for PowerPoint hyperlinks) and POST methods
    
    Args:
        quiz_id: UUID of the quiz
        instructor_id: UUID of the instructor
        token: Authentication token
        auto_start: Whether to automatically start the session
        
    Returns:
        Redirect to Streamlit session management page
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    # Validate instructor
    if not validate_instructor(instructor_id):
        raise HTTPException(status_code=403, detail="Invalid instructor")
    
    try:
        with db_manager.get_session() as db:
            # Validate quiz exists
            quiz_service = QuizService(db)
            quiz = quiz_service.get_quiz(quiz_id)
            
            if not quiz:
                # Redirect to error page or show error
                error_url = f"http://localhost:{config.STREAMLIT_SERVER_PORT}/?error=quiz_not_found"
                return RedirectResponse(url=error_url)
            
            # Check if quiz belongs to instructor
            if str(quiz.instructor_id) != instructor_id:
                error_url = f"http://localhost:{config.STREAMLIT_SERVER_PORT}/?error=unauthorized"
                return RedirectResponse(url=error_url)
            
            # Validate quiz has questions
            questions = quiz_service.get_quiz_questions(quiz_id)
            if not questions:
                error_url = f"http://localhost:{config.STREAMLIT_SERVER_PORT}/?error=no_questions"
                return RedirectResponse(url=error_url)
            
            # Create session
            session_service = SessionService(db)
            session = session_service.create_session(quiz_id, instructor_id)
            
            if not session:
                error_url = f"http://localhost:{config.STREAMLIT_SERVER_PORT}/?error=session_creation_failed"
                return RedirectResponse(url=error_url)
            
            # Auto-start if requested
            if auto_start:
                result = session_service.start_session(session.id)
                if not result.get('success'):
                    logger.warning(f"Failed to auto-start session {session.id}")
            
            # Redirect to Streamlit session management
            redirect_url = (
                f"http://localhost:{config.STREAMLIT_SERVER_PORT}/?"
                f"session_id={session.id}&"
                f"powerpoint=true"
            )
            
            logger.info(f"Quiz {quiz_id} launched via PowerPoint by instructor {instructor_id}")
            
            return RedirectResponse(url=redirect_url)
    
    except Exception as e:
        logger.error(f"Error launching quiz: {e}", exc_info=True)
        error_url = f"http://localhost:{config.STREAMLIT_SERVER_PORT}/?error=server_error"
        return RedirectResponse(url=error_url)


@app.get("/powerpoint/session/{session_id}/results")
async def get_session_results(
    session_id: str,
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Get real-time quiz results for a session
    
    Args:
        session_id: UUID of the session
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Session results data
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            from features.session import SessionService
            from features.scoring import ScoringService
            
            session_service = SessionService(db)
            scoring_service = ScoringService(db)
            
            session = session_service.get_session(session_id)
            
            if not session:
                raise HTTPException(status_code=404, detail="Session not found")
            
            # Check instructor owns session
            if str(session.instructor_id) != instructor_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
            
            # Get results
            participants = session_service.get_participants(session_id)
            leaderboard = scoring_service.calculate_leaderboard(session)
            
            return {
                "session_id": str(session.id),
                "session_code": session.session_code,
                "quiz_title": session.quiz.title,
                "participant_count": len(participants),
                "leaderboard": [
                    {
                        "rank": entry.get('rank', idx + 1),
                        "student_name": entry['student_name'],
                        "score": entry['total_points'],
                        "correct_answers": entry.get('correct_count', 0)
                    }
                    for idx, entry in enumerate(leaderboard[:10])  # Top 10
                ]
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting session results: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/powerpoint/session/{session_id}/leaderboard")
async def get_session_leaderboard(
    session_id: str,
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Get real-time leaderboard for a session
    
    Args:
        session_id: UUID of the session
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Leaderboard data
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            from features.session import SessionService
            from features.scoring import ScoringService
            
            session_service = SessionService(db)
            scoring_service = ScoringService(db)
            
            session = session_service.get_session(session_id)
            
            if not session:
                raise HTTPException(status_code=404, detail="Session not found")
            
            # Check instructor owns session
            if str(session.instructor_id) != instructor_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
            
            leaderboard = scoring_service.calculate_leaderboard(session)
            
            return {
                "session_id": str(session.id),
                "leaderboard": [
                    {
                        "rank": entry.get('rank', idx + 1),
                        "student_name": entry['student_name'],
                        "score": entry['total_points'],
                        "correct_answers": entry['correct_count']
                    }
                    for idx, entry in enumerate(leaderboard)
                ]
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting leaderboard: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/powerpoint/session/{session_id}/question/{question_id}/results")
async def get_question_results(
    session_id: str,
    question_id: str,
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Get real-time results for a specific question in a session
    
    Args:
        session_id: UUID of the session
        question_id: UUID of the question
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Question results with answer distribution and student responses
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            from features.session import SessionService
            from features.scoring import ScoringService
            from features.quiz import QuestionDataAccess
            
            session_service = SessionService(db)
            scoring_service = ScoringService(db)
            question_data = QuestionDataAccess(db)
            
            session = session_service.get_session(session_id)
            
            if not session:
                raise HTTPException(status_code=404, detail="Session not found")
            
            # Check instructor owns session
            if str(session.instructor_id) != instructor_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
            
            question = question_data.get_question_by_id(question_id)
            
            if not question:
                raise HTTPException(status_code=404, detail="Question not found")
            
            # CRITICAL: Verify question belongs to the session's quiz
            if str(question.quiz_id) != str(session.quiz_id):
                raise HTTPException(
                    status_code=400, 
                    detail=f"Question does not belong to the quiz associated with this session. Question belongs to quiz {question.quiz_id}, but session is for quiz {session.quiz_id}"
                )
            
            # Get all answers for this question in this session
            from features.scoring.scoring_data_access import ScoringDataAccess
            scoring_data = ScoringDataAccess(db)
            answers = scoring_data.get_answers_by_question(question_id)
            
            # Filter answers for this session
            session_answers = [a for a in answers if str(a.session_id) == session_id]
            
            # Count answers by option
            option_counts = {}
            student_responses = []
            
            for opt in sorted(question.options, key=lambda x: x.option_order):
                option_letter = chr(64 + opt.option_order)  # A, B, C, D
                option_counts[option_letter] = {
                    "text": opt.option_text,
                    "count": 0,
                    "is_correct": opt.is_correct,
                    "percentage": 0
                }
            
            # Count student responses
            for answer in session_answers:
                if answer.selected_option:
                    option_order = answer.selected_option.option_order
                    option_letter = chr(64 + option_order)
                    
                    if option_letter in option_counts:
                        option_counts[option_letter]["count"] += 1
                    
                    # Get student info
                    student_responses.append({
                        "student_name": answer.student.username if answer.student else "Unknown",
                        "option": option_letter,
                        "option_text": answer.selected_option.option_text if answer.selected_option else "",
                        "is_correct": answer.selected_option.is_correct if answer.selected_option else False,
                        "submitted_at": answer.submitted_at.isoformat() if answer.submitted_at else None
                    })
            
            # Calculate percentages
            total_responses = len(session_answers)
            for option_letter, data in option_counts.items():
                if total_responses > 0:
                    data["percentage"] = round((data["count"] / total_responses) * 100, 1)
            
            return {
                "question_id": str(question.id),
                "question_text": question.question_text,
                "session_id": str(session.id),
                "total_responses": total_responses,
                "option_distribution": option_counts,
                "student_responses": student_responses[:20],  # Limit to 20 most recent
                "correct_answer": [chr(64 + opt.option_order) for opt in question.options if opt.is_correct]
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting question results: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


# ==================== Add-in Endpoints ====================

@app.post("/powerpoint/add-in/authenticate")
async def authenticate_instructor(request: AuthenticateRequest):
    """
    Authenticate instructor from PowerPoint add-in
    
    Args:
        email: Instructor email
        password: Instructor password
        
    Returns:
        instructor_id and authentication token
    """
    try:
        with db_manager.get_session() as db:
            # Find user by email
            user = db.query(User).filter(
                User.username == request.email,
                User.role == UserRole.INSTRUCTOR
            ).first()
            
            if not user:
                raise HTTPException(status_code=401, detail="Invalid email or password")
            
            # Verify password
            if not verify_password(request.password, user.password_hash):
                raise HTTPException(status_code=401, detail="Invalid email or password")
            
            # Generate token
            token = generate_token(str(user.id))
            
            return {
                "instructor_id": str(user.id),
                "token": token,
                "email": user.username
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error authenticating instructor: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.post("/powerpoint/add-in/create-question")
async def create_question_from_ppt(request: CreateQuestionRequest):
    """
    Create question in platform from PowerPoint add-in
    
    Args:
        slide_index: Index of the slide (0-based)
        question_text: Question text
        options: List of option dictionaries with text, order, is_correct
        time_limit: Time limit in seconds
        competition_mode: Whether to use competition scoring
        play_options: Play options dictionary
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Created question data
    """
    # Validate token
    if not validate_token(request.token, request.instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    # Validate instructor
    if not validate_instructor(request.instructor_id):
        raise HTTPException(status_code=403, detail="Invalid instructor")
    
    try:
        with db_manager.get_session() as db:
            quiz_service = QuizService(db)
            
            # Use provided quiz_id or get/create default
            if request.quiz_id:
                quiz = quiz_service.get_quiz(request.quiz_id)
                if not quiz:
                    raise HTTPException(status_code=404, detail="Quiz not found")
                if str(quiz.instructor_id) != request.instructor_id:
                    raise HTTPException(status_code=403, detail="Unauthorized")
            else:
                # Get or create a default quiz for this instructor (backward compatibility)
                quizzes = quiz_service.get_instructor_quizzes(request.instructor_id)
                
                if not quizzes:
                    # Create a default quiz
                    quiz = quiz_service.create_quiz(
                        title="PowerPoint Quiz",
                        description="Quiz created from PowerPoint add-in",
                        instructor_id=request.instructor_id
                    )
                else:
                    # Use the first quiz (or most recent)
                    quiz = quizzes[0]
            
            # Get next question order
            existing_questions = quiz_service.get_quiz_questions(quiz.id)
            next_order = len(existing_questions) + 1
            
            # Create question
            question = quiz_service.add_question(
                quiz_id=quiz.id,
                question_text=request.question_text,
                question_order=next_order,
                options=request.options,
                time_limit=request.time_limit
            )
            
            logger.info(f"Question created from PowerPoint add-in: {question.id}")
            
            return {
                "question_id": str(question.id),
                "quiz_id": str(quiz.id),
                "question_order": question.question_order,
                "message": "Question created successfully"
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating question from add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/powerpoint/add-in/launch-question")
async def launch_question_from_addin(
    question_id: str = Query(..., description="Question UUID"),
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Launch question session when button clicked in PowerPoint
    
    Args:
        question_id: UUID of the question
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Redirect to Streamlit session management page
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            from features.quiz import QuestionDataAccess
            
            question_data = QuestionDataAccess(db)
            question = question_data.get_question_by_id(question_id)
            
            if not question:
                raise HTTPException(status_code=404, detail="Question not found")
            
            # Check instructor owns the question's quiz
            if str(question.quiz.instructor_id) != instructor_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
            
            # Get or create session for this quiz
            session_service = SessionService(db)
            
            # Check for existing active session
            from database.models import SessionStatus
            active_sessions = session_service.get_active_sessions_with_details(instructor_id)
            session = None
            
            for s in active_sessions:
                if s['session'].quiz_id == question.quiz_id:
                    session = s['session']
                    break
            
            # Create new session if none exists
            if not session:
                session = session_service.create_session(question.quiz_id, instructor_id)
            
            # Start session if not already started
            if session.status != SessionStatus.ACTIVE:
                session_service.start_session(session.id)
            
            # Set current question
            session_service.session_data.update_current_question(session.id, question_id)
            
            # TODO: Add question_start_time field to QuizSession model for accurate per-question scoring
            # For now, we use session.start_time for all questions
            # session.question_start_time = datetime.utcnow()
            db.commit()
            
            # Get play options from query params if provided
            from fastapi import Request
            play_options = {
                'minimize_results': False,
                'auto_close': False
            }
            
            # Try to get play options from query params
            # Note: These would ideally come from slide tags, but for now we'll use defaults
            # The Streamlit UI can check for these in session state
            
            # Redirect to Streamlit session management with play options
            redirect_url = (
                f"http://localhost:{config.STREAMLIT_SERVER_PORT}/?"
                f"session_id={session.id}&"
                f"powerpoint=true&"
                f"question_id={question_id}"
            )
            
            logger.info(f"Question {question_id} launched from add-in by instructor {instructor_id}")
            
            return RedirectResponse(url=redirect_url)
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error launching question from add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/powerpoint/add-in/quizzes")
async def get_instructor_quizzes(
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Get instructor's quizzes and questions for add-in
    
    Args:
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        List of quizzes with their questions
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            quiz_service = QuizService(db)
            quizzes = quiz_service.get_instructor_quizzes(instructor_id)
            
            result = []
            for quiz in quizzes:
                questions = quiz_service.get_quiz_questions(quiz.id)
                result.append({
                    "quiz_id": str(quiz.id),
                    "title": quiz.title,
                    "description": quiz.description,
                    "question_count": len(questions),
                    "questions": [
                        {
                            "question_id": str(q.id),
                            "question_text": q.question_text,
                            "question_order": q.question_order,
                            "time_limit": q.time_limit,
                            "options": [
                                {
                                    "text": opt.option_text,
                                    "order": opt.option_order,
                                    "is_correct": opt.is_correct
                                }
                                for opt in sorted(q.options, key=lambda x: x.option_order)
                            ]
                        }
                        for q in questions
                    ]
                })
            
            return {
                "quizzes": result
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting quizzes for add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.post("/powerpoint/add-in/create-session")
async def create_session_from_addin(request: CreateSessionRequest):
    """
    Create a new quiz session from add-in
    
    Args:
        quiz_id: UUID of the quiz
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Session data including session_code
    """
    # Validate token
    if not validate_token(request.token, request.instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            session_service = SessionService(db)
            session = session_service.create_session(request.quiz_id, request.instructor_id)
            
            if not session:
                raise HTTPException(status_code=500, detail="Failed to create session")
            
            return {
                "session_id": str(session.id),
                "session_code": session.session_code,
                "quiz_id": str(session.quiz_id),
                "status": session.status.value
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating session from add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.post("/powerpoint/add-in/start-session")
async def start_session_from_addin(request: StartSessionRequest):
    """
    Start a quiz session from add-in
    
    Args:
        session_id: UUID of the session
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Session status
    """
    # Validate token
    if not validate_token(request.token, request.instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            session_service = SessionService(db)
            result = session_service.start_session(request.session_id)
            
            if not result.get('success'):
                raise HTTPException(status_code=400, detail=result.get('message', 'Failed to start session'))
            
            session = session_service.get_session(request.session_id)
            
            return {
                "session_id": str(session.id),
                "status": session.status.value,
                "session_code": session.session_code
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error starting session from add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.post("/powerpoint/add-in/end-session")
async def end_session_from_addin(request: EndSessionRequest):
    """
    End a quiz session from add-in
    
    Args:
        session_id: UUID of the session
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Session status
    """
    # Validate token
    if not validate_token(request.token, request.instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            from database.enums import SessionStatus
            session_service = SessionService(db)
            session = session_service.get_session(request.session_id)
            
            if not session:
                raise HTTPException(status_code=404, detail="Session not found")
            
            if str(session.instructor_id) != request.instructor_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
            
            session = session_service.end_session(request.session_id)
            
            return {
                "session_id": str(session.id),
                "status": session.status.value
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error ending session from add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/powerpoint/session/{session_id}/info")
async def get_session_info_endpoint(
    session_id: str,
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Get session information including participant count
    
    Args:
        session_id: UUID of the session
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Session info with participant count
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            session_service = SessionService(db)
            session = session_service.get_session(session_id)
            
            if not session:
                raise HTTPException(status_code=404, detail="Session not found")
            
            if str(session.instructor_id) != instructor_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
            
            participants = session_service.get_participants(session_id)
            
            return {
                "session_id": str(session.id),
                "session_code": session.session_code,
                "status": session.status.value,
                "quiz_id": str(session.quiz_id) if session.quiz_id else None,
                "quiz_title": session.quiz.title if session.quiz else "N/A",
                "participant_count": len(participants)
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting session info: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.post("/powerpoint/add-in/create-quiz")
async def create_quiz_from_addin(request: CreateQuizRequest):
    """
    Create a new quiz from add-in
    
    Args:
        title: Quiz title
        description: Quiz description
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Created quiz data
    """
    # Validate token
    if not validate_token(request.token, request.instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    # Validate instructor
    if not validate_instructor(request.instructor_id):
        raise HTTPException(status_code=403, detail="Invalid instructor")
    
    try:
        with db_manager.get_session() as db:
            quiz_service = QuizService(db)
            quiz = quiz_service.create_quiz(
                title=request.title,
                description=request.description,
                instructor_id=request.instructor_id
            )
            
            logger.info(f"Quiz created from PowerPoint add-in: {quiz.id}")
            
            return {
                "quiz_id": str(quiz.id),
                "title": quiz.title,
                "description": quiz.description,
                "message": "Quiz created successfully"
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating quiz from add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.get("/powerpoint/add-in/question/{question_id}")
async def get_question_from_addin(
    question_id: str,
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Get a question with its options
    
    Args:
        question_id: UUID of the question
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Question data with options
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            from features.quiz import QuestionDataAccess
            
            question_data = QuestionDataAccess(db)
            question = question_data.get_question_by_id(question_id)
            
            if not question:
                raise HTTPException(status_code=404, detail="Question not found")
            
            # Check instructor owns the question's quiz
            if str(question.quiz.instructor_id) != instructor_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
            
            # Get options
            options = []
            for opt in sorted(question.options, key=lambda x: x.option_order):
                options.append({
                    "text": opt.option_text,
                    "order": opt.option_order,
                    "is_correct": opt.is_correct
                })
            
            return {
                "question_id": str(question.id),
                "question_text": question.question_text,
                "question_order": question.question_order,
                "time_limit": question.time_limit,
                "options": options
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting question from add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.put("/powerpoint/add-in/question/{question_id}")
async def update_question_from_addin(
    question_id: str,
    request: UpdateQuestionRequest,
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Update a question from add-in
    
    Args:
        question_id: UUID of the question
        request: Update question data
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Updated question data
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            from features.quiz import QuestionDataAccess
            
            question_data = QuestionDataAccess(db)
            question = question_data.get_question_by_id(question_id)
            
            if not question:
                raise HTTPException(status_code=404, detail="Question not found")
            
            # Check instructor owns the question's quiz
            if str(question.quiz.instructor_id) != instructor_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
            
            # Update question
            quiz_service = QuizService(db)
            updated_question = quiz_service.update_question(
                question_id=question_id,
                question_text=request.question_text,
                options=request.options,
                time_limit=request.time_limit
            )
            
            if not updated_question:
                raise HTTPException(status_code=500, detail="Failed to update question")
            
            logger.info(f"Question updated from PowerPoint add-in: {question_id}")
            
            return {
                "question_id": str(updated_question.id),
                "message": "Question updated successfully"
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error updating question from add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@app.delete("/powerpoint/add-in/question/{question_id}")
async def delete_question_from_addin(
    question_id: str,
    instructor_id: str = Query(..., description="Instructor UUID"),
    token: str = Query(..., description="Authentication token")
):
    """
    Delete a question from add-in
    
    Args:
        question_id: UUID of the question
        instructor_id: UUID of the instructor
        token: Authentication token
        
    Returns:
        Deletion confirmation
    """
    # Validate token
    if not validate_token(token, instructor_id):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    try:
        with db_manager.get_session() as db:
            from features.quiz import QuestionDataAccess
            
            question_data = QuestionDataAccess(db)
            question = question_data.get_question_by_id(question_id)
            
            if not question:
                raise HTTPException(status_code=404, detail="Question not found")
            
            # Check instructor owns the question's quiz
            if str(question.quiz.instructor_id) != instructor_id:
                raise HTTPException(status_code=403, detail="Unauthorized")
            
            # Delete question
            question_data.delete(question)
            question_data.commit()
            
            logger.info(f"Question deleted from PowerPoint add-in: {question_id}")
            
            return {
                "message": "Question deleted successfully"
            }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error deleting question from add-in: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host=config.POWERPOINT_API_HOST,
        port=config.POWERPOINT_API_PORT,
        log_level="info"
    )

