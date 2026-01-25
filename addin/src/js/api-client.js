// API Client for Quiz Platform
// IMPORTANT: For PowerPoint Online, you need ngrok tunnel for API server (port 8765)
// For Desktop PowerPoint, localhost works fine

// Configuration
const API_TIMEOUT = 30000; // 30 seconds
const MAX_RETRIES = 2;
const RETRY_DELAY = 1000; // 1 second

// Try to get API URL from Office settings first
let API_BASE_URL = 'http://localhost:8765'; // Default for desktop PowerPoint
let connectionStatus = {
  isOnline: false,
  isConfigured: false,
  lastCheck: null
};

// Initialize API URL from Office settings
function initializeApiUrl() {
  if (typeof Office !== 'undefined' && Office.context) {
    try {
      Office.context.document.settings.get('apiBaseUrl', (result) => {
        try {
          if (result && result.status === Office.AsyncResultStatus.Succeeded && result.value) {
            API_BASE_URL = result.value;
            connectionStatus.isConfigured = true;
            console.log('API Base URL loaded from settings:', API_BASE_URL);
          } else if (result && result.value) {
            // Handle case where value exists but status check fails
            API_BASE_URL = result.value;
            connectionStatus.isConfigured = true;
            console.log('API Base URL loaded from settings (fallback):', API_BASE_URL);
          } else {
            console.log('Using default API Base URL:', API_BASE_URL);
            console.log('Note: For PowerPoint Online, set API URL via Settings button');
            connectionStatus.isConfigured = false;
          }
        } catch (err) {
          console.warn('Error processing API URL from settings:', err);
          connectionStatus.isConfigured = false;
        }
      });
    } catch (error) {
      console.warn('Error accessing Office settings:', error);
      connectionStatus.isConfigured = false;
    }
  } else {
    connectionStatus.isConfigured = false;
  }
  
  // Detect if we're in PowerPoint Online
  connectionStatus.isOnline = window.location.hostname.includes('office.com') || 
                              window.location.hostname.includes('officeapps.live.com') ||
                              window.location.hostname.includes('office365.com');
}

// Function to set API base URL (called from taskpane settings)
function setApiBaseUrl(url) {
  if (!url || typeof url !== 'string') {
    throw new Error('Invalid API URL');
  }
  
  // Basic URL validation
  try {
    new URL(url);
  } catch (e) {
    throw new Error('Invalid URL format');
  }
  
  API_BASE_URL = url.trim();
  connectionStatus.isConfigured = true;
  
  if (typeof Office !== 'undefined' && Office.context) {
    try {
      Office.context.document.settings.set('apiBaseUrl', API_BASE_URL);
      Office.context.document.settings.saveAsync((result) => {
        if (result && result.status === Office.AsyncResultStatus.Succeeded) {
          console.log('API Base URL saved:', API_BASE_URL);
        } else {
          console.warn('Failed to save API URL to settings');
        }
      });
    } catch (error) {
      console.warn('Error saving API URL to settings:', error);
    }
  }
  console.log('API Base URL updated to:', API_BASE_URL);
}

// Get current API base URL
function getApiBaseUrl() {
  return API_BASE_URL;
}

// Get connection status
function getConnectionStatus() {
  return {
    ...connectionStatus,
    apiUrl: API_BASE_URL
  };
}

// Check if API URL is properly configured
function isApiUrlConfigured() {
  if (!API_BASE_URL || API_BASE_URL.trim() === '') {
    return false;
  }
  
  if (connectionStatus.isOnline && API_BASE_URL.includes('localhost')) {
    return false;
  }
  
  return true;
}

// Fetch with timeout
function fetchWithTimeout(url, options, timeout = API_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Request timeout after ${timeout}ms`));
    }, timeout);
    
    fetch(url, options)
      .then(response => {
        clearTimeout(timer);
        resolve(response);
      })
      .catch(error => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

// Retry logic
async function retryFetch(url, options, retries = MAX_RETRIES) {
  for (let i = 0; i <= retries; i++) {
    try {
      const response = await fetchWithTimeout(url, options);
      return response;
    } catch (error) {
      if (i === retries) {
        throw error;
      }
      console.log(`Retry attempt ${i + 1}/${retries} after ${RETRY_DELAY}ms...`);
      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
    }
  }
}

// Generic API call function with improved error handling
async function callAPI(endpoint, method = 'GET', data = null) {
  // Validate API URL before making request
  if (!isApiUrlConfigured()) {
    if (connectionStatus.isOnline) {
      throw new Error('API URL not configured for PowerPoint Online. Please set API URL in Settings section (scroll down in task pane). You need ngrok tunnel for port 8765.');
    } else {
      throw new Error('API URL not configured. Please set API URL in Settings section.');
    }
  }
  
  const options = {
    method: method,
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
    },
  };
  
  if (data) {
    options.body = JSON.stringify(data);
  }
  
  const url = `${API_BASE_URL}${endpoint}`;
  
  try {
    console.log(`Making API call to: ${url}`);
    const response = await retryFetch(url, options);
    
    if (!response.ok) {
      let errorData;
      try {
        errorData = await response.json();
      } catch (e) {
        errorData = { detail: response.statusText };
      }
      
      const errorMessage = errorData.detail || errorData.message || `API error: ${response.statusText}`;
      console.error('API call failed:', errorMessage, 'Status:', response.status);
      
      // Provide helpful error messages based on status code
      if (response.status === 401) {
        throw new Error('Authentication failed. Please logout and login again.');
      } else if (response.status === 403) {
        throw new Error('Access denied. You may not have permission for this action.');
      } else if (response.status === 404) {
        throw new Error('Resource not found. Please check your quiz/question selection.');
      } else if (response.status === 500) {
        throw new Error('Server error. Please try again later or contact support.');
      } else {
        throw new Error(errorMessage);
      }
    }
    
    const result = await response.json();
    console.log('API call successful:', endpoint);
    connectionStatus.lastCheck = new Date().toISOString();
    return result;
  } catch (error) {
    // Enhanced error handling
    if (error.name === 'TypeError' && error.message.includes('Failed to fetch')) {
      console.error('Network error - API server not accessible:', API_BASE_URL);
      throw new Error(`Cannot connect to API server at ${API_BASE_URL}. For PowerPoint Online, you need ngrok tunnel. Check Settings section.`);
    } else if (error.message.includes('timeout')) {
      console.error('Request timeout:', API_BASE_URL);
      throw new Error(`Request timeout. The API server at ${API_BASE_URL} is not responding. Please check if the server is running.`);
    } else if (error.message.includes('CORS')) {
      console.error('CORS error - check API server CORS settings');
      throw new Error('CORS error: API server may not allow requests from this domain. Check CORS settings.');
    } else {
      console.error('API call failed:', error);
      throw error;
    }
  }
}

// Test API connection
async function testApiConnection(url = null) {
  const testUrl = url || API_BASE_URL;
  if (!testUrl) {
    throw new Error('No API URL provided');
  }
  
  try {
    const response = await fetchWithTimeout(`${testUrl}/powerpoint/status`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      }
    }, 10000); // 10 second timeout for test
    
    if (response.ok) {
      const data = await response.json();
      return {
        success: true,
        status: data.status,
        message: 'Connection successful'
      };
    } else {
      return {
        success: false,
        message: `Connection failed: ${response.status} ${response.statusText}`
      };
    }
  } catch (error) {
    return {
      success: false,
      message: error.message || 'Cannot connect to API server'
    };
  }
}

// Authentication
async function authenticateInstructor(email, password) {
  return callAPI('/powerpoint/add-in/authenticate', 'POST', { 
    email, 
    password 
  });
}

// Create question from PowerPoint
async function createQuestionFromPPT(questionData) {
  return callAPI('/powerpoint/add-in/create-question', 'POST', questionData);
}

// Launch question when button clicked
async function launchQuestion(questionId, instructorId, token) {
  const url = `/powerpoint/add-in/launch-question?question_id=${questionId}&instructor_id=${instructorId}&token=${encodeURIComponent(token)}`;
  return callAPI(url, 'GET');
}

// Get instructor's quizzes and questions
async function getInstructorQuizzes(instructorId, token) {
  const url = `/powerpoint/add-in/quizzes?instructor_id=${instructorId}&token=${encodeURIComponent(token)}`;
  return callAPI(url, 'GET');
}

// Get session info
async function getSessionInfo(sessionId, instructorId, token) {
  const url = `/powerpoint/session/${sessionId}/info?instructor_id=${instructorId}&token=${encodeURIComponent(token)}`;
  return callAPI(url, 'GET');
}

// Create session
async function createSession(quizId, instructorId, token) {
  return callAPI('/powerpoint/add-in/create-session', 'POST', {
    quiz_id: quizId,
    instructor_id: instructorId,
    token: token
  });
}

// Start session
async function startSession(sessionId, instructorId, token) {
  return callAPI('/powerpoint/add-in/start-session', 'POST', {
    session_id: sessionId,
    instructor_id: instructorId,
    token: token
  });
}

// End session
async function endSessionFromAPI(sessionId, instructorId, token) {
  return callAPI('/powerpoint/add-in/end-session', 'POST', {
    session_id: sessionId,
    instructor_id: instructorId,
    token: token
  });
}

// Create quiz
async function createQuizFromAPI(title, description, instructorId, token) {
  return callAPI('/powerpoint/add-in/create-quiz', 'POST', {
    title: title,
    description: description || '',
    instructor_id: instructorId,
    token: token
  });
}

// Get question
async function getQuestionFromAPI(questionId, instructorId, token) {
  const url = `/powerpoint/add-in/question/${questionId}?instructor_id=${instructorId}&token=${encodeURIComponent(token)}`;
  return callAPI(url, 'GET');
}

// Update question
async function updateQuestionFromAPI(questionId, questionData, instructorId, token) {
  const url = `/powerpoint/add-in/question/${questionId}?instructor_id=${instructorId}&token=${encodeURIComponent(token)}`;
  return callAPI(url, 'PUT', questionData);
}

// Delete question
async function deleteQuestionFromAPI(questionId, instructorId, token) {
  const url = `/powerpoint/add-in/question/${questionId}?instructor_id=${instructorId}&token=${encodeURIComponent(token)}`;
  return callAPI(url, 'DELETE');
}

// Get question results
async function getQuestionResults(sessionId, questionId, instructorId, token) {
  const url = `/powerpoint/session/${sessionId}/question/${questionId}/results?instructor_id=${instructorId}&token=${encodeURIComponent(token)}`;
  return callAPI(url, 'GET');
}

// Export functions for use in other scripts
if (typeof window !== 'undefined') {
  window.apiClient = {
    authenticateInstructor,
    createQuestionFromPPT,
    launchQuestion,
    getInstructorQuizzes,
    getSessionInfo,
    createSession,
    startSession,
    endSessionFromAPI,
    createQuizFromAPI,
    getQuestionFromAPI,
    updateQuestionFromAPI,
    deleteQuestionFromAPI,
    getQuestionResults,
    setApiBaseUrl,
    getApiBaseUrl,
    getConnectionStatus,
    isApiUrlConfigured,
    testApiConnection
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    authenticateInstructor,
    createQuestionFromPPT,
    launchQuestion,
    getInstructorQuizzes,
    getSessionInfo,
    createSession,
    startSession,
    endSessionFromAPI,
    createQuizFromAPI,
    getQuestionFromAPI,
    updateQuestionFromAPI,
    deleteQuestionFromAPI,
    getQuestionResults,
    setApiBaseUrl,
    getApiBaseUrl,
    getConnectionStatus,
    isApiUrlConfigured,
    testApiConnection
  };
}

// Initialize when Office.js is ready
if (typeof Office !== 'undefined') {
  Office.onReady(() => {
    initializeApiUrl();
  });
} else {
  // If Office.js not loaded yet, initialize when it loads
  initializeApiUrl();
}

