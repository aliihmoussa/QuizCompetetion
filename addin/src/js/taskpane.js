/* global Office */

// Helper function to get API client functions (backward compatibility)
function getApiFunction(functionName) {
  if (window.apiClient && typeof window.apiClient[functionName] === 'function') {
    return window.apiClient[functionName].bind(window.apiClient);
  }
  // Fallback to global functions if apiClient not available
  if (typeof window[functionName] === 'function') {
    return window[functionName];
  }
  throw new Error(`API function ${functionName} not available`);
}

// Store authentication state
let authState = {
  isAuthenticated: false,
  instructorId: null,
  token: null,
  email: null
};

let currentSessionId = null;
let currentQuestionId = null;
let currentQuizId = null;
let currentEditingQuestionId = null;
let quizzes = [];
let questions = [];
let activeQuestionId = null; // Track currently active question for results polling
let resultsQuestionIndex = 0; // Track current question index in results view
let resultsQuestions = []; // Store questions for results navigation
let questionResultsPollingInterval = null;
let resultsDialog = null; // Track Office Dialog instance
let latestResultsData = null; // Store latest results data to send to dialog when requested

// Initialize when Office.js is ready
Office.onReady((info) => {
  if (info.host === Office.HostType.PowerPoint) {
    // Wait for components to load before initializing UI
    // Components are loaded by component-loader.js in taskpane.html
    // We'll initialize after a short delay to ensure components are loaded
    setTimeout(() => {
      // Check if components are loaded by checking for a component element
      const authSection = document.getElementById('auth-section');
      if (authSection || document.getElementById('auth-container')) {
        initializeUI();
        loadStoredAuth();
      } else {
        // Components not loaded yet, wait a bit more
        const checkInterval = setInterval(() => {
          const authSection = document.getElementById('auth-section');
          if (authSection || document.getElementById('auth-container')) {
            clearInterval(checkInterval);
            initializeUI();
            loadStoredAuth();
          }
        }, 100);
        
        // Timeout after 5 seconds
        setTimeout(() => {
          clearInterval(checkInterval);
          // Try to initialize anyway - maybe components failed to load
          console.warn('Components may not have loaded, initializing anyway...');
          initializeUI();
          loadStoredAuth();
        }, 5000);
      }
    }, 500);
  }
});

// Initialize UI event listeners
function initializeUI() {
  // Wait for elements to exist (components might still be loading)
  const initWithRetry = (elementId, callback, retries = 10) => {
    const element = document.getElementById(elementId);
    if (element) {
      callback(element);
    } else if (retries > 0) {
      setTimeout(() => initWithRetry(elementId, callback, retries - 1), 100);
    } else {
      console.warn(`Element ${elementId} not found after retries`);
    }
  };
  
  // Authentication
  initWithRetry('login-btn', (el) => el.addEventListener('click', handleLogin));
  initWithRetry('logout-btn', (el) => el.addEventListener('click', handleLogout));
  
  // Quiz management
  initWithRetry('quiz-select', (el) => el.addEventListener('change', handleQuizSelect));
  initWithRetry('create-quiz-btn', (el) => el.addEventListener('click', handleCreateQuiz));
  initWithRetry('refresh-quizzes-btn', (el) => el.addEventListener('click', loadQuizzes));
  
  // Question management
  initWithRetry('create-question-btn', (el) => el.addEventListener('click', handleCreateQuestion));
  initWithRetry('update-question-btn', (el) => el.addEventListener('click', handleUpdateQuestion));
  initWithRetry('cancel-edit-btn', (el) => el.addEventListener('click', handleCancelEdit));
  
  // Session management
  initWithRetry('start-session-btn', (el) => {
    // Remove any existing listeners to avoid duplicates
    const newEl = el.cloneNode(true);
    el.parentNode.replaceChild(newEl, el);
    newEl.addEventListener('click', handleStartSession);
    console.log('Start session button event listener attached');
  });
  initWithRetry('end-session-btn', (el) => {
    const newEl = el.cloneNode(true);
    el.parentNode.replaceChild(newEl, el);
    newEl.addEventListener('click', handleEndSession);
  });
  initWithRetry('view-results-btn', (el) => {
    const newEl = el.cloneNode(true);
    el.parentNode.replaceChild(newEl, el);
    newEl.addEventListener('click', handleViewResults);
  });
  
  // Also use event delegation as a fallback for dynamically loaded components
  document.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'start-session-btn') {
      e.preventDefault();
      e.stopPropagation();
      handleStartSession();
    } else if (e.target && e.target.id === 'end-session-btn') {
      e.preventDefault();
      e.stopPropagation();
      handleEndSession();
    } else if (e.target && e.target.id === 'view-results-btn') {
      e.preventDefault();
      e.stopPropagation();
      handleViewResults();
    }
  });
  
  // Settings
  initWithRetry('save-api-url-btn', (el) => el.addEventListener('click', handleSaveApiUrl));
  initWithRetry('test-api-url-btn', (el) => el.addEventListener('click', handleTestApiUrl));
  
  // Results modal
  initWithRetry('close-results-modal', (el) => el.addEventListener('click', closeResultsModal));
  initWithRetry('prev-question-btn', (el) => el.addEventListener('click', handlePreviousQuestion));
  initWithRetry('next-question-btn', (el) => el.addEventListener('click', handleNextQuestion));
  
  // Close modal when clicking outside
  initWithRetry('results-modal', (el) => {
    el.addEventListener('click', (e) => {
      if (e.target === el) {
        closeResultsModal();
      }
    });
  });
  
  // Load current API URL on initialization (with delay)
  setTimeout(() => {
    loadCurrentApiUrl();
  }, 1000);
}

// Load stored authentication from Office settings
function loadStoredAuth() {
  // Use setTimeout to ensure Office.js is fully initialized
  setTimeout(() => {
    try {
      // Check if settings are available
      if (!Office.context || !Office.context.document || !Office.context.document.settings) {
        console.log('Office settings not available - user will need to login');
        return;
      }

      // Helper function to safely get a setting value with error handling
      function getSetting(key, callback) {
        try {
          // Wrap in try-catch to handle parameter mismatch errors
          const getMethod = Office.context.document.settings.get;
          if (typeof getMethod !== 'function') {
            callback(new Error('settings.get is not a function'), null);
            return;
          }

          // Try calling with callback (standard Office.js pattern)
          // If this throws "Parameter count mismatch", we'll catch it
          getMethod.call(Office.context.document.settings, key, (result) => {
            try {
              if (result && result.status === Office.AsyncResultStatus.Succeeded) {
                callback(null, result.value);
              } else if (result && result.value !== undefined) {
                callback(null, result.value);
              } else {
                callback(null, null);
              }
            } catch (err) {
              console.error(`Error processing setting ${key}:`, err);
              callback(err, null);
            }
          });
        } catch (error) {
          // Catch parameter mismatch or other errors
          console.warn(`Could not get setting ${key} (this is OK if settings are empty):`, error.message);
          callback(null, null); // Return null instead of error to allow graceful fallback
        }
      }

      // Get all settings sequentially
      getSetting('authToken', (err, authToken) => {
        if (err) {
          console.log('Error loading auth token:', err);
          return;
        }
        if (!authToken) {
          console.log('No auth token in settings - user will need to login');
          return;
        }

        getSetting('instructorId', (err, instructorId) => {
          if (err) {
            console.log('Error loading instructor ID:', err);
            return;
          }
          if (!instructorId) {
            console.log('No instructor ID in settings');
            return;
          }

          getSetting('instructorEmail', (err, instructorEmail) => {
            if (err) {
              console.log('Error loading instructor email:', err);
              return;
            }
            if (!instructorEmail) {
              console.log('No instructor email in settings');
              return;
            }

            // All settings loaded successfully
            authState.token = authToken;
            authState.instructorId = instructorId;
            authState.email = instructorEmail;
            authState.isAuthenticated = true;
            updateUI();
            console.log('✅ Stored authentication loaded successfully');
            
            // Load quizzes after restoring authentication
            loadQuizzes().catch(err => {
              console.error('Error loading quizzes after auth restore:', err);
            });
          });
        });
      });
    } catch (error) {
      // Catch any unexpected errors and log them, but don't crash
      console.warn('Error in loadStoredAuth (non-critical):', error.message);
      // Continue without stored auth - user will need to login
    }
  }, 200); // Small delay to ensure Office.js is ready
}

// Handle login
async function handleLogin() {
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  
  if (!email || !password) {
    showError('auth-error', 'Please enter both email and password');
    return;
  }
  
  showLoading(true);
  hideError('auth-error');
  
  try {
    const response = window.apiClient ? await window.apiClient.authenticateInstructor(email, password) : await authenticateInstructor(email, password);
    
    // Store auth state
    authState.isAuthenticated = true;
    authState.instructorId = response.instructor_id;
    authState.token = response.token;
    authState.email = email;
    
    // Save to Office settings
    Office.context.document.settings.set('authToken', response.token);
    Office.context.document.settings.set('instructorId', response.instructor_id);
    Office.context.document.settings.set('instructorEmail', email);
    Office.context.document.settings.saveAsync();
    
    updateUI();
    showLoading(false);
    
    // Load quizzes after successful login
    await loadQuizzes();
  } catch (error) {
    showError('auth-error', error.message || 'Authentication failed');
    showLoading(false);
  }
}

// Handle logout
function handleLogout() {
  authState = {
    isAuthenticated: false,
    instructorId: null,
    token: null,
    email: null
  };
  
  // Clear Office settings
  Office.context.document.settings.remove('authToken');
  Office.context.document.settings.remove('instructorId');
  Office.context.document.settings.remove('instructorEmail');
  Office.context.document.settings.saveAsync();
  
  // Clear form
  document.getElementById('email').value = '';
  document.getElementById('password').value = '';
  
  updateUI();
}

// Load quizzes from API
async function loadQuizzes() {
  if (!authState.isAuthenticated) {
    const quizSelect = document.getElementById('quiz-select');
    quizSelect.innerHTML = '<option value="">Please login first</option>';
    return;
  }
  
  const quizSelect = document.getElementById('quiz-select');
  
  // Show loading state
  quizSelect.innerHTML = '<option value="">Loading quizzes...</option>';
  quizSelect.disabled = true;
  
  try {
    const response = await getApiFunction('getInstructorQuizzes')(authState.instructorId, authState.token);
    quizzes = response.quizzes || [];
    
    quizSelect.innerHTML = '<option value="">-- Select a quiz --</option>';
    quizSelect.disabled = false;
    
    if (quizzes.length === 0) {
      quizSelect.innerHTML += '<option value="">No quizzes found. Create one below.</option>';
    } else {
      quizzes.forEach(quiz => {
        const option = document.createElement('option');
        option.value = quiz.quiz_id;
        option.textContent = `${quiz.title} (${quiz.question_count} questions)`;
        quizSelect.appendChild(option);
      });
    }
    
    // Restore selected quiz if exists
    if (currentQuizId) {
      quizSelect.value = currentQuizId;
      await handleQuizSelect();
    }
    
    // Clear any previous error status
    showStatus('quiz-status', '', '');
  } catch (error) {
    console.error('Error loading quizzes:', error);
    
    // Update dropdown to show error state
    quizSelect.innerHTML = '<option value="">Error loading quizzes</option>';
    quizSelect.disabled = false;
    
    // Show detailed error message
    let errorMessage = 'Failed to load quizzes: ' + error.message;
    
    // Provide helpful error messages
    if (error.message.includes('Failed to fetch') || error.message.includes('Cannot connect')) {
      errorMessage = 'Cannot connect to API server. Check if:\n' +
                     '1. API server is running (port 8765)\n' +
                     '2. For PowerPoint Online: ngrok tunnel is active\n' +
                     '3. API URL is configured in Settings';
    } else if (error.message.includes('401') || error.message.includes('Invalid')) {
      errorMessage = 'Authentication failed. Please logout and login again.';
    }
    
    showStatus('quiz-status', errorMessage, 'error');
  }
}

// Handle quiz selection
async function handleQuizSelect() {
  const quizSelect = document.getElementById('quiz-select');
  const selectedQuizId = quizSelect.value;
  
  if (!selectedQuizId) {
    currentQuizId = null;
    document.getElementById('current-quiz-info').style.display = 'none';
    document.getElementById('question-list-section').style.display = 'none';
    document.getElementById('create-question-btn').disabled = true;
    
    // Reset session if quiz is deselected
    if (currentSessionId) {
      currentSessionId = null;
      document.getElementById('session-code').textContent = '-';
      document.getElementById('session-status').textContent = 'Not started';
      document.getElementById('participant-count').textContent = '0';
      document.getElementById('start-session-btn').style.display = 'block';
      document.getElementById('end-session-btn').style.display = 'none';
      document.getElementById('view-results-btn').style.display = 'none';
    }
    return;
  }
  
  // If quiz changed, reset session to ensure it matches the new quiz
  const previousQuizId = currentQuizId;
  currentQuizId = selectedQuizId;
  
  if (previousQuizId && previousQuizId !== selectedQuizId && currentSessionId) {
    // Quiz changed - reset session
    console.log('Quiz changed, resetting session to ensure it matches the new quiz');
    currentSessionId = null;
    currentQuestionId = null;
    document.getElementById('session-code').textContent = '-';
    document.getElementById('session-status').textContent = 'Not started';
    document.getElementById('participant-count').textContent = '0';
    document.getElementById('start-session-btn').style.display = 'block';
    document.getElementById('end-session-btn').style.display = 'none';
    document.getElementById('view-results-btn').style.display = 'none';
    showStatus('session-status-message', 'Quiz changed. Please start a new session for this quiz.', 'info');
  }
  
  const selectedQuiz = quizzes.find(q => q.quiz_id === selectedQuizId);
  
  if (selectedQuiz) {
    document.getElementById('current-quiz-title').textContent = selectedQuiz.title;
    document.getElementById('current-quiz-questions').textContent = 
      `${selectedQuiz.question_count} question(s)`;
    document.getElementById('current-quiz-info').style.display = 'block';
    document.getElementById('create-question-btn').disabled = false;
    
    // Load questions for this quiz
    questions = selectedQuiz.questions || [];
    renderQuestionList();
  }
}

// Render question list
function renderQuestionList() {
  const questionList = document.getElementById('question-list');
  questionList.innerHTML = '';
  
  if (questions.length === 0) {
    questionList.innerHTML = '<div style="padding: 12px; text-align: center; color: #6b7280;">No questions yet. Create your first question below.</div>';
    document.getElementById('question-list-section').style.display = 'block';
    return;
  }
  
  document.getElementById('question-list-section').style.display = 'block';
  
  questions.forEach((question, index) => {
    const questionItem = document.createElement('div');
    questionItem.className = 'question-item';
    questionItem.innerHTML = `
      <div class="question-item-header">
        <span>Q${question.question_order}: ${question.question_text.substring(0, 50)}${question.question_text.length > 50 ? '...' : ''}</span>
        <span style="font-size: 11px; color: #6b7280;">${question.time_limit}s</span>
      </div>
      <div class="question-item-details">Time limit: ${question.time_limit}s</div>
      <div class="question-item-actions">
        <button onclick="editQuestion('${question.question_id}')">Edit</button>
        <button onclick="deleteQuestion('${question.question_id}')">Delete</button>
      </div>
    `;
    questionList.appendChild(questionItem);
  });
}

// Make functions available globally for onclick handlers
window.editQuestion = async function(questionId) {
  currentEditingQuestionId = questionId;
  await loadQuestionForEdit(questionId);
};

window.deleteQuestion = async function(questionId) {
  if (!confirm('Are you sure you want to delete this question?')) {
    return;
  }
  
  try {
    showLoading(true);
    await getApiFunction('deleteQuestionFromAPI')(questionId, authState.instructorId, authState.token);
    showStatus('question-status', 'Question deleted successfully', 'success');
    await loadQuizzes(); // Reload to refresh question list
    showLoading(false);
  } catch (error) {
    showStatus('question-status', 'Failed to delete question: ' + error.message, 'error');
    showLoading(false);
  }
};

// Load question for editing
async function loadQuestionForEdit(questionId) {
  try {
    showLoading(true);
    const question = await getApiFunction('getQuestionFromAPI')(questionId, authState.instructorId, authState.token);
    
    // Populate form
    document.getElementById('question-text').value = question.question_text;
    document.getElementById('time-limit').value = question.time_limit;
    
    // Populate options
    const optionInputs = document.querySelectorAll('.option-input');
    const correctCheckboxes = document.querySelectorAll('.correct-checkbox');
    
    question.options.forEach((opt, index) => {
      if (index < optionInputs.length) {
        optionInputs[index].value = opt.text;
        correctCheckboxes[index].checked = opt.is_correct;
      }
    });
    
    // Show update button, hide create button
    const createBtn = document.getElementById('create-question-btn');
    const updateBtn = document.getElementById('update-question-btn');
    const cancelBtn = document.getElementById('cancel-edit-btn');
    
    if (createBtn) {
      createBtn.style.display = 'none';
      createBtn.disabled = true;
    }
    if (updateBtn) {
      updateBtn.style.display = 'block';
      updateBtn.disabled = false; // Enable the button
    }
    if (cancelBtn) {
      cancelBtn.style.display = 'block';
    }
    
    showLoading(false);
  } catch (error) {
    showStatus('question-status', 'Failed to load question: ' + error.message, 'error');
    showLoading(false);
  }
}

// Handle update question
async function handleUpdateQuestion() {
  if (!currentEditingQuestionId) {
    return;
  }
  
  if (!authState.isAuthenticated || !currentQuizId) {
    showStatus('question-status', 'Please select a quiz first', 'error');
    return;
  }
  
  const questionText = document.getElementById('question-text').value.trim();
  if (!questionText) {
    showStatus('question-status', 'Please enter question text', 'error');
    return;
  }
  
  // Collect options
  const options = [];
  let correctAnswerIndex = -1;
  const optionInputs = document.querySelectorAll('.option-input');
  const correctCheckboxes = document.querySelectorAll('.correct-checkbox');
  
  optionInputs.forEach((input, index) => {
    const text = input.value.trim();
    if (text) {
      options.push({
        text: text,
        order: index + 1,
        is_correct: correctCheckboxes[index].checked
      });
      if (correctCheckboxes[index].checked) {
        correctAnswerIndex = index;
      }
    }
  });
  
  if (options.length < 2) {
    showStatus('question-status', 'Please provide at least 2 options', 'error');
    return;
  }
  
  if (correctAnswerIndex === -1) {
    showStatus('question-status', 'Please mark at least one correct answer', 'error');
    return;
  }
  
  showLoading(true);
  
  try {
    const questionData = {
      question_text: questionText,
      options: options,
      time_limit: parseInt(document.getElementById('time-limit').value) || 30,
      competition_mode: document.getElementById('competition-mode').checked,
      play_options: {
        start_with_slide: document.getElementById('play-options-start').checked,
        minimize_results: document.getElementById('play-options-minimize').checked,
        auto_close: document.getElementById('play-options-auto-close').checked
      }
      // Note: instructor_id and token are passed as query parameters, not in body
    };
    
    await getApiFunction('updateQuestionFromAPI')(currentEditingQuestionId, questionData, authState.instructorId, authState.token);
    
    showStatus('question-status', 'Question updated successfully!', 'success');
    showLoading(false);
    
    // Re-enable button
    if (updateBtn) {
      updateBtn.disabled = false;
    }
    
    // Reset form
    handleCancelEdit();
    await loadQuizzes(); // Reload to refresh question list
    
  } catch (error) {
    showStatus('question-status', error.message || 'Failed to update question', 'error');
    showLoading(false);
    
    // Re-enable button on error
    if (updateBtn) {
      updateBtn.disabled = false;
    }
  }
}

// Handle cancel edit
function handleCancelEdit() {
  currentEditingQuestionId = null;
  document.getElementById('question-text').value = '';
  document.querySelectorAll('.option-input').forEach(input => input.value = '');
  document.querySelectorAll('.correct-checkbox').forEach(cb => cb.checked = false);
  document.getElementById('time-limit').value = '30';
  document.getElementById('competition-mode').checked = true;
  document.getElementById('play-options-start').checked = false;
  document.getElementById('play-options-minimize').checked = false;
  document.getElementById('play-options-auto-close').checked = false;
  
  const createBtn = document.getElementById('create-question-btn');
  const updateBtn = document.getElementById('update-question-btn');
  const cancelBtn = document.getElementById('cancel-edit-btn');
  
  if (createBtn) {
    createBtn.style.display = 'block';
    createBtn.disabled = !currentQuizId; // Disable if no quiz selected
  }
  if (updateBtn) {
    updateBtn.style.display = 'none';
    updateBtn.disabled = true;
  }
  if (cancelBtn) {
    cancelBtn.style.display = 'none';
  }
  showStatus('question-status', '', '');
}

// Handle create quiz
async function handleCreateQuiz() {
  const title = document.getElementById('new-quiz-title').value.trim();
  const description = document.getElementById('new-quiz-description').value.trim();
  
  if (!title) {
    showStatus('quiz-status', 'Please enter a quiz title', 'error');
    return;
  }
  
  showLoading(true);
  
  try {
    const response = await getApiFunction('createQuizFromAPI')(title, description, authState.instructorId, authState.token);
    showStatus('quiz-status', 'Quiz created successfully!', 'success');
    
    // Clear form
    document.getElementById('new-quiz-title').value = '';
    document.getElementById('new-quiz-description').value = '';
    
    // Reload quizzes
    await loadQuizzes();
    
    // Select the newly created quiz
    document.getElementById('quiz-select').value = response.quiz_id;
    await handleQuizSelect();
    
    showLoading(false);
  } catch (error) {
    showStatus('quiz-status', 'Failed to create quiz: ' + error.message, 'error');
    showLoading(false);
  }
}

// Handle create question
async function handleCreateQuestion() {
  if (!authState.isAuthenticated) {
    showStatus('question-status', 'Please login first', 'error');
    return;
  }
  
  if (!currentQuizId) {
    showStatus('question-status', 'Please select or create a quiz first', 'error');
    return;
  }
  
  // Check if API URL is configured (especially for PowerPoint Online)
  if (window.apiClient && !window.apiClient.isApiUrlConfigured()) {
    const status = window.apiClient.getConnectionStatus();
    if (status.isOnline) {
      showStatus('question-status', '⚠️ API URL not configured for PowerPoint Online. Please configure ngrok URL in Settings section.', 'error');
    } else {
      showStatus('question-status', 'API URL not configured. Please set it in Settings section.', 'error');
    }
    return;
  }
  
  const questionText = document.getElementById('question-text').value.trim();
  if (!questionText) {
    showStatus('question-status', 'Please enter question text', 'error');
    return;
  }
  
  // Collect options
  const options = [];
  let correctAnswerIndex = -1;
  const optionInputs = document.querySelectorAll('.option-input');
  const correctCheckboxes = document.querySelectorAll('.correct-checkbox');
  
  optionInputs.forEach((input, index) => {
    const text = input.value.trim();
    if (text) {
      options.push({
        text: text,
        order: index + 1,
        is_correct: correctCheckboxes[index].checked
      });
      if (correctCheckboxes[index].checked) {
        correctAnswerIndex = index;
      }
    }
  });
  
  if (options.length < 2) {
    showStatus('question-status', 'Please provide at least 2 options', 'error');
    return;
  }
  
  if (correctAnswerIndex === -1) {
    showStatus('question-status', 'Please mark at least one correct answer', 'error');
    return;
  }
  
  // Get current slide index
  // Note: PowerPoint.js doesn't have getSelected() method in PowerPoint Online
  // We'll try multiple methods to get the current slide
  let slideIndex = 0;
  
  try {
    // Method 1: Try to get from stored settings (set when user clicks on slide or adds button)
    // Note: Office.context.document.settings.get() requires a callback
    const storedIndex = await new Promise((resolve) => {
      try {
        Office.context.document.settings.get('currentSlideIndex', (result) => {
          if (result && result.status === Office.AsyncResultStatus.Succeeded && result.value) {
            resolve(result.value);
          } else if (result && result.value !== undefined) {
            resolve(result.value);
          } else {
            resolve(null);
          }
        });
      } catch (error) {
        console.warn('Error getting stored slide index:', error);
        resolve(null);
      }
    });
    
    if (storedIndex && storedIndex > 0) {
      slideIndex = storedIndex - 1; // Convert to 0-based
      console.log('Using stored slide index:', slideIndex);
    } else {
      // Method 2: Try to get from PowerPoint.js - get first slide as default
      // IMPORTANT: Never use slides.getSelected() - it doesn't exist in PowerPoint Online
      await PowerPoint.run(async (context) => {
        const slides = context.presentation.slides;
        // Get slide count to ensure we have slides
        await context.sync();
        // Default to first slide (index 0)
        slideIndex = 0;
        console.log('Using default slide index 0');
      }).catch((error) => {
        console.warn('PowerPoint.run failed, using default slide 0:', error);
        slideIndex = 0;
      });
    }
  } catch (error) {
    console.warn('Could not get current slide, defaulting to slide 0:', error);
    slideIndex = 0;
  }
  
  // Note: In PowerPoint Online, slide selection tracking is limited
  // The user should ensure they're on the correct slide before creating a question
  // Or we could add a slide selector in the UI
  
  showLoading(true);
  
  try {
    const questionData = {
      quiz_id: currentQuizId,
      slide_index: slideIndex,
      question_text: questionText,
      options: options,
      time_limit: parseInt(document.getElementById('time-limit').value) || 30,
      competition_mode: document.getElementById('competition-mode').checked,
      play_options: {
        start_with_slide: document.getElementById('play-options-start').checked,
        minimize_results: document.getElementById('play-options-minimize').checked,
        auto_close: document.getElementById('play-options-auto-close').checked
      },
      instructor_id: authState.instructorId,
      token: authState.token
    };
    
    const response = window.apiClient ? await window.apiClient.createQuestionFromPPT(questionData) : await createQuestionFromPPT(questionData);
    currentQuestionId = response.question_id;
    
    // Update button on slide with question ID and play options
    await updateSlideButton(currentQuestionId, slideIndex, questionData.play_options);
    
    // Add visual indicator (optional - don't fail if this errors)
    try {
      await addVisualIndicator(slideIndex, response.question_order);
    } catch (error) {
      console.warn('Could not add visual indicator (non-critical):', error);
      // Continue - question was created successfully
    }
    
    // Register question with presentation handler for auto-start
    if (window.presentationHandler) {
      window.presentationHandler.registerQuestionForSlide(
        slideIndex,
        currentQuestionId,
        questionData.play_options
      );
    }
    
    showStatus('question-status', 'Question created successfully!', 'success');
    showLoading(false);
    
    // Clear form after short delay
    setTimeout(() => {
      document.getElementById('question-text').value = '';
      document.querySelectorAll('.option-input').forEach(input => input.value = '');
      document.querySelectorAll('.correct-checkbox').forEach(cb => cb.checked = false);
      showStatus('question-status', '', '');
    }, 2000);
    
    // Reload quizzes to refresh question list
    await loadQuizzes();
    
  } catch (error) {
    let errorMessage = error.message || 'Failed to create question';
    
    // Provide helpful error messages
    if (errorMessage.includes('Cannot connect to API server') || 
        errorMessage.includes('API URL not configured')) {
      errorMessage = '⚠️ API Server Not Accessible\n\n' +
                     'For PowerPoint Online, you need:\n' +
                     '1. Start ngrok for API server: ngrok http 8765\n' +
                     '2. Go to Settings section (scroll down)\n' +
                     '3. Enter ngrok HTTPS URL\n' +
                     '4. Click "Save API URL"\n\n' +
                     'See API_URL_SETUP.md for details.';
    }
    
    showStatus('question-status', errorMessage, 'error');
    showLoading(false);
    
    // Log error details for debugging
    const apiUrl = window.apiClient ? window.apiClient.getApiBaseUrl() : 'not set';
    console.error('Question creation failed:', {
      error: error,
      apiUrl: apiUrl,
      quizId: currentQuizId,
      questionText: questionText
    });
  }
}

// Update slide button with question ID and hyperlink
async function updateSlideButton(questionId, slideIndex, playOptions = null) {
  await PowerPoint.run(async (context) => {
    const slides = context.presentation.slides;
    const slide = slides.getItemAt(slideIndex);
    const shapes = slide.shapes;
    
    // Load the items property before accessing it
    shapes.load("items");
    await context.sync();
    
    // Find the quiz platform button
    for (let i = 0; i < shapes.items.length; i++) {
      const shape = shapes.items[i];
      // Load shape properties we need
      shape.load("name");
      shape.tags.load("items");
      await context.sync();
      
      // Check if this is the quiz platform button
      let isQuizButton = false;
      if (shape.name === 'QuizPlatformButton') {
        isQuizButton = true;
      } else {
        // Check tags
        for (let j = 0; j < shape.tags.items.length; j++) {
          const tag = shape.tags.items[j];
          tag.load("key");
          await context.sync();
          if (tag.key === 'QuizPlatform') {
            isQuizButton = true;
            break;
          }
        }
      }
      
      if (isQuizButton) {
        // Update tag with question ID
        shape.tags.add('QuestionId', questionId);
        
        // Store play options in tags
        if (playOptions) {
          shape.tags.add('PlayOptionsStart', playOptions.start_with_slide ? 'true' : 'false');
          shape.tags.add('PlayOptionsMinimize', playOptions.minimize_results ? 'true' : 'false');
          shape.tags.add('PlayOptionsAutoClose', playOptions.auto_close ? 'true' : 'false');
        }
        
        // Create hyperlink to launch question
        const apiUrl = `http://localhost:8765/powerpoint/add-in/launch-question?question_id=${questionId}&instructor_id=${authState.instructorId}&token=${encodeURIComponent(authState.token)}`;
        
        // Note: PowerPoint.js API doesn't directly support hyperlinks on shapes
        // We'll store the URL in a tag and handle it via button click handler
        shape.tags.add('LaunchUrl', apiUrl);
        
        await context.sync();
        break;
      }
    }
  });
}

// Add visual indicator to slide
async function addVisualIndicator(slideIndex, questionOrder) {
  await PowerPoint.run(async (context) => {
    const slides = context.presentation.slides;
    const slide = slides.getItemAt(slideIndex);
    
    // Check if indicator already exists
    const shapes = slide.shapes;
    
    // Load the items property before accessing it
    shapes.load("items");
    await context.sync();
    
    let hasIndicator = false;
    for (let i = 0; i < shapes.items.length; i++) {
      const shape = shapes.items[i];
      // Load shape name property
      shape.load("name");
      await context.sync();
      
      if (shape.name === 'QuizIndicator') {
        hasIndicator = true;
        // Load textFrame properties
        shape.textFrame.load("textRange");
        await context.sync();
        // Update existing indicator
        shape.textFrame.textRange.text = questionOrder.toString();
        await context.sync();
        break;
      }
    }
    
    if (!hasIndicator) {
      // Add new indicator shape (small circle with question number)
      // Note: PowerPoint.js API compatibility - use addTextBox as it's more reliable
      try {
        // Use addTextBox for better compatibility (works in both Desktop and Online)
        const indicator = slide.shapes.addTextBox(questionOrder.toString());
        indicator.name = 'QuizIndicator';
        indicator.left = 10; // Top left corner
        indicator.top = 10;
        indicator.width = 40;
        indicator.height = 40;
        
        // Style the indicator to look like a badge
        try {
          // Set background fill
          indicator.fill.setSolidFill('#2563eb');
        } catch (e) {
          console.warn('Could not set fill color (may not be supported):', e);
        }
        
        // Style text
        const textFrame = indicator.textFrame;
        if (textFrame && textFrame.textRange) {
          textFrame.textRange.text = questionOrder.toString();
          try {
            textFrame.textRange.font.color = 'white';
            textFrame.textRange.font.bold = true;
            textFrame.textRange.font.size = 16;
            
            // Set alignment
            if (textFrame.verticalAlignment) {
              textFrame.verticalAlignment = PowerPoint.VerticalAlignment.Middle;
            }
            if (textFrame.textRange.paragraphs && textFrame.textRange.paragraphs.getItem) {
              const para = textFrame.textRange.paragraphs.getItem(0);
              if (para && para.paragraphFormat && para.paragraphFormat.alignment) {
                para.paragraphFormat.alignment = PowerPoint.Alignment.Center;
              }
            }
          } catch (e) {
            console.warn('Could not set all text formatting:', e);
            // Continue anyway - basic text will still work
          }
        }
        
        // Add tag for identification
        try {
          indicator.tags.add('QuizIndicator', 'true');
          indicator.tags.add('QuestionOrder', questionOrder.toString());
        } catch (e) {
          console.warn('Could not add tags:', e);
        }
        
        await context.sync();
        console.log('Visual indicator added successfully');
      } catch (error) {
        console.error('Error adding visual indicator:', error);
        // Don't throw - visual indicator is optional
        // The question creation should still succeed even if indicator fails
        // Just log the error and continue
      }
    }
  });
}

// Attach session button event listeners (call this when section becomes visible)
function attachSessionButtonListeners() {
  const startBtn = document.getElementById('start-session-btn');
  const endBtn = document.getElementById('end-session-btn');
  const viewResultsBtn = document.getElementById('view-results-btn');
  
  if (startBtn) {
    // Remove old listener and add new one
    const newStartBtn = startBtn.cloneNode(true);
    startBtn.parentNode.replaceChild(newStartBtn, startBtn);
    newStartBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      console.log('Start session button clicked (direct listener)');
      handleStartSession();
    });
    console.log('Start session button listener attached');
  } else {
    console.warn('Start session button not found');
  }
  
  if (endBtn) {
    const newEndBtn = endBtn.cloneNode(true);
    endBtn.parentNode.replaceChild(newEndBtn, endBtn);
    newEndBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleEndSession();
    });
  }
  
  if (viewResultsBtn) {
    const newViewResultsBtn = viewResultsBtn.cloneNode(true);
    viewResultsBtn.parentNode.replaceChild(newViewResultsBtn, viewResultsBtn);
    newViewResultsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleViewResults();
    });
  }
}

// Handle start session
async function handleStartSession() {
  console.log('handleStartSession called');
  
  if (!authState.isAuthenticated) {
    console.warn('Not authenticated');
    showStatus('session-status-message', 'Please login first', 'error');
    return;
  }
  
  if (!currentQuizId) {
    console.warn('No quiz selected');
    showStatus('session-status-message', 'Please select a quiz first', 'error');
    return;
  }
  
  console.log('Starting session for quiz:', currentQuizId);
  
  // Check if quiz has questions before starting
  try {
    if (!questions || questions.length === 0) {
      // Try to load questions
      const quizzesData = await getApiFunction('getInstructorQuizzes')(authState.instructorId, authState.token);
      const selectedQuiz = quizzesData.find(q => q.quiz_id === currentQuizId);
      if (selectedQuiz && selectedQuiz.questions) {
        questions = selectedQuiz.questions;
      }
    }
    
    if (!questions || questions.length === 0) {
      showStatus('session-status-message', '❌ Cannot start session: This quiz has no questions. Please add questions to the quiz first.', 'error');
      return;
    }
  } catch (error) {
    console.warn('Could not verify questions before starting session:', error);
    // Continue anyway - the API will validate
  }
  
  showLoading(true);
  
  try {
    // Create session if doesn't exist
    if (!currentSessionId) {
      const sessionResponse = await getApiFunction('createSession')(currentQuizId, authState.instructorId, authState.token);
      currentSessionId = sessionResponse.session_id;
    }
    
    // Start session
    await getApiFunction('startSession')(currentSessionId, authState.instructorId, authState.token);
    
    // Get session info
    const sessionInfo = await getApiFunction('getSessionInfo')(currentSessionId, authState.instructorId, authState.token);
    
    // CRITICAL: Validate session belongs to the selected quiz
    if (sessionInfo.quiz_id && sessionInfo.quiz_id !== currentQuizId) {
      // Session belongs to a different quiz - reset it
      console.warn(`Session ${currentSessionId} belongs to quiz ${sessionInfo.quiz_id}, but selected quiz is ${currentQuizId}. Resetting session.`);
      currentSessionId = null;
      showStatus('session-status-message', 'Session belongs to a different quiz. Please start a new session.', 'error');
      showLoading(false);
      return;
    }
    
    // Update UI
    document.getElementById('session-code').textContent = sessionInfo.session_code;
    document.getElementById('session-status').textContent = 'Active';
    document.getElementById('session-quiz-title').textContent = sessionInfo.quiz_title || 'N/A';
    document.getElementById('start-session-btn').style.display = 'none';
    document.getElementById('end-session-btn').style.display = 'block';
    document.getElementById('view-results-btn').style.display = 'block';
    
    // Generate QR code
    generateQRCode(sessionInfo.session_code);
    
    // Start polling for participant count
    startSessionPolling();
    
    showStatus('session-status-message', 'Session started successfully!', 'success');
    showLoading(false);
  } catch (error) {
    let errorMessage = error.message || 'Failed to start session';
    
    // Provide more helpful error messages
    if (errorMessage.includes('no questions') || errorMessage.includes('Quiz has no questions')) {
      errorMessage = '❌ Cannot start session: This quiz has no questions. Please add questions to the quiz first.';
    } else if (errorMessage.includes('Session not found')) {
      errorMessage = '❌ Session not found. Please try creating a new session.';
    } else if (errorMessage.includes('401') || errorMessage.includes('Invalid') || errorMessage.includes('expired')) {
      errorMessage = '❌ Authentication error. Please log in again.';
    } else if (errorMessage.includes('Failed to fetch') || errorMessage.includes('NetworkError') || errorMessage.includes('CORS')) {
      errorMessage = '❌ Cannot connect to API server. Please check:\n1. API server is running\n2. API URL is configured correctly in Settings\n3. For PowerPoint Online, ensure ngrok is running';
    }
    
    console.error('Session start error:', error);
    showStatus('session-status-message', errorMessage, 'error');
    showLoading(false);
  }
}

// Handle end session
async function handleEndSession() {
  if (!currentSessionId) {
    return;
  }
  
  showLoading(true);
  
  try {
    await getApiFunction('endSessionFromAPI')(currentSessionId, authState.instructorId, authState.token);
    
    currentSessionId = null;
    document.getElementById('session-code').textContent = '-';
    document.getElementById('session-status').textContent = 'Not started';
    document.getElementById('participant-count').textContent = '0';
    document.getElementById('start-session-btn').style.display = 'block';
    document.getElementById('end-session-btn').style.display = 'none';
    document.getElementById('view-results-btn').style.display = 'none';
    document.getElementById('qr-code-container').innerHTML = '';
    
    stopSessionPolling();
    stopQuestionResultsPolling();
    closeResultsModal();
    
    showStatus('session-status-message', 'Session ended successfully', 'success');
    showLoading(false);
  } catch (error) {
    showStatus('session-status-message', 'Failed to end session: ' + error.message, 'error');
    showLoading(false);
  }
}

// Generate QR code
function generateQRCode(sessionCode) {
  const qrContainer = document.getElementById('qr-code-container');
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(sessionCode)}`;
  qrContainer.innerHTML = `<img src="${qrUrl}" alt="QR Code" style="max-width: 150px;" />`;
}

// Session polling
let sessionPollingInterval = null;

function startSessionPolling() {
  if (sessionPollingInterval) {
    clearInterval(sessionPollingInterval);
  }
  
  sessionPollingInterval = setInterval(async () => {
    if (!currentSessionId) {
      stopSessionPolling();
      return;
    }
    
    try {
      const sessionInfo = await getApiFunction('getSessionInfo')(currentSessionId, authState.instructorId, authState.token);
      
      // Validate session still belongs to selected quiz
      if (sessionInfo.quiz_id && currentQuizId && sessionInfo.quiz_id !== currentQuizId) {
        console.warn('Session quiz mismatch detected during polling. Stopping session.');
        stopSessionPolling();
        currentSessionId = null;
        showStatus('session-status-message', 'Session belongs to a different quiz. Please start a new session.', 'error');
        return;
      }
      
      document.getElementById('participant-count').textContent = sessionInfo.participant_count || '0';
    } catch (error) {
      console.error('Error polling session:', error);
    }
  }, 3000); // Poll every 3 seconds
}

function stopSessionPolling() {
  if (sessionPollingInterval) {
    clearInterval(sessionPollingInterval);
    sessionPollingInterval = null;
  }
}

// Update UI based on authentication state
function updateUI() {
  const loginForm = document.getElementById('login-form');
  const authSuccess = document.getElementById('auth-success');
  const quizSection = document.getElementById('quiz-section');
  const questionSection = document.getElementById('question-section');
  const sessionSection = document.getElementById('session-section');
  const settingsSection = document.getElementById('settings-section');
  const createBtn = document.getElementById('create-question-btn');
  
  if (authState.isAuthenticated) {
    loginForm.style.display = 'none';
    authSuccess.style.display = 'block';
    quizSection.style.display = 'block';
    questionSection.style.display = 'block';
    sessionSection.style.display = 'block';
    if (settingsSection) settingsSection.style.display = 'block';
    createBtn.disabled = true; // Disabled until quiz is selected
    document.getElementById('user-name').textContent = authState.email;
    loadCurrentApiUrl(); // Refresh API URL display
    
    // Re-attach session button event listeners when section becomes visible
    setTimeout(() => {
      attachSessionButtonListeners();
    }, 100);
  } else {
    loginForm.style.display = 'block';
    authSuccess.style.display = 'none';
    quizSection.style.display = 'none';
    questionSection.style.display = 'none';
    sessionSection.style.display = 'none';
    if (settingsSection) settingsSection.style.display = 'none';
    createBtn.disabled = true;
  }
}

  // Load current API URL from settings
function loadCurrentApiUrl() {
  const currentUrlDisplay = document.getElementById('current-api-url');
  const apiUrlInput = document.getElementById('api-url-input');
  
  if (window.apiClient) {
    const apiUrl = window.apiClient.getApiBaseUrl();
    if (currentUrlDisplay) {
      currentUrlDisplay.textContent = apiUrl;
    }
    if (apiUrlInput) {
      apiUrlInput.value = apiUrl;
    }
  } else {
    // Fallback if apiClient not loaded
    if (typeof Office !== 'undefined' && Office.context) {
      Office.context.document.settings.get('apiBaseUrl', (result) => {
        if (currentUrlDisplay) {
          if (result && result.status === Office.AsyncResultStatus.Succeeded && result.value) {
            currentUrlDisplay.textContent = result.value;
            if (apiUrlInput) apiUrlInput.value = result.value;
          } else {
            currentUrlDisplay.textContent = 'http://localhost:8765';
            if (apiUrlInput) apiUrlInput.value = 'http://localhost:8765';
          }
        }
      });
    }
  }
}

// Handle save API URL
function handleSaveApiUrl() {
  const apiUrlInput = document.getElementById('api-url-input');
  const apiUrlStatus = document.getElementById('api-url-status');
  
  if (!apiUrlInput) return;
  
  const url = apiUrlInput.value.trim();
  
  if (!url) {
    showStatus('api-url-status', 'Please enter an API URL', 'error');
    return;
  }
  
  // Basic URL validation
  try {
    new URL(url);
  } catch (e) {
    showStatus('api-url-status', 'Invalid URL format', 'error');
    return;
  }
  
  // Save to Office settings
  try {
    if (window.apiClient) {
      window.apiClient.setApiBaseUrl(url);
      showStatus('api-url-status', 'API URL saved successfully!', 'success');
      loadCurrentApiUrl();
      
      // Clear status after 3 seconds
      setTimeout(() => {
        showStatus('api-url-status', '', '');
      }, 3000);
    } else if (typeof setApiBaseUrl === 'function') {
      setApiBaseUrl(url);
      showStatus('api-url-status', 'API URL saved successfully!', 'success');
      loadCurrentApiUrl();
      
      // Clear status after 3 seconds
      setTimeout(() => {
        showStatus('api-url-status', '', '');
      }, 3000);
    } else {
      showStatus('api-url-status', 'Error: Could not save API URL', 'error');
    }
  } catch (error) {
    showStatus('api-url-status', 'Error: ' + error.message, 'error');
  }
}

// Handle test API URL connection
async function handleTestApiUrl() {
  const apiUrlInput = document.getElementById('api-url-input');
  const apiUrlStatus = document.getElementById('api-url-status');
  
  if (!apiUrlInput) return;
  
  const url = apiUrlInput.value.trim() || (window.apiClient ? window.apiClient.getApiBaseUrl() : '');
  
  if (!url) {
    showStatus('api-url-status', 'Please enter an API URL first', 'error');
    return;
  }
  
  showStatus('api-url-status', 'Testing connection...', 'info');
  
  try {
    if (window.apiClient && typeof window.apiClient.testApiConnection === 'function') {
      const result = await window.apiClient.testApiConnection(url);
      if (result.success) {
        showStatus('api-url-status', `✅ Connection successful! API Status: ${result.status}`, 'success');
      } else {
        showStatus('api-url-status', `❌ ${result.message}`, 'error');
      }
    } else {
      // Fallback to direct fetch
      const response = await fetch(`${url}/powerpoint/status`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        showStatus('api-url-status', `✅ Connection successful! API Status: ${data.status}`, 'success');
      } else {
        showStatus('api-url-status', `❌ Connection failed: ${response.status} ${response.statusText}`, 'error');
      }
    }
  } catch (error) {
    console.error('API connection test failed:', error);
    let errorMsg = '❌ Cannot connect to API server. ';
    
    if (error.message.includes('Failed to fetch') || error.name === 'TypeError') {
      errorMsg += 'Check if:\n';
      errorMsg += '1. API server is running (port 8765)\n';
      errorMsg += '2. For PowerPoint Online: ngrok tunnel is active\n';
      errorMsg += '3. URL is correct';
    } else {
      errorMsg += error.message;
    }
    
    showStatus('api-url-status', errorMsg, 'error');
  }
}

// Utility functions
function showLoading(show) {
  document.getElementById('loading').style.display = show ? 'block' : 'none';
}

function showError(elementId, message) {
  const element = document.getElementById(elementId);
  element.textContent = message;
  element.style.display = 'block';
}

function hideError(elementId) {
  document.getElementById(elementId).style.display = 'none';
}

function showStatus(elementId, message, type) {
  const element = document.getElementById(elementId);
  element.textContent = message;
  element.className = `status-message ${type}`;
  element.style.display = message ? 'block' : 'none';
  
  // Auto-hide success messages after 3 seconds
  if (type === 'success' && message) {
    setTimeout(() => {
      element.style.display = 'none';
    }, 3000);
  }
}

// ==================== Results Modal Functions ====================

// Display all results in Office Dialog (centered popup over slide)
async function displayAllResultsInDialog(allResults) {
  try {
    // Get the dialog URL - construct path relative to current origin
    const origin = window.location.origin;
    const currentPath = window.location.pathname;
    
    let dialogPath;
    if (currentPath.includes('/src/')) {
      dialogPath = `${origin}/src/html/results-dialog.html`;
    } else {
      dialogPath = `${origin}/src/html/results-dialog.html`;
    }
    
    console.log('Opening dialog with all results from:', dialogPath);
    
    // Prepare initial data as URL parameter
    const initialData = encodeURIComponent(JSON.stringify({
      type: 'displayAllResults',
      allResults: allResults,
      totalQuestions: allResults.length
    }));
    const dialogUrl = `${dialogPath}?data=${initialData}`;
    
    // Verify dialog API is available
    if (!Office.context.ui || !Office.context.ui.displayDialogAsync) {
      console.warn('Office Dialog API not available, falling back to modal');
      // Fallback: show first question in modal
      if (allResults.length > 0 && allResults[0].results) {
        displayResultsInModal(allResults[0].results);
        openResultsModal();
      }
      return;
    }
    
    console.log('Attempting to open dialog with URL:', dialogUrl);
    
    // Open the dialog
    Office.context.ui.displayDialogAsync(
      dialogUrl,
      {
        height: 85,  // Slightly larger to show more questions
        width: 70,   // Wider to accommodate all questions
        requireHTTPS: false,
        displayInIframe: false
      },
      (result) => {
        if (result.status === Office.AsyncResultStatus.Failed) {
          console.error('Failed to open dialog:', result.error);
          // Fallback to modal
          if (allResults.length > 0 && allResults[0].results) {
            displayResultsInModal(allResults[0].results);
            openResultsModal();
          }
          return;
        }
        
        resultsDialog = result.value;
        
        // Set up message handler for messages FROM dialog
        resultsDialog.addEventHandler(Office.EventType.DialogMessageReceived, (arg) => {
          if (arg && arg.message) {
            try {
              const message = typeof arg.message === 'string' ? JSON.parse(arg.message) : arg.message;
              
              // Handle update requests from dialog (polling - just fetch, don't reload yet)
              if (message.type === 'requestUpdate') {
                // Fetch fresh results and store them (dialog will get them on manual refresh)
                if (currentSessionId) {
                  fetchAllQuestionResults(currentSessionId).then(updatedResults => {
                    // Store updated results for when user manually refreshes
                    latestResultsData = {
                      type: 'displayAllResults',
                      allResults: updatedResults,
                      totalQuestions: updatedResults.length
                    };
                    console.log('Updated all results (stored for manual refresh)');
                  }).catch(err => {
                    console.error('Error fetching updated results:', err);
                  });
                }
                return;
              }
              
              // Handle dialog reload request (manual refresh button)
              if (message.type === 'reloadDialog') {
                // Fetch fresh results and reload dialog
                if (currentSessionId) {
                  fetchAllQuestionResults(currentSessionId).then(updatedResults => {
                    // Store updated results
                    latestResultsData = {
                      type: 'displayAllResults',
                      allResults: updatedResults,
                      totalQuestions: updatedResults.length
                    };
                    
                    // Reload dialog with fresh data (user-initiated, so they expect it)
                    if (resultsDialog) {
                      const dialogToReload = resultsDialog;
                      resultsDialog = null;
                      try {
                        dialogToReload.close();
                      } catch (e) {
                        console.warn('Error closing dialog for reload:', e);
                      }
                      
                      // Reopen with fresh data after short delay
                      setTimeout(() => {
                        displayAllResultsInDialog(updatedResults).catch(err => {
                          console.error('Error reloading dialog:', err);
                        });
                      }, 300);
                    }
                  }).catch(err => {
                    console.error('Error fetching updated results for reload:', err);
                  });
                }
                return;
              }
              
              if (message.type === 'closeDialog') {
                if (resultsDialog) {
                  try {
                    resultsDialog.close();
                  } catch (e) {
                    console.error('Error closing dialog:', e);
                  }
                  resultsDialog = null;
                }
                stopQuestionResultsPolling();
              }
            } catch (e) {
              console.error('Error parsing dialog message:', e);
            }
          }
        });
        
        // Set up close handler
        resultsDialog.addEventHandler(Office.EventType.DialogEventReceived, (arg) => {
          if (arg && arg.error === 12006) {
            // Dialog was closed
            console.log('Dialog closed');
            resultsDialog = null;
            stopQuestionResultsPolling();
          }
        });
      }
    );
  } catch (error) {
    console.error('Error opening dialog:', error);
    // Fallback to modal
    if (allResults.length > 0 && allResults[0].results) {
      displayResultsInModal(allResults[0].results);
      openResultsModal();
    }
  }
}

// Display results in Office Dialog (centered popup over slide) - Legacy function for single question
async function displayResultsInDialog(results, questionIndex, totalQuestions) {
  try {
    // Get the dialog URL - construct path relative to current origin
    // Files are served at: /src/html/results-dialog.html (via FastAPI static mount)
    // Current page is likely at: /taskpane.html or /src/html/taskpane.html
    let dialogPath;
    
    // Method 1: Use origin + known path structure
    const origin = window.location.origin;
    const currentPath = window.location.pathname;
    
    // If we're at /taskpane.html, dialog is at /src/html/results-dialog.html
    // If we're at /src/html/taskpane.html, dialog is at /src/html/results-dialog.html
    // If we're at /src/js/taskpane.js (unlikely but possible), dialog is at /src/html/results-dialog.html
    
    if (currentPath.includes('/src/')) {
      // We're in a /src/ subdirectory, dialog is at /src/html/results-dialog.html
      dialogPath = `${origin}/src/html/results-dialog.html`;
    } else {
      // We're at root level, dialog is at /src/html/results-dialog.html
      dialogPath = `${origin}/src/html/results-dialog.html`;
    }
    
    console.log('Opening dialog from:', dialogPath);
    console.log('Current location:', window.location.href);
    console.log('Current pathname:', currentPath);
    
    // Prepare initial data as URL parameter
    const initialData = encodeURIComponent(JSON.stringify({
      type: 'displayResults',
      data: results,
      questionIndex: questionIndex !== undefined ? questionIndex : resultsQuestionIndex,
      totalQuestions: totalQuestions !== undefined ? totalQuestions : resultsQuestions.length
    }));
    const dialogUrl = `${dialogPath}?data=${initialData}`;
    
    // Verify dialog API is available
    if (!Office.context.ui || !Office.context.ui.displayDialogAsync) {
      console.warn('Office Dialog API not available, falling back to modal');
      displayResultsInModal(results);
      openResultsModal();
      return;
    }
    
    console.log('Attempting to open dialog with URL:', dialogUrl);
    
    // Open the dialog
    Office.context.ui.displayDialogAsync(
      dialogUrl,
      {
        height: 80,
        width: 60,
        requireHTTPS: false,
        displayInIframe: false
      },
      (result) => {
        if (result.status === Office.AsyncResultStatus.Failed) {
          console.error('Failed to open dialog:', result.error);
          console.error('Error code:', result.error.code);
          console.error('Error message:', result.error.message);
          
          // Check if it's a 404 or file not found error
          if (result.error.message && (
            result.error.message.includes('404') || 
            result.error.message.includes('not found') ||
            result.error.message.includes('File not found')
          )) {
            console.error('Dialog file not found. Check if results-dialog.html is accessible at:', dialogUrl);
            showStatus('session-status-message', 'Dialog file not found. Falling back to modal display.', 'error');
          }
          
          // Fallback to modal
          displayResultsInModal(results);
          openResultsModal();
          return;
        }
        
        resultsDialog = result.value;
        
        // Set up message handler for messages FROM dialog
        resultsDialog.addEventHandler(Office.EventType.DialogMessageReceived, (arg) => {
          if (arg && arg.message) {
            try {
              const message = typeof arg.message === 'string' ? JSON.parse(arg.message) : arg.message;
              
              // Handle update requests from dialog
              if (message.type === 'requestUpdate') {
                // Dialog is polling for updates after navigation
                // Fetch and store latest results - dialog will get them on next poll
                if (activeQuestionId && currentSessionId) {
                  getApiFunction('getQuestionResults')(
                    currentSessionId, 
                    activeQuestionId, 
                    authState.instructorId, 
                    authState.token
                  ).then(results => {
                    storeResultsForDialog(results, resultsQuestionIndex, resultsQuestions.length);
                    console.log('Updated stored results for dialog');
                  }).catch(err => {
                    console.error('Error fetching results for dialog update:', err);
                  });
                }
                // Note: We can't send data back directly, but the dialog will
                // get the updated data on its next requestUpdate poll
                return;
              }
              
              handleDialogMessage(message);
            } catch (e) {
              console.error('Error parsing dialog message:', e);
            }
          }
        });
        
        // Set up close handler
        resultsDialog.addEventHandler(Office.EventType.DialogEventReceived, (arg) => {
          if (arg && arg.error === 12006) {
            // Dialog was closed
            console.log('Dialog closed');
            resultsDialog = null;
            stopQuestionResultsPolling();
          }
        });
      }
    );
  } catch (error) {
    console.error('Error opening dialog:', error);
    // Fallback to modal
    displayResultsInModal(results);
    openResultsModal();
  }
}

// Store results data for dialog (dialog will request it via polling)
function storeResultsForDialog(results, questionIndex, totalQuestions) {
  latestResultsData = {
    type: 'displayResults',
    data: results,
    questionIndex: questionIndex !== undefined ? questionIndex : resultsQuestionIndex,
    totalQuestions: totalQuestions !== undefined ? totalQuestions : resultsQuestions.length
  };
  console.log('Stored results data for dialog update');
}

// Send stored results to dialog when it requests an update
function sendStoredResultsToDialog() {
  if (!resultsDialog || !latestResultsData) {
    return;
  }
  
  try {
    // Office.js doesn't support parent-to-dialog messages directly
    // The dialog will receive this via the requestUpdate handler
    // We'll send it as a response to the dialog's requestUpdate message
    const message = JSON.stringify(latestResultsData);
    
    // Note: We can't directly send to dialog, but the dialog's requestUpdate
    // handler will call this and we'll respond via the event handler
    // This function is called from the requestUpdate handler
    return message;
  } catch (error) {
    console.error('Error preparing results for dialog:', error);
    return null;
  }
}

// Handle messages from dialog
async function handleDialogMessage(message) {
  if (!message || !message.type) {
    return;
  }
  
  if (message.type === 'navigateQuestion') {
    // Keep dialog open and update its content instead of closing/reopening
    if (!resultsDialog) {
      console.warn('Dialog not open, cannot navigate');
      return;
    }
    
    // Update question index
    if (message.direction === 'previous') {
      if (resultsQuestions.length === 0 || resultsQuestionIndex <= 0) {
        return; // Already at first question
      }
      resultsQuestionIndex--;
    } else if (message.direction === 'next') {
      if (resultsQuestions.length === 0 || resultsQuestionIndex >= resultsQuestions.length - 1) {
        return; // Already at last question
      }
      resultsQuestionIndex++;
    }
    
    // Get the question for the new index
    const question = resultsQuestions[resultsQuestionIndex];
    if (!question || !question.question_id || !currentSessionId) {
      console.error('Invalid question or session for navigation');
      return;
    }
    
    // Fetch new results and update dialog
    try {
      const results = await getApiFunction('getQuestionResults')(
        currentSessionId, 
        question.question_id, 
        authState.instructorId, 
        authState.token
      );
      
      // Store updated results
      storeResultsForDialog(results, resultsQuestionIndex, resultsQuestions.length);
      
      // Update active question ID for polling
      activeQuestionId = question.question_id;
      
      // Close and reopen dialog with new data (necessary because Office.js doesn't support parent-to-dialog messaging)
      // This will trigger a permission prompt, but it's the only way to update the dialog
      if (resultsDialog) {
        const dialogToClose = resultsDialog;
        resultsDialog = null;
        
        // Close current dialog
        try {
          dialogToClose.close();
        } catch (e) {
          console.warn('Error closing dialog for navigation:', e);
        }
        
        // Reopen with new data after a short delay
        setTimeout(() => {
          displayResultsInDialog(results, resultsQuestionIndex, resultsQuestions.length).catch(err => {
            console.error('Error reopening dialog after navigation:', err);
            // Fallback to modal
            displayResultsInModal(results);
            openResultsModal();
          });
        }, 200);
      }
    } catch (error) {
      console.error('Error fetching results for navigation:', error);
      // Store error in results data (dialog will see it on next poll)
      storeResultsForDialog(
        { error: 'Failed to load question results: ' + error.message },
        resultsQuestionIndex,
        resultsQuestions.length
      );
    }
  } else if (message.type === 'closeDialog') {
    if (resultsDialog) {
      try {
        resultsDialog.close();
      } catch (e) {
        console.error('Error closing dialog:', e);
      }
      resultsDialog = null;
    }
    stopQuestionResultsPolling();
  }
}

// Close results dialog
function closeResultsDialog() {
  if (resultsDialog) {
    try {
      resultsDialog.close();
    } catch (error) {
      console.error('Error closing dialog:', error);
    }
    resultsDialog = null;
  }
  stopQuestionResultsPolling();
}

// Fetch results for all questions in the session
async function fetchAllQuestionResults(sessionId) {
  if (!resultsQuestions || resultsQuestions.length === 0) {
    return [];
  }
  
  const allResults = [];
  
  // Fetch results for each question
  for (const question of resultsQuestions) {
    try {
      const results = await getApiFunction('getQuestionResults')(
        sessionId,
        question.question_id,
        authState.instructorId,
        authState.token
      );
      allResults.push({
        question_id: question.question_id,
        question_order: question.question_order,
        question_text: question.question_text || results.question_text,
        results: results
      });
    } catch (error) {
      console.error(`Error fetching results for question ${question.question_id}:`, error);
      // Add error placeholder
      allResults.push({
        question_id: question.question_id,
        question_order: question.question_order,
        question_text: question.question_text || 'Error loading question',
        results: { error: error.message }
      });
    }
  }
  
  // Sort by question order
  allResults.sort((a, b) => a.question_order - b.question_order);
  
  return allResults;
}

// Show results modal with question results
async function showQuestionResults(questionId, sessionId) {
  if (!authState.isAuthenticated || !sessionId) {
    console.error('Cannot show results: missing authentication or session ID');
    return;
  }
  
  // If no specific question ID, show all questions
  // If questionId provided, we'll still show all but highlight that one
  
  // Validate that questions exist
  if (!resultsQuestions || resultsQuestions.length === 0) {
    showStatus('session-status-message', 'No questions available to show results', 'error');
    return;
  }
  
  try {
    // Fetch results for ALL questions at once
    console.log('Fetching results for all questions...');
    const allResults = await fetchAllQuestionResults(sessionId);
    
    if (allResults.length === 0) {
      showStatus('session-status-message', 'No results available', 'error');
      return;
    }
    
    // If dialog is already open, close it first to update with all results
    if (resultsDialog) {
      try {
        resultsDialog.close();
        resultsDialog = null;
      } catch (e) {
        console.warn('Error closing existing dialog:', e);
      }
    }
    
    // Store all results
    latestResultsData = {
      type: 'displayAllResults',
      allResults: allResults,
      totalQuestions: allResults.length
    };
    
    // Try to display in dialog first (centered popup over slide)
    // Fallback to modal if dialog fails
    try {
      await displayAllResultsInDialog(allResults);
      
      // Start polling for updates if not already polling
      if (!questionResultsPollingInterval) {
        startAllQuestionsPolling(sessionId);
      }
    } catch (dialogError) {
      console.warn('Dialog display failed, falling back to modal:', dialogError);
      // Fallback to modal display - show first question
      if (allResults.length > 0 && allResults[0].results && !allResults[0].results.error) {
        displayResultsInModal(allResults[0].results);
        openResultsModal();
      } else {
        showStatus('session-status-message', 'Failed to display results', 'error');
      }
    }
  } catch (error) {
    console.error('Error fetching question results:', error);
    // Still show modal with error message
    displayResultsError(error.message);
    openResultsModal();
  }
}

// Display results in modal
function displayResultsInModal(results) {
  const questionTextEl = document.getElementById('results-question-text');
  const summaryEl = document.getElementById('results-summary');
  const distributionEl = document.getElementById('results-distribution');
  const responsesEl = document.getElementById('results-responses');
  
  // Update question counter
  updateQuestionCounter();
  
  // Update navigation buttons state
  updateNavigationButtons();
  
  // Question text
  questionTextEl.textContent = results.question_text;
  
  // Summary
  summaryEl.innerHTML = `
    <strong>Total Responses:</strong> ${results.total_responses}<br/>
    <strong>Correct Answer:</strong> ${results.correct_answer.join(', ')}
  `;
  
  // Distribution
  let distributionHTML = '<h3>Answer Distribution</h3>';
  
  const sortedOptions = Object.keys(results.option_distribution).sort();
  for (const optionLetter of sortedOptions) {
    const optionData = results.option_distribution[optionLetter];
    const isCorrect = optionData.is_correct;
    const percentage = optionData.percentage;
    const count = optionData.count;
    
    distributionHTML += `
      <div class="option-bar ${isCorrect ? 'correct' : ''}">
        <div class="option-bar-header">
          <span class="option-label ${isCorrect ? 'correct' : ''}">
            ${optionLetter}. ${optionData.text} ${isCorrect ? '✓' : ''}
          </span>
          <span class="option-count">${count} (${percentage}%)</span>
        </div>
        <div class="option-percentage">
          <div class="option-percentage-fill ${isCorrect ? 'correct' : ''}" 
               style="width: ${percentage}%"></div>
        </div>
      </div>
    `;
  }
  
  distributionEl.innerHTML = distributionHTML;
  
  // Student responses
  if (results.student_responses && results.student_responses.length > 0) {
    let responsesHTML = '<h3>Student Responses</h3>';
    
    results.student_responses.forEach(response => {
      const isCorrect = response.is_correct;
      responsesHTML += `
        <div class="response-item ${isCorrect ? 'correct' : 'incorrect'}">
          <span class="response-student">${response.student_name}</span>
          <span class="response-answer ${isCorrect ? 'correct' : 'incorrect'}">
            ${response.option}: ${response.option_text}
          </span>
        </div>
      `;
    });
    
    responsesEl.innerHTML = responsesHTML;
  } else {
    responsesEl.innerHTML = '<p style="color: #6b7280; font-style: italic;">No responses yet</p>';
  }
}

// Display error in modal
function displayResultsError(errorMessage) {
  const questionTextEl = document.getElementById('results-question-text');
  const summaryEl = document.getElementById('results-summary');
  const distributionEl = document.getElementById('results-distribution');
  const responsesEl = document.getElementById('results-responses');
  
  questionTextEl.textContent = 'Error loading results';
  summaryEl.innerHTML = `<span style="color: #dc2626;">${errorMessage}</span>`;
  distributionEl.innerHTML = '';
  responsesEl.innerHTML = '';
}

// Open results modal
function openResultsModal() {
  const modal = document.getElementById('results-modal');
  if (modal) {
    modal.style.display = 'flex';
    modal.classList.add('show');
  }
}

// Close results modal
function closeResultsModal() {
  // Close dialog if open
  closeResultsDialog();
  
  // Close modal if open
  const modal = document.getElementById('results-modal');
  if (modal) {
    modal.style.display = 'none';
    modal.classList.remove('show');
  }
  stopQuestionResultsPolling();
}

// Start polling for all question results
function startAllQuestionsPolling(sessionId) {
  if (questionResultsPollingInterval) {
    clearInterval(questionResultsPollingInterval);
  }
  
  questionResultsPollingInterval = setInterval(async () => {
    if (!sessionId || !authState.isAuthenticated || !resultsQuestions || resultsQuestions.length === 0) {
      stopQuestionResultsPolling();
      return;
    }
    
    try {
      // Fetch all question results
      const allResults = await fetchAllQuestionResults(sessionId);
      
      // Update stored data for dialog
      latestResultsData = {
        type: 'displayAllResults',
        allResults: allResults,
        totalQuestions: allResults.length
      };
      
      // Dialog will request updates via polling, and we'll have fresh data ready
      console.log('Polled and updated all question results');
    } catch (error) {
      console.error('Error polling all question results:', error);
    }
  }, 3000); // Poll every 3 seconds
}

// Start polling for question results (legacy - single question)
function startQuestionResultsPolling(questionId, sessionId) {
  // Use new all-questions polling instead
  startAllQuestionsPolling(sessionId);
}

// Stop polling for question results
function stopQuestionResultsPolling() {
  if (questionResultsPollingInterval) {
    clearInterval(questionResultsPollingInterval);
    questionResultsPollingInterval = null;
  }
  activeQuestionId = null;
}

// Function to manually trigger results display (can be called when question button is clicked)
async function checkAndShowQuestionResults(questionId) {
  if (!currentSessionId) {
    console.warn('No active session to show results for');
    return;
  }
  
  await showQuestionResults(questionId, currentSessionId);
}

// Handle view results button click
async function handleViewResults() {
  if (!currentSessionId) {
    showStatus('session-status-message', 'No active session', 'error');
    return;
  }
  
  if (!currentQuizId) {
    showStatus('session-status-message', 'Please select a quiz first', 'error');
    return;
  }
  
  // Load all questions from the selected quiz for navigation
  if (!questions || questions.length === 0) {
    // Reload questions if not already loaded
    try {
      const quizzesData = await getApiFunction('getInstructorQuizzes')(authState.instructorId, authState.token);
      const selectedQuiz = quizzesData.find(q => q.quiz_id === currentQuizId);
      if (selectedQuiz && selectedQuiz.questions) {
        questions = selectedQuiz.questions;
      }
    } catch (error) {
      console.error('Error loading questions:', error);
      showStatus('session-status-message', 'Failed to load questions', 'error');
      return;
    }
  }
  
  if (!questions || questions.length === 0) {
    showStatus('session-status-message', 'No questions found in this quiz', 'error');
    return;
  }
  
  // Initialize results navigation with all questions from the quiz
  resultsQuestions = questions.sort((a, b) => a.question_order - b.question_order);
  resultsQuestionIndex = 0;
  
  // Show results for ALL questions at once (no navigation needed)
  await showQuestionResults(null, currentSessionId); // null questionId means show all
}

// Handle previous question navigation
async function handlePreviousQuestion() {
  if (resultsQuestions.length === 0 || resultsQuestionIndex <= 0) {
    return; // Already at first question
  }
  
  resultsQuestionIndex--;
  const question = resultsQuestions[resultsQuestionIndex];
  if (question && question.question_id && currentSessionId) {
    await showQuestionResults(question.question_id, currentSessionId);
  }
}

// Handle next question navigation
async function handleNextQuestion() {
  if (resultsQuestions.length === 0 || resultsQuestionIndex >= resultsQuestions.length - 1) {
    return; // Already at last question
  }
  
  resultsQuestionIndex++;
  const question = resultsQuestions[resultsQuestionIndex];
  if (question && question.question_id && currentSessionId) {
    await showQuestionResults(question.question_id, currentSessionId);
  }
}

// Update question counter display
function updateQuestionCounter() {
  const currentNumEl = document.getElementById('current-question-num');
  const totalNumEl = document.getElementById('total-questions-num');
  
  if (currentNumEl && totalNumEl) {
    currentNumEl.textContent = resultsQuestionIndex + 1;
    totalNumEl.textContent = resultsQuestions.length;
  }
}

// Update navigation buttons state
function updateNavigationButtons() {
  const prevBtn = document.getElementById('prev-question-btn');
  const nextBtn = document.getElementById('next-question-btn');
  
  if (prevBtn) {
    prevBtn.disabled = resultsQuestionIndex <= 0;
    prevBtn.style.opacity = resultsQuestionIndex <= 0 ? '0.5' : '1';
    prevBtn.style.cursor = resultsQuestionIndex <= 0 ? 'not-allowed' : 'pointer';
  }
  
  if (nextBtn) {
    nextBtn.disabled = resultsQuestionIndex >= resultsQuestions.length - 1;
    nextBtn.style.opacity = resultsQuestionIndex >= resultsQuestions.length - 1 ? '0.5' : '1';
    nextBtn.style.cursor = resultsQuestionIndex >= resultsQuestions.length - 1 ? 'not-allowed' : 'pointer';
  }
}





