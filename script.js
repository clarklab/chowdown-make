class RecipeGenerator {
  constructor() {
    this.images = [];
    this.initializeElements();
    this.attachEventListeners();
    this.loadAudio();
    this.initializeMarquee();
  }

  initializeElements() {
    this.dropZone = document.getElementById('dropZone');
    this.fileInput = document.getElementById('fileInput');
    this.imagePreview = document.getElementById('imagePreview');
    this.generateBtn = document.getElementById('generateBtn');
    this.resultSection = document.getElementById('resultSection');
    this.errorSection = document.getElementById('errorSection');
    this.markdownOutput = document.getElementById('markdownOutput');
    this.copyBtn = document.getElementById('copyBtn');
    this.downloadBtn = document.getElementById('downloadBtn');
    this.toast = document.getElementById('toast');
    this.toastMessage = document.getElementById('toastMessage');
    this.featureSection = document.getElementById('featureSection');
    this.loadingText = document.getElementById('loadingText');
    this.sampleLink = document.querySelector('.sample-link');
    
    // Modal elements
    this.imageModal = document.getElementById('imageModal');
    this.modalImage = document.getElementById('modalImage');
    this.modalCaption = document.getElementById('modalCaption');
    this.modalClose = document.querySelector('.modal-close');
    this.modalOverlay = document.querySelector('.modal-overlay');
    
    // Loading messages sequence
    this.loadingMessages = [
      'Uploading Images',
      'Reading Recipes',
      'Cooking it up',
      'Parsing into Markdown'
    ];
    this.currentMessageIndex = 0;
    this.messageInterval = null;
    this.tickInterval = null;

    // Web Audio API setup
    this.audioContext = null;
    this.startSoundBuffer = null;
    this.tickSoundBuffer = null;
    this.doneSoundBuffer = null;
  }

  attachEventListeners() {
    // Drop zone events
    this.dropZone.addEventListener('click', () => this.fileInput.click());
    this.dropZone.addEventListener('dragover', this.handleDragOver.bind(this));
    this.dropZone.addEventListener('dragleave', this.handleDragLeave.bind(this));
    this.dropZone.addEventListener('drop', this.handleDrop.bind(this));

    // File input
    this.fileInput.addEventListener('change', this.handleFileSelect.bind(this));

    // Clipboard paste
    document.addEventListener('paste', this.handlePaste.bind(this));

    // Generate button
    this.generateBtn.addEventListener('click', this.generateRecipe.bind(this));
    
    // Sample link
    this.sampleLink.addEventListener('click', this.handleSampleClick.bind(this));

    // Action buttons
    this.copyBtn.addEventListener('click', this.copyToClipboard.bind(this));
    this.downloadBtn.addEventListener('click', this.downloadMarkdown.bind(this));
    
    // Modal event listeners
    this.modalClose.addEventListener('click', this.closeModal.bind(this));
    this.modalOverlay.addEventListener('click', this.closeModal.bind(this));
    
    // Close modal on escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.imageModal.classList.contains('hidden')) {
        this.closeModal();
      }
    });
  }

  handleDragOver(e) {
    e.preventDefault();
    this.dropZone.classList.add('drag-over');
  }

  handleDragLeave(e) {
    e.preventDefault();
    this.dropZone.classList.remove('drag-over');
  }

  handleDrop(e) {
    e.preventDefault();
    this.dropZone.classList.remove('drag-over');
    const files = Array.from(e.dataTransfer.files).filter(file => file.type.startsWith('image/'));
    this.processFiles(files);
  }

  handleFileSelect(e) {
    const files = Array.from(e.target.files);
    this.processFiles(files);
  }

  handlePaste(e) {
    const items = Array.from(e.clipboardData.items);
    const imageItems = items.filter(item => item.type.startsWith('image/'));
    
    if (imageItems.length > 0) {
      e.preventDefault();
      imageItems.forEach(item => {
        const file = item.getAsFile();
        if (file) {
          this.processFiles([file]);
        }
      });
    }
  }

  async processFiles(files) {
    for (const file of files) {
      if (file.type.startsWith('image/')) {
        try {
          const base64 = await this.fileToBase64(file);
          const imageData = {
            file,
            base64,
            name: file.name
          };
          this.images.push(imageData);
          this.updateImagePreview();
        } catch (error) {
          console.error('Error processing file:', error);
          this.showToast('Error processing image: ' + file.name, 'error');
        }
      }
    }
  }

  fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  updateImagePreview() {
    if (this.images.length === 0) {
      this.imagePreview.classList.add('hidden');
      this.generateBtn.classList.add('hidden');
      return;
    }

    this.imagePreview.classList.remove('hidden');
    this.generateBtn.classList.remove('hidden');
    this.generateBtn.disabled = false;

    this.imagePreview.innerHTML = this.images.map((img, index) => `
      <div class="image-item">
        <img src="${img.base64}" alt="${img.name}">
        <button class="image-remove" onclick="recipeGenerator.removeImage(${index})">&times;</button>
      </div>
    `).join('');
  }

  removeImage(index) {
    this.images.splice(index, 1);
    this.updateImagePreview();
    this.hideResults();
  }

  async generateRecipe() {
    if (this.images.length === 0) return;

    // Resume audio context on user gesture
    if (this.audioContext && this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    this.setLoadingState(true);
    this.hideResults();

    try {
      const recipes = await this.callOpenAI();
      this.displayResults(recipes);
    } catch (error) {
      console.error('Error generating recipe:', error);
      this.displayError(error.message);
    } finally {
      this.setLoadingState(false);
    }
  }

  async callOpenAI() {
    // Call our Netlify function instead of OpenAI directly
    const response = await fetch('/.netlify/functions/generate-recipe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        images: this.images
      })
    });

    if (!response.ok) {
      console.error('Function response error:', {
        status: response.status,
        statusText: response.statusText,
        url: response.url
      });
      
      const responseText = await response.text().catch(() => '');
      console.error('Response body:', responseText);
      
      let errorData = {};
      try {
        errorData = JSON.parse(responseText);
      } catch (e) {
        console.error('Could not parse error response as JSON');
      }
      
      throw new Error(errorData.error || `Function request failed: ${response.status} - ${responseText}`);
    }

    const data = await response.json();
    return data.recipes;
  }

  setLoadingState(loading) {
    const btnText = this.generateBtn.querySelector('.btn-text');
    const btnLoading = this.generateBtn.querySelector('.btn-loading');
    
    if (loading) {
      btnText.classList.add('hidden');
      btnLoading.classList.remove('hidden');
      this.generateBtn.disabled = true;
      
      // Start cycling through loading messages
      this.currentMessageIndex = 0;
      this.loadingText.textContent = this.loadingMessages[this.currentMessageIndex];
      
      this.messageInterval = setInterval(() => {
        this.currentMessageIndex++;
        if (this.currentMessageIndex < this.loadingMessages.length) {
          this.loadingText.textContent = this.loadingMessages[this.currentMessageIndex];
        } else {
          // Stop cycling when we reach the end, stay on final message
          clearInterval(this.messageInterval);
          this.messageInterval = null;
        }
      }, 2000); // Change message every 2 seconds
      
      this.playSound(this.startSoundBuffer);
      
      // Start tick sound loop
      if (this.tickInterval) clearInterval(this.tickInterval);
      this.tickInterval = setInterval(() => {
        this.playSound(this.tickSoundBuffer);
      }, 2000);
      
    } else {
      btnText.classList.remove('hidden');
      btnLoading.classList.add('hidden');
      this.generateBtn.disabled = false;
      
      // Stop cycling messages
      if (this.messageInterval) {
        clearInterval(this.messageInterval);
        this.messageInterval = null;
      }

      // Stop tick sound loop
      if (this.tickInterval) {
        clearInterval(this.tickInterval);
        this.tickInterval = null;
      }
    }
  }

  displayResults(recipes) {
    // Clear previous results
    this.resultSection.innerHTML = '';
    
    recipes.forEach((recipe, index) => {
      // Find the original image data
      const originalImage = this.images.find(img => img.name === recipe.originalImage);
      
      const recipeDiv = document.createElement('div');
      recipeDiv.className = 'recipe-result';
      recipeDiv.innerHTML = `
        <div class="result-header">
          <div class="recipe-info">
            <h2>${recipe.filename}</h2>
            <p class="recipe-source">Generated from: ${recipe.originalImage}</p>
          </div>
          <div class="result-actions">
            <button class="action-btn submit-btn" data-index="${index}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 2L11 13"/>
                <path d="M22 2l-7 20-4-9-9-4 20-7z"/>
              </svg>
              Submit to Chowdown
            </button>
            <button class="action-btn copy-btn" data-index="${index}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
              </svg>
              Copy
            </button>
            <button class="action-btn download-btn" data-index="${index}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7,10 12,15 17,10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              Download
            </button>
          </div>
        </div>
        <div class="recipe-content">
          <div class="recipe-comparison">
            <div class="original-image">
              <h3>Original Image</h3>
              <img 
                src="${originalImage ? originalImage.base64 : ''}" 
                alt="${recipe.originalImage}" 
                class="clickable-image"
                data-index="${index}"
                data-filename="${recipe.originalImage}"
              />
              <div class="image-swap-controls">
                <input 
                  type="file" 
                  id="swap-image-${index}" 
                  class="swap-image-input" 
                  accept="image/*" 
                  style="display: none;"
                  data-index="${index}"
                />
                <button class="swap-photo-btn" data-index="${index}">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                  </svg>
                  Swap Photo
                </button>
                <div class="swapped-indicator" data-index="${index}" style="display: none;">
                  <span class="badge">Using custom photo</span>
                  <button class="revert-photo-btn" data-index="${index}">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"/>
                    </svg>
                    Revert to Original
                  </button>
                </div>
              </div>
            </div>
            <div class="recipe-text">
              <div class="recipe-text-header">
                <h3>Generated Recipe</h3>
                <span class="edit-hint">Click to edit</span>
              </div>
              <textarea 
                class="markdown-output editable" 
                data-index="${index}"
                spellcheck="false"
                placeholder="Recipe content..."
              >${recipe.markdown}</textarea>
            </div>
          </div>
        </div>
      `;
      
      this.resultSection.appendChild(recipeDiv);
    });
    
    // Add download all section
    if (recipes.length > 1) {
      const downloadAllDiv = document.createElement('div');
      downloadAllDiv.className = 'download-all-section';
      downloadAllDiv.innerHTML = `
        <h3>Download All Recipes</h3>
        <p>Download all ${recipes.length} recipes as individual markdown files</p>
        <button class="download-all-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7,10 12,15 17,10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Download All (${recipes.length} files)
        </button>
      `;
      
      this.resultSection.appendChild(downloadAllDiv);
    }
    
    // Store recipes for copy/download functionality
    this.currentRecipes = recipes;
    
    // Add event listeners for submit, copy and download buttons
    this.resultSection.querySelectorAll('.submit-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.currentTarget.dataset.index);
        this.submitToChowdown(index);
      });
    });
    
    this.resultSection.querySelectorAll('.copy-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.currentTarget.dataset.index);
        this.copyRecipeToClipboard(index);
      });
    });
    
    this.resultSection.querySelectorAll('.download-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.currentTarget.dataset.index);
        this.downloadRecipe(index);
      });
    });

    // Add event listeners for swap photo functionality
    this.resultSection.querySelectorAll('.swap-photo-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.currentTarget.dataset.index);
        document.getElementById(`swap-image-${index}`).click();
      });
    });

    this.resultSection.querySelectorAll('.swap-image-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const index = parseInt(e.currentTarget.dataset.index);
        this.handleSwapPhoto(e.target.files[0], index);
      });
    });

    this.resultSection.querySelectorAll('.revert-photo-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.currentTarget.dataset.index);
        this.revertToOriginalPhoto(index);
      });
    });
    
    // Add event listener for download all button
    const downloadAllBtn = this.resultSection.querySelector('.download-all-btn');
    if (downloadAllBtn) {
      downloadAllBtn.addEventListener('click', () => {
        this.downloadAllRecipes();
      });
    }
    
    // Add event listeners for clickable images
    this.resultSection.querySelectorAll('.clickable-image').forEach(img => {
      img.addEventListener('click', (e) => {
        this.openModal(e.target.src, e.target.dataset.filename);
      });
    });
    
    // Add auto-resize functionality to textareas
    this.resultSection.querySelectorAll('.markdown-output.editable').forEach(textarea => {
      // Auto-resize on input
      textarea.addEventListener('input', () => {
        this.autoResizeTextarea(textarea);
      });
      
      // Initial resize
      this.autoResizeTextarea(textarea);
      
      // Update stored recipe when edited
      textarea.addEventListener('input', (e) => {
        const index = parseInt(e.target.dataset.index);
        if (this.currentRecipes[index]) {
          this.currentRecipes[index].markdown = e.target.value;
        }
      });
    });
    
    this.resultSection.classList.remove('hidden');
    this.errorSection.classList.add('hidden');
    this.featureSection.classList.add('hidden');
    this.resultSection.scrollIntoView({ behavior: 'smooth' });
    this.playSound(this.doneSoundBuffer);
  }

  autoResizeTextarea(textarea) {
    // Reset height to auto to get the correct scrollHeight
    textarea.style.height = 'auto';
    // Set height to scrollHeight to fit content
    textarea.style.height = Math.max(textarea.scrollHeight, 400) + 'px';
    this.errorSection.scrollIntoView({ behavior: 'smooth' });
  }

  displayError(message) {
    document.getElementById('errorMessage').textContent = message;
    this.errorSection.classList.remove('hidden');
    this.resultSection.classList.add('hidden');
    this.errorSection.scrollIntoView({ behavior: 'smooth' });
  }

  hideResults() {
    this.resultSection.classList.add('hidden');
    this.errorSection.classList.add('hidden');
    this.featureSection.classList.remove('hidden');
  }

  async handleSampleClick(e) {
    e.preventDefault();
    e.stopPropagation(); // Stop the click from triggering the dropzone file input

    // Resume audio context on user gesture
    if (this.audioContext && this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    // Reset any previous state
    this.hideResults();
    this.images = [];
    
    const sampleImage = {
      file: null, // No file object for samples
      base64: 'broccoli-hot-dish.jpg',
      name: 'broccoli-hot-dish.jpg'
    };
    
    this.images.push(sampleImage);
    this.updateImagePreview();
    
    // Show the generate button and start loading animation
    this.generateBtn.classList.remove('hidden');
    this.setLoadingState(true);

    // Simulate API call delay
    setTimeout(() => {
      this.setLoadingState(false);
      
      const sampleRecipe = {
        filename: "broccoli-hot-dish.md",
        title: "Broccoli Hot Dish",
        markdown: `---

layout: recipe
title: "Broccoli Hot Dish"
image: PXL_20250610_204107471.jpg

tags:
- mains
- casseroles

ingredients:
- Bag frozen broccoli
- Breasts of chicken
- 1/2 lb Velveeta cheese
- 1 can cream celery soup
- 1/2 cup mayo
- 1/2 cup sherry
- 1 can water chestnuts
- 1 can fr. fried onion rings


directions:
- In a greased pan, layer broccoli, then meat.
- Mix the soup, sherry, cheese, and mayo.
- Cook mix until cheese is melted.
- Pour on top, add water chestnuts.
- Bake at 350° until browned.
- Cook for 30 minutes, add onion rings.

---

Recipe scanned from PXL_20250610_204107471.jpg.`,
        originalImage: 'broccoli-hot-dish.jpg'
      };
      
      this.displayResults([sampleRecipe]);
    }, 4000); // Wait 4 seconds to simulate processing
  }

  async copyRecipeToClipboard(index) {
    if (!this.currentRecipes || !this.currentRecipes[index]) return;
    
    try {
      await navigator.clipboard.writeText(this.currentRecipes[index].markdown);
      this.showToast(`${this.currentRecipes[index].filename} copied to clipboard!`);
    } catch (error) {
      console.error('Failed to copy:', error);
      this.showToast('Failed to copy to clipboard', 'error');
    }
  }

  downloadRecipe(index) {
    if (!this.currentRecipes || !this.currentRecipes[index]) return;
    
    const recipe = this.currentRecipes[index];
    const blob = new Blob([recipe.markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = recipe.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    this.showToast(`${recipe.filename} downloaded!`);
  }

  // Legacy methods for backward compatibility
  async copyToClipboard() {
    if (this.currentRecipes && this.currentRecipes[0]) {
      await this.copyRecipeToClipboard(0);
    }
  }

  downloadMarkdown() {
    if (this.currentRecipes && this.currentRecipes[0]) {
      this.downloadRecipe(0);
    }
  }

  showToast(message, type = 'success') {
    this.toastMessage.innerHTML = message;
    this.toast.className = `toast ${type === 'error' ? 'error' : ''}`;
    this.toast.classList.add('show');
    
    setTimeout(() => {
      this.toast.classList.remove('show');
    }, 3000);
  }

  openModal(imageSrc, filename) {
    this.modalImage.src = imageSrc;
    this.modalCaption.textContent = filename;
    this.imageModal.classList.remove('hidden');
    
    // Force reflow then add show class for animation
    this.imageModal.offsetHeight;
    this.imageModal.classList.add('show');
  }

  closeModal() {
    this.imageModal.classList.remove('show');
    
    // Wait for animation to complete before hiding
    setTimeout(() => {
      this.imageModal.classList.add('hidden');
    }, 300);
  }

  async handleSwapPhoto(file, index) {
    if (!file || !file.type.startsWith('image/')) {
      this.showToast('Please select a valid image file', 'error');
      return;
    }

    try {
      const base64 = await this.fileToBase64(file);
      
      // Store the swapped image data
      if (!this.currentRecipes[index].swappedImage) {
        this.currentRecipes[index].swappedImage = {};
      }
      
      this.currentRecipes[index].swappedImage = {
        base64: base64,
        name: file.name,
        size: file.size,
        type: file.type
      };

      // Update the UI
      const imageElement = this.resultSection.querySelector(`.clickable-image[data-index="${index}"]`);
      if (imageElement) {
        imageElement.src = base64;
      }

      // Show the swapped indicator and hide the swap button
      const swapBtn = this.resultSection.querySelector(`.swap-photo-btn[data-index="${index}"]`);
      const indicator = this.resultSection.querySelector(`.swapped-indicator[data-index="${index}"]`);
      
      if (swapBtn) swapBtn.style.display = 'none';
      if (indicator) indicator.style.display = 'flex';

      this.showToast(`Photo swapped! Using ${file.name} (${Math.round(file.size / 1024)}KB)`);
    } catch (error) {
      console.error('Error swapping photo:', error);
      this.showToast('Error swapping photo: ' + error.message, 'error');
    }
  }

  revertToOriginalPhoto(index) {
    if (!this.currentRecipes || !this.currentRecipes[index]) return;

    const recipe = this.currentRecipes[index];
    const originalImage = this.images.find(img => img.name === recipe.originalImage);
    
    if (!originalImage) {
      this.showToast('Error: Original image not found', 'error');
      return;
    }

    // Remove swapped image data
    delete this.currentRecipes[index].swappedImage;

    // Update the UI back to original
    const imageElement = this.resultSection.querySelector(`.clickable-image[data-index="${index}"]`);
    if (imageElement) {
      imageElement.src = originalImage.base64;
    }

    // Hide the indicator and show the swap button
    const swapBtn = this.resultSection.querySelector(`.swap-photo-btn[data-index="${index}"]`);
    const indicator = this.resultSection.querySelector(`.swapped-indicator[data-index="${index}"]`);
    
    if (swapBtn) swapBtn.style.display = 'flex';
    if (indicator) indicator.style.display = 'none';

    // Clear the file input
    const fileInput = document.getElementById(`swap-image-${index}`);
    if (fileInput) fileInput.value = '';

    this.showToast('Reverted to original photo');
  }

  async submitToChowdown(index) {
    if (!this.currentRecipes || !this.currentRecipes[index]) return;
    
    const recipe = this.currentRecipes[index];
    
    // Use swapped image if available, otherwise use original
    let imageToSubmit;
    if (recipe.swappedImage) {
      imageToSubmit = recipe.swappedImage;
    } else {
      const originalImage = this.images.find(img => img.name === recipe.originalImage);
      if (!originalImage) {
        this.showToast('Error: Original image not found', 'error');
        return;
      }
      imageToSubmit = originalImage;
    }

    // Find the submit button for this recipe
    const submitBtn = this.resultSection.querySelector(`.submit-btn[data-index="${index}"]`);
    const originalText = submitBtn.innerHTML;
    
    // Show loading state
    submitBtn.disabled = true;
    submitBtn.innerHTML = `
      <svg class="spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="10"/>
      </svg>
      Submitting...
    `;

    try {
      const response = await fetch('/.netlify/functions/submit-to-chowdown', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recipe: {
            filename: recipe.filename,
            title: recipe.title,
            markdown: recipe.markdown,
          },
          imageData: {
            base64: imageToSubmit.base64,
            name: imageToSubmit.name,
          }
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Submission failed');
      }

      // Success! Update button to show success state
      submitBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
          <polyline points="22 4 12 14.01 9 11.01"/>
        </svg>
        Submitted!
      `;
      
      this.showToast(
        `Recipe submitted! <a href="${data.pullRequestUrl}" target="_blank" style="color: inherit; text-decoration: underline;">View PR #${data.pullRequestNumber}</a>`,
        'success'
      );

      // Reset button after 3 seconds
      setTimeout(() => {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
      }, 3000);

    } catch (error) {
      console.error('Error submitting to Chowdown:', error);
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalText;
      this.showToast(`Submission failed: ${error.message}`, 'error');
    }
  }

  async downloadAllRecipes() {
    if (!this.currentRecipes || this.currentRecipes.length === 0) return;
    
    let downloadCount = 0;
    const totalRecipes = this.currentRecipes.length;
    
    for (const recipe of this.currentRecipes) {
      // Add a small delay between downloads to avoid overwhelming the browser
      if (downloadCount > 0) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      const blob = new Blob([recipe.markdown], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = recipe.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      downloadCount++;
    }
    
    this.showToast(`Downloaded all ${totalRecipes} recipe files!`);
  }

  async loadAudio() {
    try {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      
      const soundUrls = {
        start: 'start.mp3',
        tick: 'tick.mp3',
        done: 'done.mp3'
      };

      const [start, tick, done] = await Promise.all([
        this.fetchAndDecodeAudio(soundUrls.start),
        this.fetchAndDecodeAudio(soundUrls.tick),
        this.fetchAndDecodeAudio(soundUrls.done)
      ]);
      
      this.startSoundBuffer = start;
      this.tickSoundBuffer = tick;
      this.doneSoundBuffer = done;

    } catch (error) {
      console.error('Error loading audio files:', error);
      // Audio will be disabled, but the app will still function.
    }
  }

  async fetchAndDecodeAudio(url) {
    if (!this.audioContext) return null;
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    return this.audioContext.decodeAudioData(arrayBuffer);
  }

  playSound(buffer) {
    if (!buffer || !this.audioContext || this.audioContext.state === 'suspended') return;
    
    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audioContext.destination);
    source.start(0);
  }

  async initializeMarquee() {
    try {
      const response = await fetch('https://chowdown.io/search.json');
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      let allRecipes = await response.json();

      // Shuffle the recipes array (Fisher-Yates shuffle)
      for (let i = allRecipes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [allRecipes[i], allRecipes[j]] = [allRecipes[j], allRecipes[i]];
      }

      const marquee = document.querySelector('.marquee');
      const marqueeContent = document.querySelector('.marquee-content');
      if (!marqueeContent || !marquee) return;

      const linksHtml = allRecipes.map(recipe => 
        `<a href="${recipe.url}" target="_blank" rel="noopener">${recipe.title}</a>`
      ).join(' &middot; ');

      // Create a temporary element to measure the width of the content
      const tempSpan = document.createElement('span');
      tempSpan.innerHTML = linksHtml;
      tempSpan.style.display = 'inline-block';
      document.body.appendChild(tempSpan);
      const contentWidth = tempSpan.offsetWidth;
      document.body.removeChild(tempSpan);

      const containerWidth = marquee.offsetWidth;
      
      // If content is not wide enough, repeat it to ensure seamlessness
      if (contentWidth > 0 && containerWidth > 0) {
        const repeatCount = Math.ceil((containerWidth * 2) / contentWidth);
        const repeatedHtml = Array(Math.max(4, repeatCount)).fill(linksHtml).join(' &middot; ');
        marqueeContent.innerHTML = `<div>${repeatedHtml}</div><div>${repeatedHtml}</div>`;
      } else {
         // Fallback to original implementation if widths are zero
        marqueeContent.innerHTML = `<div>${linksHtml}</div><div>${linksHtml}</div>`;
      }


    } catch (error) {
      console.error("Could not fetch or display marquee recipes:", error);
      const marquee = document.querySelector('.marquee');
      if (marquee) {
        marquee.style.display = 'none'; // Hide marquee on error
      }
    }
  }
}

// Initialize the app
const recipeGenerator = new RecipeGenerator();

// Make it globally available for onclick handlers
window.recipeGenerator = recipeGenerator;