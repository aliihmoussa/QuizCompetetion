/**
 * Component Loader Utility
 * Loads HTML components dynamically for better code organization
 */

/**
 * Load a component HTML file and insert it into the DOM
 * @param {string} componentName - Name of the component file (without .html)
 * @param {string} targetId - ID of the target element to insert the component
 * @returns {Promise<void>}
 */
async function loadComponent(componentName, targetId) {
  try {
    // Try relative path first
    let response = await fetch(`components/${componentName}.html`);
    
    // If that fails, try absolute path from root
    if (!response.ok) {
      const baseUrl = window.location.origin;
      response = await fetch(`${baseUrl}/components/${componentName}.html`);
    }
    
    if (!response.ok) {
      throw new Error(`Failed to load component: ${componentName} (Status: ${response.status})`);
    }
    
    const html = await response.text();
    const target = document.getElementById(targetId);
    if (target) {
      target.innerHTML = html;
    } else {
      console.error(`Target element not found: ${targetId}`);
      throw new Error(`Target element not found: ${targetId}`);
    }
  } catch (error) {
    console.error(`Error loading component ${componentName}:`, error);
    throw error;
  }
}

/**
 * Load all components into the app
 * @returns {Promise<void>}
 */
async function loadAllComponents() {
  const components = [
    { name: 'auth-section', target: 'auth-container' },
    { name: 'quiz-section', target: 'quiz-container' },
    { name: 'question-section', target: 'question-container' },
    { name: 'settings-section', target: 'settings-container' },
    { name: 'session-section', target: 'session-container' },
    { name: 'loading-indicator', target: 'loading-container' },
    { name: 'results-modal', target: 'modal-container' }
  ];

  try {
    // Load components with individual error handling
    const loadPromises = components.map(comp => 
      loadComponent(comp.name, comp.target).catch(err => {
        console.error(`Failed to load ${comp.name}:`, err);
        return { component: comp.name, error: err };
      })
    );
    
    const results = await Promise.all(loadPromises);
    const failures = results.filter(r => r && r.error);
    
    if (failures.length > 0) {
      console.warn(`Some components failed to load:`, failures);
      // Continue anyway - partial load is better than nothing
    }
    
    console.log('Components loading completed');
  } catch (error) {
    console.error('Critical error loading components:', error);
    // Fallback: show error message
    const app = document.getElementById('app');
    if (app) {
      app.innerHTML = `
        <div style="padding: 20px; color: #dc2626;">
          <h2>Error Loading Components</h2>
          <p>Failed to load application components. Please refresh the page.</p>
          <p style="font-size: 12px; color: #6b7280;">Error: ${error.message}</p>
          <button onclick="location.reload()" style="margin-top: 12px; padding: 8px 16px; background: #2563eb; color: white; border: none; border-radius: 4px; cursor: pointer;">
            Retry
          </button>
        </div>
      `;
    }
    throw error;
  }
}

// Export for use in other scripts
if (typeof window !== 'undefined') {
  window.componentLoader = {
    loadComponent,
    loadAllComponents
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    loadComponent,
    loadAllComponents
  };
}

