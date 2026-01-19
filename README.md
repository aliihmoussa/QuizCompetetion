# Quiz Competition App 🏆

A real-time quiz competition platform with **deep PowerPoint integration**. Built with Python, Streamlit, and PostgreSQL, this platform enables instructors to create and launch interactive quiz competitions directly from PowerPoint presentations, while students participate via a modern web interface.

## Features

### For Instructors
- 📝 Create and manage quizzes with multiple-choice questions
- ✏️ Edit existing quizzes and questions
- 🎮 Start live quiz sessions with unique session codes
- 📊 Real-time participant tracking
- 🏆 Live leaderboard with scoring based on correctness and speed
- 📈 Detailed results and analytics
- 💾 Export results as CSV
- 🔐 Secure authentication and role-based access
- 👥 Student management and tracking
- 📊 **PowerPoint Integration** - Create and launch quizzes directly from PowerPoint presentations

### For Students
- 🎯 Join sessions with simple session codes
- ⚡ Real-time question participation
- 🏅 Live leaderboard updates
- 📊 View personal performance and rankings
- 📱 Modern, responsive UI

## Architecture

```
┌─────────────────┐
│ PowerPoint Add-in│
│  (Office.js)     │
└────────┬─────────┘
         │ HTTPS (via ngrok)
         ▼
┌─────────────────┐
│  ngrok Tunnel   │
│  (Port 8765)    │
└────────┬─────────┘
         │
         ▼
┌─────────────────┐
│  FastAPI Server │
│  (Port 8765)    │
└────────┬─────────┘
         │
         ├──────────────┐
         ▼              ▼
┌──────────────┐  ┌──────────────┐
│  PostgreSQL  │  │ Streamlit App│
│  Database    │  │  (Port 8501) │
└──────────────┘  └──────────────┘
```

## Quick Start

### Prerequisites

- Python 3.8+
- PostgreSQL 12+
- ngrok account (for PowerPoint Online)

### Installation

1. **Clone the repository:**
```bash
git clone <repository-url>
cd quiz-competition-app
```

2. **Create virtual environment:**
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

3. **Install dependencies:**
```bash
pip install -r requirements.txt
```

4. **Set up database:**
```bash
# Create PostgreSQL database
createdb quizdb

# Or use Docker
docker-compose up -d postgres
```

5. **Configure environment:**
```bash
cp env.example .env
# Edit .env with your database credentials
```

6. **Initialize database:**
```bash
python -c "from database import init_db; init_db()"
```

7. **Start services:**

**Terminal 1 - Streamlit App:**
```bash
streamlit run app.py
```

**Terminal 2 - FastAPI Server:**
```bash
python start_powerpoint_api.sh
# or
uvicorn api.powerpoint_server:app --host localhost --port 8765
```

**Terminal 3 - Add-in Server (for development):**
```bash
cd addin
python3 -m http.server 3000
```

**Terminal 4 - ngrok (for PowerPoint Online):**
```bash
ngrok http 8765
```

8. **Access the application:**
- Streamlit: http://localhost:8501
- API Server: http://localhost:8765
- Add-in: http://localhost:3000

### PowerPoint Add-in Setup

**For PowerPoint Online:**
1. Start ngrok: `ngrok http 8765`
2. Update `addin/manifest/manifest.xml` with ngrok HTTPS URL
3. Upload manifest in PowerPoint Online: Insert → Add-ins → Upload My Add-in

**For PowerPoint Desktop:**
1. Use `addin/manifest/manifest.dev.xml` (localhost URLs)
2. Sideload via: Insert → Get Add-ins → Upload My Add-in

See [docs/ADDIN_SETUP.md](docs/ADDIN_SETUP.md) for detailed instructions.

## Project Structure

```
quiz-competition-app/
├── addin/                    # PowerPoint add-in
│   ├── manifest/            # Manifest files (prod/dev)
│   ├── src/
│   │   ├── js/              # JavaScript files
│   │   │   ├── api-client.js
│   │   │   ├── taskpane.js
│   │   │   ├── ribbon.js
│   │   │   └── presentation-handler.js
│   │   ├── css/             # Stylesheets
│   │   └── html/            # HTML templates
│   ├── components/          # HTML components
│   ├── assets/              # Icons and images
│   ├── scripts/             # Utility scripts
│   └── README.md            # Add-in specific docs
├── api/                      # FastAPI server
│   └── powerpoint_server.py
├── app.py                   # Streamlit application
├── database/                # Database models and access
├── features/                # Business logic
│   ├── quiz/
│   ├── session/
│   ├── scoring/
│   └── student/
├── shared/                  # Shared utilities
├── ui/                      # Streamlit UI components
├── orchestrators/           # Presentation layer
├── pages/                   # Page entry points
├── docs/                    # Documentation
│   ├── INTEGRATION_OVERVIEW.md
│   ├── NGROK_SETUP.md
│   ├── ADDIN_SETUP.md
│   ├── MANIFEST_CONFIG.md
│   ├── API_ENDPOINTS.md
│   └── TROUBLESHOOTING.md
└── README.md               # This file
```

## Documentation

Comprehensive documentation is available in the `docs/` folder:

- **[Integration Overview](docs/INTEGRATION_OVERVIEW.md)** - System architecture and data flow
- **[ngrok Setup](docs/NGROK_SETUP.md)** - Detailed ngrok configuration guide
- **[Add-in Setup](docs/ADDIN_SETUP.md)** - PowerPoint add-in installation and configuration
- **[Manifest Configuration](docs/MANIFEST_CONFIG.md)** - Understanding and configuring manifest.xml
- **[API Endpoints](docs/API_ENDPOINTS.md)** - Complete API reference
- **[Troubleshooting](docs/TROUBLESHOOTING.md)** - Common issues and solutions

## Usage Guide

### For Instructors

1. **Register/Login** as an instructor
2. **Create a Quiz:**
   - Go to "Create Quiz"
   - Enter quiz title and description
   - Add questions with 4 options each
   - Mark the correct answer
   - Set time limit per question (default: 30 seconds)
3. **Or Use PowerPoint Add-in:**
   - Open PowerPoint
   - Use "Add Multiple Choice" button
   - Create questions directly in slides
4. **Start a Session:**
   - Select a quiz
   - Click "Start Session"
   - Share the session code with students
5. **Run the Competition:**
   - Navigate to "Active Session"
   - Progress through questions
   - View real-time leaderboard
   - End session when complete

### For Students

1. **Register/Login** as a student
2. **Join a Session:**
   - Enter the session code
   - Click "Join Session"
3. **Participate:**
   - Answer questions quickly (speed matters!)
   - View your ranking on leaderboard
   - Progress through all questions

## Scoring System

- **Base Points:** 1000 points per correct answer
- **Speed Bonus:** Faster submissions get higher scores
  - Formula: `points = 1000 - (time_taken / time_limit) × 300`
- **Incorrect Answer:** 0 points
- **Leaderboard Ranking:** Sorted by total points, then by accuracy

## Tech Stack

- **Frontend:** Streamlit 1.31.0
- **Backend:** Python 3.11+ with FastAPI
- **Database:** PostgreSQL 15
- **ORM:** SQLAlchemy 2.0
- **PowerPoint Integration:** Office.js add-in
- **Tunneling:** ngrok (for PowerPoint Online)
- **Authentication:** bcrypt for password hashing

## Configuration

### Environment Variables (.env)

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=quizdb
DB_USER=quizuser
DB_PASSWORD=quizpass
POWERPOINT_API_PORT=8765
STREAMLIT_SERVER_PORT=8501
```

### Application Settings (config.py)

```python
BASE_POINTS = 1000
SPEED_PENALTY_MULTIPLIER = 0.3
DEFAULT_QUESTION_TIME = 30
SESSION_CODE_LENGTH = 5
```

## Development

### Code Organization

- **Feature-based modules** - Each feature has its own service and data access layer
- **Separation of concerns** - UI, business logic, and data access are clearly separated
- **Modular add-in** - HTML components split for better maintainability
- **Type hints** - Code includes type hints for better IDE support
- **UUID primary keys** - All entities use UUID

### Running in Development

```bash
# Start all services
./start.sh

# Or individually:
streamlit run app.py &
python start_powerpoint_api.sh &
cd addin && python3 -m http.server 3000 &
ngrok http 8765
```

## PowerPoint Integration

The platform's core feature is seamless PowerPoint integration:

- ✅ Create quiz questions directly in PowerPoint slides
- ✅ One-click launch during presentations
- ✅ Real-time synchronization
- ✅ Works with PowerPoint Online and Desktop
- ✅ Cross-platform support

**Quick Setup:**
1. Start API server and ngrok
2. Configure add-in (see [docs/ADDIN_SETUP.md](docs/ADDIN_SETUP.md))
3. Upload manifest to PowerPoint
4. Start creating questions!

## Docker Support

```bash
# Build and run
docker-compose up --build

# Services:
# - Streamlit: http://localhost:8501
# - FastAPI: http://localhost:8765
# - Add-in: http://localhost:3000
# - PostgreSQL: localhost:5410
```

## Troubleshooting

See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) for common issues and solutions.

Common issues:
- Add-in not loading → Check manifest and server
- API connection failed → Verify ngrok and API server
- Authentication issues → Clear stored credentials
- Database errors → Check connection and migrations

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License.

## Support

For issues, questions, or suggestions, please open an issue on the GitHub repository.

---

Built with ❤️ using Python, Streamlit, PostgreSQL, and Office.js
