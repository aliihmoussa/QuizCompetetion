/* global Office */

// Office.js initialization
Office.onReady((info) => {
  if (info.host === Office.HostType.PowerPoint) {
    console.log('Quiz Platform add-in loaded in PowerPoint');
  }
});

// Ribbon button handler: Add Multiple Choice button to slide
async function addMultipleChoice(event) {
  try {
    // Get the current slide
    // Note: PowerPoint.js doesn't have getSelected() method
    // We'll get the first slide or use a stored slide index
    await PowerPoint.run(async (context) => {
      const slides = context.presentation.slides;
      
      // Try to get stored slide index from settings, otherwise use first slide
      // Note: Office.context.document.settings.get() requires a callback
      let slideIndex = 0;
      try {
        // Use a promise to handle the async callback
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
          } catch (e) {
            console.warn('Error getting stored slide index:', e);
            resolve(null);
          }
        });
        
        if (storedIndex && storedIndex > 0) {
          slideIndex = storedIndex - 1; // Convert to 0-based
        }
      } catch (e) {
        // Settings not available, use first slide
        console.warn('Could not get stored slide index, using first slide:', e);
        slideIndex = 0;
      }
      
      // Get slide by index (0-based)
      const currentSlide = slides.getItemAt(slideIndex);
      
      await context.sync();
      
      // Check if slide already has a quiz button
      const existingShapes = currentSlide.shapes;
      await context.sync();
      
      // Check for existing button (by name or tag)
      let hasButton = false;
      for (let i = 0; i < existingShapes.items.length; i++) {
        const shape = existingShapes.items[i];
        await context.sync();
        if (shape.name === 'QuizPlatformButton' || 
            (shape.tags && shape.tags.getItem('QuizPlatform'))) {
          hasButton = true;
          break;
        }
      }
      
      if (hasButton) {
        // Show task pane instead of adding duplicate button
        Office.addin.showAsTaskpane();
        event.completed();
        return;
      }
      
      // Add button shape to slide
      const buttonShape = currentSlide.shapes.addTextBox("Multiple Choice");
      buttonShape.name = 'QuizPlatformButton';
      buttonShape.left = 500; // Position from left (in points)
      buttonShape.top = 400;   // Position from top (in points)
      buttonShape.width = 200;
      buttonShape.height = 50;
      
      // Set button styling
      buttonShape.fill.setSolidFill("#2563eb"); // Blue color
      const buttonFrame = buttonShape.textFrame;
      buttonFrame.textRange.font.color = "white";
      buttonFrame.textRange.font.bold = true;
      buttonFrame.textRange.font.size = 14;
      buttonFrame.verticalAlignment = Office.VerticalAlignment.Middle;
      buttonFrame.textRange.paragraphs.getItem(0).paragraphFormat.alignment = Office.Alignment.Center;
      
      // Add tag to identify as quiz platform button
      buttonShape.tags.add('QuizPlatform', 'true');
      
      // Store placeholder question ID (will be updated when question is created)
      buttonShape.tags.add('QuestionId', 'pending');
      
      await context.sync();
      
      // Show task pane to configure question
      Office.addin.showAsTaskpane();
      
      // Store current slide index for later use
      const slideIndex = currentSlide.slideIndex;
      Office.context.document.settings.set('currentSlideIndex', slideIndex);
      Office.context.document.settings.saveAsync();
      
      console.log('Multiple Choice button added to slide');
    });
    
    event.completed();
  } catch (error) {
    console.error('Error adding Multiple Choice button:', error);
    event.completed({ error: error.message });
  }
}

// Make function available globally for Office.js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    addMultipleChoice
  };
}

