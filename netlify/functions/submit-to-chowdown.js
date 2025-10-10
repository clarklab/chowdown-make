const { Octokit } = require('@octokit/rest');
const { createAppAuth } = require('@octokit/auth-app');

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

  // Only allow POST requests
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  try {
    const { recipe, imageData } = JSON.parse(event.body);
    
    if (!recipe || !recipe.markdown || !recipe.filename) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Recipe data is required (markdown and filename)' }),
      };
    }

    if (!imageData || !imageData.base64 || !imageData.name) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Image data is required (base64 and name)' }),
      };
    }

    // GitHub App credentials
    const appId = process.env.GITHUB_APP_ID;
    let privateKey = process.env.GITHUB_PRIVATE_KEY;
    const installationId = process.env.GITHUB_INSTALLATION_ID;

    if (!appId || !privateKey || !installationId) {
      console.error('Missing GitHub App credentials');
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: 'GitHub App not configured. Please contact the administrator.' }),
      };
    }

    console.log('Authenticating with GitHub App...');

    // Process the private key - handle different formats
    // Log key info for debugging (first/last chars only for security)
    console.log('Private key length:', privateKey.length);
    console.log('Private key starts with:', privateKey.substring(0, 30));
    console.log('Private key ends with:', privateKey.substring(privateKey.length - 30));
    console.log('Contains actual newlines:', privateKey.includes('\n'));
    console.log('Contains literal \\n:', privateKey.includes('\\n'));
    
    // Netlify may store it with literal \n or actual newlines
    if (privateKey.includes('\\n')) {
      console.log('Converting literal \\n to actual newlines');
      privateKey = privateKey.replace(/\\n/g, '\n');
    }
    
    // Also try handling if it's URL encoded
    if (privateKey.includes('%0A')) {
      console.log('Converting URL-encoded newlines');
      privateKey = decodeURIComponent(privateKey);
    }
    
    // If still no newlines, Netlify stored it as one line with spaces
    // We need to reconstruct the proper format
    if (!privateKey.includes('\n')) {
      console.log('No newlines detected - reconstructing key format');
      
      // RSA keys should be split into 64-character lines
      // First, extract the parts
      const beginMarker = '-----BEGIN PRIVATE KEY-----';
      const endMarker = '-----END PRIVATE KEY-----';
      
      // Remove the markers and spaces
      let keyContent = privateKey
        .replace(beginMarker, '')
        .replace(endMarker, '')
        .replace(/\s+/g, ''); // Remove all whitespace
      
      // Split into 64-character lines
      const lines = [];
      for (let i = 0; i < keyContent.length; i += 64) {
        lines.push(keyContent.substring(i, i + 64));
      }
      
      // Reconstruct the key with proper formatting
      privateKey = `${beginMarker}\n${lines.join('\n')}\n${endMarker}`;
      console.log('Reconstructed key format');
    }
    
    // Ensure the key has proper formatting
    if (!privateKey.includes('-----BEGIN')) {
      console.error('Private key format is invalid - missing BEGIN marker');
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: 'GitHub App private key is malformed. Please check the environment variable.' }),
      };
    }

    console.log('Private key format validated');
    console.log('After processing - contains newlines:', privateKey.includes('\n'));

    // Authenticate as GitHub App
    const octokit = new Octokit({
      authStrategy: createAppAuth,
      auth: {
        appId: appId,
        privateKey: privateKey,
        installationId: installationId,
      },
    });

    const owner = 'clarklab';
    const repo = 'chowdown';
    const branch = 'gh-pages'; // Chowdown uses gh-pages branch

    console.log(`Creating submission for recipe: ${recipe.filename}`);

    // Get the default branch reference
    const { data: refData } = await octokit.git.getRef({
      owner,
      repo,
      ref: `heads/${branch}`,
    });

    const baseSha = refData.object.sha;
    console.log(`Base branch SHA: ${baseSha}`);

    // Create a unique branch name for this PR
    const timestamp = Date.now();
    const branchName = `recipe-submission-${recipe.filename.replace('.md', '')}-${timestamp}`;

    // Create new branch
    await octokit.git.createRef({
      owner,
      repo,
      ref: `refs/heads/${branchName}`,
      sha: baseSha,
    });

    console.log(`Created branch: ${branchName}`);

    // Prepare image filename (remove extension from recipe filename and add image extension)
    const recipeNameWithoutExt = recipe.filename.replace('.md', '');
    const imageExtension = imageData.name.split('.').pop();
    const imageFilename = `${recipeNameWithoutExt}.${imageExtension}`;

    // Update recipe markdown to reference the correct image filename
    let updatedMarkdown = recipe.markdown;
    const imageLineMatch = updatedMarkdown.match(/^image:\s*(.+)$/m);
    if (imageLineMatch) {
      updatedMarkdown = updatedMarkdown.replace(
        /^image:\s*(.+)$/m,
        `image: ${imageFilename}`
      );
    }

    // Extract base64 data (remove data URL prefix if present)
    let base64Content = imageData.base64;
    
    console.log('Image data type:', typeof base64Content);
    console.log('Image data length:', base64Content ? base64Content.length : 'null');
    console.log('Image data starts with:', base64Content ? base64Content.substring(0, 50) : 'null');
    
    if (base64Content.includes(',')) {
      console.log('Removing data URL prefix');
      base64Content = base64Content.split(',')[1];
    }
    
    // Validate base64 content
    if (!base64Content || base64Content.length < 100) {
      throw new Error(`Invalid base64 image data: length ${base64Content ? base64Content.length : 0}`);
    }
    
    console.log('Base64 content length after processing:', base64Content.length);
    console.log('Base64 content starts with:', base64Content.substring(0, 50));

    // Upload image to /images/ folder
    console.log(`Uploading image: images/${imageFilename}`);
    await octokit.repos.createOrUpdateFileContents({
      owner,
      repo,
      path: `images/${imageFilename}`,
      message: `Add image for ${recipe.title || recipeNameWithoutExt}`,
      content: base64Content,
      branch: branchName,
    });

    // Upload recipe markdown to /_recipes/ folder
    console.log(`Uploading recipe: _recipes/${recipe.filename}`);
    await octokit.repos.createOrUpdateFileContents({
      owner,
      repo,
      path: `_recipes/${recipe.filename}`,
      message: `Add recipe: ${recipe.title || recipeNameWithoutExt}`,
      content: Buffer.from(updatedMarkdown).toString('base64'),
      branch: branchName,
    });

    // Create pull request
    const prTitle = `New Recipe: ${recipe.title || recipeNameWithoutExt}`;
    const prBody = `## New Recipe Submission

**Recipe:** ${recipe.title || recipeNameWithoutExt}
**Submitted by:** [make.chowdown.io](https://make.chowdown.io)

This recipe was automatically generated and submitted from the Recipe Card Converter tool.

### Files Added:
- \`_recipes/${recipe.filename}\`
- \`images/${imageFilename}\`

Please review the recipe content and image before merging.`;

    console.log('Creating pull request...');
    const { data: prData } = await octokit.pulls.create({
      owner,
      repo,
      title: prTitle,
      head: branchName,
      base: branch,
      body: prBody,
    });

    console.log(`Pull request created: ${prData.html_url}`);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        message: 'Recipe submitted successfully!',
        pullRequestUrl: prData.html_url,
        pullRequestNumber: prData.number,
      }),
    };

  } catch (error) {
    console.error('Error submitting recipe:', error);
    
    // Provide more specific error messages
    let errorMessage = 'Failed to submit recipe';
    if (error.status === 401) {
      errorMessage = 'GitHub authentication failed. Please contact the administrator.';
    } else if (error.status === 403) {
      errorMessage = 'Permission denied. The GitHub App may not have the required permissions.';
    } else if (error.status === 404) {
      errorMessage = 'Repository not found or GitHub App not installed.';
    } else if (error.message) {
      errorMessage = error.message;
    }

    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: errorMessage,
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      }),
    };
  }
};

