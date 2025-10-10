exports.handler = async (event, context) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    const apiKey = process.env.OPENAI_API_KEY;
    console.log('API key status:', apiKey ? `present (${apiKey.substring(0, 7)}...)` : 'missing');
    
    if (!apiKey) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: 'OpenAI API key not configured' }),
      };
    }
    
    if (!apiKey.startsWith('sk-')) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: 'OpenAI API key format appears invalid' }),
      };
    }

    // Test a simple text-only API call first
    console.log('Testing simple text API call...');
    
    const textResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'Say "Hello World"' }],
        max_tokens: 10
      })
    });

    console.log('Text API response status:', textResponse.status);

    if (!textResponse.ok) {
      const textError = await textResponse.json().catch(() => ({}));
      console.error('Text API Error:', textError);
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ 
          error: `Text API test failed: ${textError.error?.message || textResponse.status}`,
          details: textError
        }),
      };
    }

    const textData = await textResponse.json();
    console.log('Text API test successful');

    // Now test models endpoint
    console.log('Testing models endpoint...');
    
    const response = await fetch('https://api.openai.com/v1/models', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`
      }
    });

    console.log('OpenAI API response status:', response.status);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('OpenAI API Error:', errorData);
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ 
          error: `OpenAI API test failed: ${errorData.error?.message || response.status}` 
        }),
      };
    }

    const data = await response.json();
    console.log('API test successful, available models:', data.data?.length || 0);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ 
        success: true,
        message: 'API key is working',
        modelCount: data.data?.length || 0
      }),
    };

  } catch (error) {
    console.error('Test function error:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ 
        error: `Test failed: ${error.message}`,
        stack: error.stack
      }),
    };
  }
};
