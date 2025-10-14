exports.handler = async (event, context) => {
  // Set CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  // Handle preflight OPTIONS request
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers,
      body: '',
    };
  }

  // Handle GET request for testing
  if (event.httpMethod === 'GET') {
    const apiKey = process.env.OPENAI_API_KEY;
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ 
        message: 'Function is working',
        apiKeyPresent: !!apiKey,
        note: 'API key format validation disabled due to Netlify masking'
      }),
    };
  }

  // Only allow POST requests
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  try {
    console.log('Function called with method:', event.httpMethod);
    const { images } = JSON.parse(event.body);
    console.log('Images received:', images ? images.length : 'none');
    
    if (!images || !Array.isArray(images) || images.length === 0) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Images array is required' }),
      };
    }

    const apiKey = process.env.OPENAI_API_KEY;
    console.log('API key status:', apiKey ? 'present' : 'missing');
    
    if (!apiKey) {
      console.error('OpenAI API key not configured');
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: 'OpenAI API key not configured' }),
      };
    }
    
    // Note: Netlify masks API keys in logs and function environment for security
    // So we can't validate the format, but we'll proceed with the API call

    const template = `---

layout: recipe
title: "[Recipe Title]"
image: [image-filename.jpg]
imagecredit: [source if available, otherwise remove this line]

tags:
- [category1]
- [category2]

ingredients:
- [ingredient 1 with quantity]
- [ingredient 2 with quantity]
- [etc.]

directions:
- [Step 1]
- [Step 2]
- [etc.]

---

[Description of the recipe if visible on the card/image, otherwise write "Recipe scanned from [image file name]."]`;

    // Process each image separately to get individual recipes
    const recipes = [];
    
    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      
      const messages = [
        {
          role: "system",
          content: `You are a recipe extraction assistant. Analyze the provided recipe image and extract the recipe information in the exact markdown format provided. Follow these rules:
          
          1. Use the exact template format provided
          2. Extract only information that is clearly visible in the image
          3. Don't make up ingredients or steps that aren't shown
          4. If no description is visible, use "Recipe scanned from [image file name]."
          5. Use appropriate tags based on the type of recipe (e.g., appetizers, mains, desserts, sides, soups, etc.)
          6. Keep ingredient quantities and measurements as shown in the image, but convert metric to imperial if possible (with considerations for common sizes like cups, tablespoons, teaspoons, etc.)
          7. Preserve the exact markdown structure with proper spacing and formatting
          8. Create a simple, descriptive filename based on the recipe title (lowercase, hyphens instead of spaces, no special characters)
          9. **IMPORTANT**: If the recipe card includes a date or person's name, include that information in the title (e.g., "Grandma's Apple Pie (1962)" or "Mom's Chocolate Cake - Christmas 1985")
          10. **AUTHENTICITY**: Try to change the recipe text and steps as little as possible. Only fix obvious spelling errors and add minimal connecting words for clarity. Do NOT add personality, extra descriptions, or cooking tips that aren't written on the original card. Preserve the original voice and style.
          
          Return your response as a JSON object with:
          - "filename": a simple filename like "chocolate-chip-cookies.md" (based on the recipe title)
          - "title": the actual recipe title from the image (including any dates or names found)
          - "markdown": the complete markdown recipe using the template`
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Please extract the recipe from this image and format it according to the template. Return as JSON with filename, title, and markdown fields.\n\nTemplate:\n\n${template}\n\nImage file name: ${image.name}`
            },
            {
              type: "image_url",
              image_url: {
                url: image.base64.startsWith('data:') ? image.base64 : `data:image/jpeg;base64,${image.base64}`
              }
            }
          ]
        }
      ];

      console.log(`Processing image ${i + 1} of ${images.length}: ${image.name}`);
      console.log(`Image size: ${image.base64 ? Math.round(image.base64.length / 1024) : 'unknown'} KB`);
      console.log('Using model: gpt-4o-mini');
      
      // Check if image is too large (OpenAI has limits)
      if (image.base64 && image.base64.length > 20 * 1024 * 1024) { // 20MB limit
        throw new Error(`Image ${image.name} is too large (${Math.round(image.base64.length / 1024 / 1024)}MB). Please use a smaller image.`);
      }
      
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: messages,
          max_tokens: 1500,
          temperature: 0.3,
          response_format: { type: "json_object" }
        })
      });
      
      console.log('OpenAI API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('OpenAI API Error:', {
          status: response.status,
          statusText: response.statusText,
          error: errorData,
          imageSize: image.base64 ? image.base64.length : 'unknown'
        });
        throw new Error(errorData.error?.message || `API request failed: ${response.status}`);
      }

      const data = await response.json();
      
      if (!data.choices || !data.choices[0] || !data.choices[0].message || !data.choices[0].message.content) {
        throw new Error('AI doesn\'t think there\'s a recipe in this image. Try again?');
      }
      
      let recipeData;
      try {
        recipeData = JSON.parse(data.choices[0].message.content);
      } catch (parseError) {
        throw new Error(`Failed to parse OpenAI response as JSON: ${parseError.message}`);
      }
      
      // Clean up the markdown to fix YAML formatting issues
      // Remove leading spaces from YAML frontmatter keys
      let cleanedMarkdown = recipeData.markdown;
      if (cleanedMarkdown) {
        // Fix lines that start with spaces before key YAML fields
        cleanedMarkdown = cleanedMarkdown.replace(/^\s+(tags|ingredients|directions|image|title|layout|imagecredit):/gm, '$1:');
      }
      
      recipes.push({
        filename: recipeData.filename || `recipe-${i + 1}.md`,
        title: recipeData.title || `Recipe ${i + 1}`,
        markdown: cleanedMarkdown,
        originalImage: image.name
      });
    }
    
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ 
        recipes: recipes
      }),
    };

  } catch (error) {
    console.error('Error:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ 
        error: error.message || 'Internal server error' 
      }),
    };
  }
}; 