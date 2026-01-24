# Quiz Competition App 🏆

A real-time interactive quiz competition platform with seamless PowerPoint integration. This application enables instructors to create and launch quiz competitions directly from PowerPoint presentations, while students participate in real-time through a modern web interface.

## Overview

The Quiz Competition App bridges the gap between traditional presentations and interactive learning. Instructors can create quiz questions directly within PowerPoint slides and launch live competitions during presentations. Students join using simple session codes and compete in real-time with a scoring system that rewards both accuracy and speed.

## Key Features

### For Instructors
- **Quiz Management**: Create, edit, and organize quizzes with multiple-choice questions
- **PowerPoint Integration**: Build quiz questions directly within PowerPoint slides
- **Live Sessions**: Launch real-time quiz competitions with unique session codes
- **Real-time Monitoring**: Track participants, view live leaderboards, and monitor progress
- **Analytics & Export**: Detailed results, performance analytics, and CSV export
- **Student Management**: Track student participation and performance over time

### For Students
- **Easy Joining**: Join sessions with simple 5-character codes
- **Real-time Participation**: Answer questions as they appear with live updates
- **Live Leaderboard**: See rankings update in real-time during competitions
- **Performance Tracking**: View personal performance and historical results

## System Architecture

The application consists of four main components working together:

```
┌─────────────────────────────────────────────────────────────┐
│                    PowerPoint Add-in                         │
│              (Office.js - Browser-based)                     │
│  • Taskpane UI for quiz creation and session management     │
│  • Ribbon buttons for quick actions                          │
│  • Presentation mode integration                             │
└───────────────────────┬─────────────────────────────────────┘
                        │ HTTPS (via ngrok tunnel)
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                    ngrok Tunnel                              │
│         (Public HTTPS endpoint for PowerPoint Online)        │
└───────────────────────┬─────────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                  FastAPI Server                              │
│                    (Port 8765)                              │
│  • REST API for PowerPoint add-in communication              │
│  • Static file serving for add-in assets                │
│  • Session and quiz management endpoints                     │
└───────────────────────┬─────────────────────────────────────┘
                        │
        ┌───────────────┴───────────────┐
        ▼                               ▼
┌──────────────────┐          ┌──────────────────┐
│  PostgreSQL      │          │  Streamlit App    │
│  Database        │          │   (Port 8501)     │
│                  │          │                   │
│  • User data     │          │  • Instructor     │
│  • Quizzes       │          │    dashboard      │
│  • Sessions      │          │  • Student        │
│  • Answers       │          │    interface      │
│  • Scores        │          │  • Analytics      │
└──────────────────┘          └──────────────────┘
```

## Project Structure

```
quiz-competition-app/
│
├── addin/                          # PowerPoint Office.js Add-in
│   ├── manifest/                   # Add-in manifest files
│   │   ├── manifest.xml           # Production (ngrok HTTPS URLs)
│   │   └── manifest.dev.xml       # Development (localhost URLs)
│   ├── src/                        # Source files
│   │   ├── js/                     # JavaScript modules
│   │   ├── css/                    # Stylesheets
│   │   └── html/                   # HTML templates
│   ├── components/                 # Modular HTML components
│   │   ├── auth-section.html      # Authentication UI
│   │   ├── quiz-section.html      # Quiz management UI
│   │   ├── question-section.html  # Question creation UI
│   │   ├── session-section.html   # Session management UI
│   │   └── settings-section.html  # Configuration UI
│   ├── assets/                     # Icons and images
│   └── scripts/                    # Utility scripts
│
├── api/                            # FastAPI Backend
│   └── powerpoint_server.py       # Main API server
│
├── app.py                          # Streamlit Application Entry Point
│
├── database/                       # Database Layer
│   ├── models/                     # SQLAlchemy models
│   │   ├── user.py                # User model
│   │   ├── quiz.py                # Quiz model
│   │   ├── question.py            # Question model
│   │   ├── quiz_session.py        # Session model
│   │   └── student_ansawer.py     # Answer model
│   ├── connection.py               # Database connection
│   ├── base_data_access.py        # Base data access patterns
│   └── enums.py                    # Database enumerations
│
├── features/                       # Business Logic Layer
│   ├── quiz/                       # Quiz management
│   │   ├── quiz_service.py        # Quiz business logic
│   │   └── quiz_data_access.py    # Quiz data operations
│   ├── session/                    # Session management
│   │   ├── session_service.py     # Session business logic
│   │   └── session_data_access.py # Session data operations
│   ├── scoring/                    # Scoring system
│   │   ├── scoring_service.py     # Scoring calculations
│   │   └── scoring_data_access.py # Score data operations
│   ├── student/                    # Student management
│   │   ├── student_service.py      # Student business logic
│   │   └── student_data_access.py # Student data operations
│   └── powerpoint/                 # PowerPoint integration
│       └── powerpoint_service.py  # PowerPoint operations
│
├── orchestrators/                  # Presentation Layer
│   ├── base_orchestrator.py       # Base orchestrator class
│   ├── auth_orchestrator.py       # Authentication orchestration
│   ├── instructor_orchestrator.py # Instructor flow orchestration
│   └── student_orchestrator.py    # Student flow orchestration
│
├── pages/                          # Streamlit Page Entry Points
│   ├── auth.py                    # Authentication page
│   ├── instructor_dashboard.py    # Instructor main page
│   └── student_dashboard.py       # Student main page
│
├── ui/                             # Streamlit UI Components
│   ├── instructor/                # Instructor UI components
│   │   ├── quiz_management.py     # Quiz CRUD interface
│   │   ├── session_management.py  # Session control interface
│   │   ├── leaderboard.py         # Leaderboard display
│   │   ├── results_analytics.py   # Results and analytics
│   │   └── powerpoint_integration.py # PowerPoint setup UI
│   └── student/                    # Student UI components
│       ├── join_session.py         # Session joining interface
│       └── quiz_participation.py   # Quiz participation interface
│
├── shared/                         # Shared Utilities
│   ├── core/                       # Core utilities
│   │   ├── state_manager.py       # State management
│   │   ├── decorators.py          # Common decorators
│   │   └── validators.py          # Input validation
│   ├── auth_helpers.py            # Authentication utilities
│   ├── powerpoint_auth.py         # PowerPoint authentication
│   ├── powerpoint_utils.py        # PowerPoint utilities
│   ├── session_code.py            # Session code generation
│   ├── styles.py                  # UI styling
│   ├── ui_components.py           # Reusable UI components
│   └── notifications.py           # Notification system
│
├── docs/                           # Documentation
│   ├── DEMO_GUIDE.md              # Complete demo walkthrough
│   ├── DEMO_QUICK_REFERENCE.md    # Quick reference card
│   ├── ADDIN_SETUP.md             # Add-in installation guide
│   ├── NGROK_SETUP.md             # ngrok configuration
│   ├── API_ENDPOINTS.md            # API documentation
│   ├── TROUBLESHOOTING.md         # Common issues and solutions
│   └── ...                        # Additional documentation
│
├── config.py                       # Application configuration
├── requirements.txt                # Python dependencies
├── docker-compose.yml              # Docker orchestration
├── Dockerfile                      # Application container
└── *.sh                           # Utility scripts 
```

## Component Responsibilities

### PowerPoint Add-in (`addin/`)
- Provides the user interface within PowerPoint
- Handles quiz question creation from slides
- Manages session launch and control
- Communicates with FastAPI backend via REST API

### FastAPI Server (`api/`)
- Serves the PowerPoint add-in static files
- Provides REST API endpoints for add-in communication
- Handles authentication and authorization
- Manages real-time session state

### Streamlit Application (`app.py` + `pages/` + `ui/`)
- Main web interface for instructors and students
- Instructor dashboard for quiz and session management
- Student interface for joining and participating
- Real-time leaderboard and analytics display

### Database Layer (`database/`)
- Defines data models using SQLAlchemy ORM
- Manages database connections and sessions
- Provides base patterns for data access operations

### Business Logic (`features/`)
- Implements core business rules and workflows
- Handles scoring calculations
- Manages quiz and session lifecycle
- Processes student answers and updates scores

### Orchestrators (`orchestrators/`)
- Coordinates between UI and business logic
- Manages complex multi-step workflows
- Handles error handling and user feedback
- Provides clean separation between presentation and business layers

## Technology Stack

- **Frontend (Web)**: Streamlit 1.31.0
- **Frontend (Add-in)**: Office.js (JavaScript)
- **Backend API**: FastAPI with Uvicorn
- **Database**: PostgreSQL 15
- **ORM**: SQLAlchemy 2.0
- **Authentication**: bcrypt password hashing
- **Tunneling**: ngrok (for PowerPoint Online)
- **Language**: Python 3.11+

## Quick Start

### Prerequisites
- Python 3.11 or higher
- PostgreSQL 12 or higher
- ngrok account (for PowerPoint Online integration)
- Node.js (optional, for add-in development)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd quiz-competition-app
   ```

2. **Set up Python environment**
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   ```

3. **Configure environment**
   ```bash
   cp env.example .env
   # Edit .env with your database credentials
   ```

4. **Initialize database**
   ```bash
   python -c "from database import init_db; init_db()"
   ```

### Running the Application

#### Quick Demo (Automated)
```bash
./demo_start.sh
```
This script starts all services and provides the necessary URLs.

#### Manual Start (Three Terminals)

**Terminal 1 - Streamlit Application:**
```bash
source venv/bin/activate
streamlit run app.py
```
Access at: http://localhost:8501

**Terminal 2 - FastAPI Server:**
```bash
source venv/bin/activate
python3 -m uvicorn api.powerpoint_server:app --host localhost --port 8765 --reload
```
Access at: http://localhost:8765

**Terminal 3 - ngrok Tunnel (for PowerPoint Online):**
```bash
ngrok http 8765
```
Copy the HTTPS URL provided (e.g., `https://abc123.ngrok-free.dev`)

### PowerPoint Add-in Setup

**Quick Setup:**
1. **Update manifest** with your ngrok URL (use `./update_manifest.sh` script)
2. **Upload to PowerPoint Online**: Insert → Add-ins → Upload My Add-in
3. **Select manifest file**: `addin/manifest/manifest.xml`
4. **Configure API URL** in the add-in settings

**📖 Complete Guide:** See [NGROK_SETUP_GUIDE.md](NGROK_SETUP_GUIDE.md) for detailed step-by-step instructions on:
- Setting up ngrok
- Updating the manifest file
- Uploading to PowerPoint Online
- Troubleshooting common issues

For add-in specific details, see [docs/ADDIN_SETUP.md](docs/ADDIN_SETUP.md)

## Workflow

### Instructor Workflow
1. **Authentication**: Login or register as instructor
2. **Quiz Creation**: 
   - Create quiz via web interface, OR
   - Create quiz questions directly in PowerPoint slides
3. **Session Launch**: Start a live session and share the session code
4. **Session Management**: Control question progression, view live leaderboard
5. **Results Review**: Analyze results, export data, view analytics

### Student Workflow
1. **Authentication**: Login or register as student
2. **Join Session**: Enter the 5-character session code
3. **Participate**: Answer questions as they appear
4. **Track Progress**: View live leaderboard and personal ranking
5. **View Results**: See final results and performance summary

## Scoring System

The application uses a speed-based scoring system:
- **Base Points**: 1000 points per correct answer
- **Speed Bonus**: Faster answers receive higher scores
- **Time Penalty**: Points decrease based on time taken
- **Incorrect Answers**: 0 points
- **Leaderboard**: Ranked by total points, then by accuracy

## Configuration

### Environment Variables
- Database connection settings
- Server ports
- Application behavior settings

### Application Settings (`config.py`)
- Scoring parameters
- Time limits
- Session code length
- Auto-refresh intervals
- UI/UX configuration

## Documentation

Comprehensive documentation is available in the `docs/` directory:

- **[Demo Guide](docs/DEMO_GUIDE.md)** - Complete step-by-step demo walkthrough
- **[Quick Reference](docs/DEMO_QUICK_REFERENCE.md)** - One-page quick start guide
- **[Add-in Setup](docs/ADDIN_SETUP.md)** - PowerPoint add-in installation and configuration
- **[ngrok Setup](docs/NGROK_SETUP.md)** - ngrok tunnel configuration guide
- **[API Endpoints](docs/API_ENDPOINTS.md)** - Complete API reference
- **[Troubleshooting](docs/TROUBLESHOOTING.md)** - Common issues and solutions
- **[Integration Overview](docs/INTEGRATION_OVERVIEW.md)** - System architecture details

## Docker Support

The application includes Docker configuration for containerized deployment:

```bash
docker-compose up --build
```

This starts all services including PostgreSQL database.

## Development

### Code Organization Principles
- **Feature-based modules**: Each feature has dedicated service and data access layers
- **Separation of concerns**: Clear boundaries between UI, business logic, and data access
- **Modular architecture**: Reusable components and utilities
- **Type hints**: Enhanced code maintainability and IDE support
- **UUID primary keys**: All entities use UUID for better scalability

### Key Design Patterns
- **Orchestrator Pattern**: Coordinates complex workflows
- **Service Layer**: Encapsulates business logic
- **Data Access Layer**: Abstracts database operations
- **Component-based UI**: Modular Streamlit components

## Stopping Services

Use the provided script:
```bash
./demo_stop.sh
```

Or manually stop each service with `Ctrl+C` in their respective terminals.

## Support

For issues, questions, or contributions, please refer to the documentation in the `docs/` folder or open an issue in the repository.

---

**Built with ❤️ using Python, Streamlit, PostgreSQL, FastAPI, and Office.js**
