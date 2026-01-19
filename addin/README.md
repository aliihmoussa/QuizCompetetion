# PowerPoint Office.js Add-in

This is the core component of the Quiz Competition Platform. The Office.js add-in enables seamless interaction between PowerPoint presentations and the quiz competition system, allowing instructors to create and launch quiz questions directly from PowerPoint slides.

## Features

- ✅ Create quiz questions directly in PowerPoint slides
- ✅ One-click launch during presentations
- ✅ Real-time session management
- ✅ Works with PowerPoint Online and Desktop
- ✅ Modular component architecture
- ✅ Enhanced error handling and retry logic

## Structure

```
addin/
├── manifest/                # Manifest files
│   ├── manifest.xml        # Production (ngrok HTTPS URLs)
│   └── manifest.dev.xml     # Development (localhost URLs)
├── src/
│   ├── js/                 # JavaScript files
│   │   ├── api-client.js   # API communication with timeout/retry
│   │   ├── taskpane.js    # Main application logic
│   │   ├── ribbon.js      # Ribbon button handlers
│   │   ├── presentation-handler.js  # Presentation mode handling
│   │   └── component-loader.js      # Component loading utility
│   ├── css/
│   │   └── taskpane.css   # Stylesheets
│   └── html/
│       └── taskpane.html   # Main HTML template
├── components/              # Modular HTML components
│   ├── auth-section.html
│   ├── quiz-section.html
│   ├── question-section.html
│   ├── settings-section.html
│   ├── session-section.html
│   ├── loading-indicator.html
│   └── results-modal.html
├── assets/                 # Icons and images
│   ├── icon-16.png
│   ├── icon-32.png
│   ├── icon-64.png
│   └── icon-80.png
├── scripts/
│   └── start_server.sh     # Development server script
├── taskpane.html          # Entry point (loads components)
├── ribbon.js              # Ribbon handlers (for manifest)
└── README.md             # This file
```

## Quick Start

### 1. Start Development Server

```bash
cd addin
python3 -m http.server 3000
# or
./scripts/start_server.sh
```

### 2. Start API Server

```bash
# In project root
python start_powerpoint_api.sh
# or
uvicorn api.powerpoint_server:app --host localhost --port 8765
```

### 3. Start ngrok (for PowerPoint Online)

```bash
ngrok http 8765
```

### 4. Configure Add-in

**For PowerPoint Online:**
1. Copy ngrok HTTPS URL (e.g., `https://abc123.ngrok-free.dev`)
2. Update `manifest/manifest.xml` with ngrok URL
3. Upload manifest in PowerPoint Online

**For PowerPoint Desktop:**
1. Use `manifest/manifest.dev.xml` (localhost URLs)
2. Sideload via PowerPoint

### 5. Configure API URL

1. Open add-in task pane
2. Scroll to Settings section
3. Enter API URL (ngrok URL for Online, localhost:8765 for Desktop)
4. Click "Save API URL"
5. Test connection

## Installation

### PowerPoint Online

1. **Update Manifest:**
   - Edit `manifest/manifest.xml`
   - Replace all URLs with your ngrok HTTPS URL
   - Example: `https://abc123.ngrok-free.dev`

2. **Upload Manifest:**
   - Go to https://office.live.com/start/PowerPoint.aspx
   - Insert → Add-ins → My Add-ins
   - Upload My Add-in
   - Select `manifest/manifest.xml` or enter ngrok URL

3. **Configure API:**
   - Open task pane
   - Go to Settings
   - Enter ngrok URL
   - Save and test

### PowerPoint Desktop

1. **Start Development Server:**
   ```bash
   python3 -m http.server 3000
   ```

2. **Sideload Add-in:**
   - Insert → Get Add-ins → My Add-ins
   - Upload My Add-in
   - Select `manifest/manifest.dev.xml`

3. **Configure API:**
   - Default `http://localhost:8765` should work
   - Or configure ngrok URL if needed

## Usage

### Creating Questions

1. Click "Add Multiple Choice" button in ribbon
2. Or open task pane via "Quiz Settings" button
3. Select or create a quiz
4. Fill in question form:
   - Question text
   - 4 options (mark correct answers)
   - Time limit
   - Competition mode settings
5. Click "Create Question"
6. Button added to current slide

### Starting Sessions

1. Select a quiz
2. Click "Start Session"
3. Session code displayed with QR code
4. Students join via Streamlit app

### Viewing Results

1. Click "View Question Results" button
2. Real-time results displayed in modal
3. Shows answer distribution and student responses

## Development

### Component Architecture

The add-in uses a modular component architecture:

- **Components:** HTML sections split into separate files
- **Component Loader:** Dynamically loads components via fetch
- **API Client:** Centralized API communication with error handling
- **Main Logic:** taskpane.js orchestrates all functionality

### Making Changes

1. **Edit Components:**
   - Modify files in `components/` folder
   - Changes reflect immediately on reload

2. **Edit JavaScript:**
   - Modify files in `src/js/` folder
   - Reload add-in to see changes

3. **Edit Styles:**
   - Modify `src/css/taskpane.css`
   - Reload add-in

4. **Reload Add-in:**
   - PowerPoint Desktop: Right-click task pane → Reload
   - PowerPoint Online: Refresh browser

### Debugging

1. **Open DevTools:**
   - F12 or Right-click → Inspect
   - Check Console for errors
   - Network tab for API calls

2. **Check Logs:**
   - Browser console for JavaScript errors
   - API server logs for backend errors
   - ngrok dashboard for tunnel status

3. **Test API:**
   ```bash
   curl http://localhost:8765/powerpoint/status
   ```

## API Client Features

The enhanced API client (`src/js/api-client.js`) includes:

- **Timeout Handling:** 30-second timeout per request
- **Retry Logic:** Automatic retry on failure (2 retries)
- **Error Detection:** CORS, network, and server error detection
- **Connection Status:** Track connection state
- **URL Validation:** Validate API URLs before use
- **Test Connection:** Built-in connection testing

## Configuration

### API URL Settings

The add-in stores API URL in Office document settings:

- **PowerPoint Online:** Must use ngrok HTTPS URL
- **PowerPoint Desktop:** Can use localhost or ngrok URL
- **Settings UI:** Configure via Settings section in task pane

### Authentication

- Credentials stored in Office document settings
- Persists across sessions
- Logout clears stored credentials

## Troubleshooting

### Add-in Not Loading

- Check manifest XML is valid
- Verify server is running on port 3000
- Check browser console for errors
- Ensure HTTPS for PowerPoint Online

### API Connection Failed

- Verify API server running on port 8765
- Check ngrok tunnel is active (for Online)
- Test API URL in Settings
- Check CORS settings on API server

### Components Not Loading

- Check component files exist
- Verify component-loader.js is loaded
- Check browser console for fetch errors
- Ensure correct file paths

### Authentication Issues

- Clear Office document settings
- Logout and login again
- Verify credentials in database

See [../docs/TROUBLESHOOTING.md](../docs/TROUBLESHOOTING.md) for more solutions.

## File Reference

### Manifest Files

- `manifest/manifest.xml` - Production manifest (ngrok URLs)
- `manifest/manifest.dev.xml` - Development manifest (localhost)

### JavaScript Files

- `src/js/api-client.js` - API communication
- `src/js/taskpane.js` - Main application logic
- `src/js/ribbon.js` - Ribbon button handlers
- `src/js/presentation-handler.js` - Presentation mode
- `src/js/component-loader.js` - Component loading

### HTML Components

- `components/auth-section.html` - Authentication UI
- `components/quiz-section.html` - Quiz management UI
- `components/question-section.html` - Question creation UI
- `components/settings-section.html` - Settings UI
- `components/session-section.html` - Session management UI
- `components/loading-indicator.html` - Loading spinner
- `components/results-modal.html` - Results modal

## Production Deployment

1. **Host Add-in Files:**
   - Deploy to web server (Azure, AWS, etc.)
   - Use HTTPS
   - Update manifest with production URLs

2. **Update Manifest:**
   - Change all URLs to production
   - Update icons if needed
   - Set proper permissions

3. **Deploy:**
   - Upload to Office Store (optional)
   - Or deploy via Office 365 Admin Center
   - Or use sideloading for organization

## Security Notes

- Never commit credentials
- Use HTTPS in production
- Validate all API inputs
- Implement rate limiting
- Use secure token storage

## Related Documentation

- [Integration Overview](../docs/INTEGRATION_OVERVIEW.md)
- [ngrok Setup](../docs/NGROK_SETUP.md)
- [Add-in Setup Guide](../docs/ADDIN_SETUP.md)
- [Manifest Configuration](../docs/MANIFEST_CONFIG.md)
- [API Endpoints](../docs/API_ENDPOINTS.md)
- [Troubleshooting](../docs/TROUBLESHOOTING.md)

---

For questions or issues, see the main [README.md](../README.md) or open an issue.
