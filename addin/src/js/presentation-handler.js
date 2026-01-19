/* global Office, PowerPoint */

/**
 * Presentation Mode Handler
 * Detects presentation mode and handles auto-start of questions
 */

let isInPresentationMode = false;
let currentSlideIndex = 0;
let questionSlideMap = {}; // Maps slide indices to question IDs

// Initialize presentation handler
Office.onReady((info) => {
  if (info.host === Office.HostType.PowerPoint) {
    initializePresentationHandler();
  }
});

function initializePresentationHandler() {
  // Listen for slide show events
  // Note: PowerPoint.js doesn't have direct slide show event listeners
  // We'll use a polling approach or Office.js events if available
  
  // Check if we can detect presentation mode
  // This is a workaround since PowerPoint.js doesn't expose slide show events directly
  console.log('Presentation handler initialized');
}

/**
 * Register a question for a specific slide
 * @param {number} slideIndex - 0-based slide index
 * @param {string} questionId - Question UUID
 * @param {object} playOptions - Play options (auto-start, minimize, auto-close)
 */
function registerQuestionForSlide(slideIndex, questionId, playOptions) {
  questionSlideMap[slideIndex] = {
    questionId: questionId,
    playOptions: playOptions || {}
  };
  console.log(`Registered question ${questionId} for slide ${slideIndex}`);
}

/**
 * Check if current slide has a question and auto-start if enabled
 * This should be called when slide changes in presentation mode
 */
async function checkAndAutoStartQuestion() {
  if (!isInPresentationMode) {
    return;
  }
  
  const questionData = questionSlideMap[currentSlideIndex];
  if (!questionData) {
    return;
  }
  
  // Check if auto-start is enabled
  if (questionData.playOptions.start_with_slide) {
    console.log(`Auto-starting question ${questionData.questionId} on slide ${currentSlideIndex}`);
    await launchQuestionAuto(questionData.questionId);
  }
}

/**
 * Launch question automatically (called from presentation mode)
 */
async function launchQuestionAuto(questionId) {
  try {
    // Get auth state from Office settings
    const authState = await getAuthState();
    if (!authState || !authState.instructorId || !authState.token) {
      console.error('Not authenticated');
      return;
    }
    
    // Launch question via API
    const apiUrl = `http://localhost:8765/powerpoint/add-in/launch-question?question_id=${questionId}&instructor_id=${authState.instructorId}&token=${encodeURIComponent(authState.token)}`;
    
    // Open in browser (this will redirect to Streamlit)
    window.open(apiUrl, '_blank');
    
  } catch (error) {
    console.error('Error auto-launching question:', error);
  }
}

/**
 * Get authentication state from Office settings
 */
function getAuthState() {
  return new Promise((resolve) => {
    const authState = {
      instructorId: null,
      token: null
    };
    
    Office.context.document.settings.get('instructorId', (idResult) => {
      if (idResult.status === Office.AsyncResultStatus.Succeeded && idResult.value) {
        authState.instructorId = idResult.value;
        
        Office.context.document.settings.get('authToken', (tokenResult) => {
          if (tokenResult.status === Office.AsyncResultStatus.Succeeded && tokenResult.value) {
            authState.token = tokenResult.value;
            resolve(authState);
          } else {
            resolve(null);
          }
        });
      } else {
        resolve(null);
      }
    });
  });
}

/**
 * Update current slide index
 * This should be called when slide changes
 */
function updateCurrentSlideIndex(slideIndex) {
  currentSlideIndex = slideIndex;
  checkAndAutoStartQuestion();
}

/**
 * Set presentation mode status
 */
function setPresentationMode(isActive) {
  isInPresentationMode = isActive;
  if (isActive) {
    // When entering presentation mode, check current slide
    getCurrentSlideIndex().then(index => {
      currentSlideIndex = index;
      checkAndAutoStartQuestion();
    });
  }
}

/**
 * Get current slide index
 */
async function getCurrentSlideIndex() {
  return new Promise((resolve) => {
    // Try to get from Office settings first
    // Note: Office.context.document.settings.get() requires a callback
    try {
      Office.context.document.settings.get('currentSlideIndex', (result) => {
        try {
          if (result && result.status === Office.AsyncResultStatus.Succeeded && result.value) {
            const storedIndex = result.value;
            if (storedIndex && storedIndex > 0) {
              resolve(storedIndex - 1); // Convert to 0-based
              return;
            }
          } else if (result && result.value !== undefined && result.value > 0) {
            resolve(result.value - 1); // Convert to 0-based
            return;
          }
        } catch (e) {
          console.warn('Error processing stored slide index:', e);
        }
        
        // If settings didn't provide a valid index, continue with PowerPoint.js
        // Fallback: use PowerPoint.js to get first slide or stored index
        // IMPORTANT: Never use slides.getSelected() - it doesn't exist in PowerPoint Online
        PowerPoint.run(async (context) => {
          const slides = context.presentation.slides;
          // Get first slide as default (or we could track current slide separately)
          const firstSlide = slides.getItemAt(0);
          await context.sync();
          resolve(0); // Return 0-based index
        }).catch(() => {
          // If PowerPoint.js fails, default to slide 0
          resolve(0);
        });
      });
    } catch (e) {
      // Settings not available, continue with PowerPoint.js
      console.warn('Settings.get() failed, using PowerPoint.js fallback:', e);
      
      // Fallback: use PowerPoint.js to get first slide or stored index
      // IMPORTANT: Never use slides.getSelected() - it doesn't exist in PowerPoint Online
      PowerPoint.run(async (context) => {
        const slides = context.presentation.slides;
        // Get first slide as default (or we could track current slide separately)
        const firstSlide = slides.getItemAt(0);
        await context.sync();
        resolve(0); // Return 0-based index
      }).catch(() => {
        // If PowerPoint.js fails, default to slide 0
        resolve(0);
      });
    }
  });
}

// Export functions for use in other scripts
if (typeof window !== 'undefined') {
  window.presentationHandler = {
    registerQuestionForSlide,
    updateCurrentSlideIndex,
    setPresentationMode,
    checkAndAutoStartQuestion
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    registerQuestionForSlide,
    updateCurrentSlideIndex,
    setPresentationMode,
    checkAndAutoStartQuestion
  };
}

