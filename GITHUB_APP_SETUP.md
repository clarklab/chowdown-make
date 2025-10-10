# GitHub App Setup Instructions

This guide will walk you through setting up a GitHub App to enable the "Submit to Chowdown" feature.

## Step 1: Create a GitHub App

1. Go to your GitHub organization settings: https://github.com/organizations/clarklab/settings/apps
2. Click "New GitHub App"
3. Fill in the following details:

### Basic Information
- **GitHub App name**: `Chowdown Recipe Submitter` (or any name you prefer)
- **Homepage URL**: `https://make.chowdown.io`
- **Webhook**: Uncheck "Active" (we don't need webhooks)

### Permissions
Under "Repository permissions", set:
- **Contents**: Read & Write (to create branches and files)
- **Pull requests**: Read & Write (to create pull requests)
- **Metadata**: Read-only (automatically selected)

### Where can this GitHub App be installed?
- Select "Only on this account" (clarklab organization)

4. Click "Create GitHub App"

## Step 2: Generate Private Key

1. After creating the app, scroll down to "Private keys"
2. Click "Generate a private key"
3. A `.pem` file will be downloaded - **keep this secure!**
4. Open the file in a text editor and copy the entire contents (including `-----BEGIN RSA PRIVATE KEY-----` and `-----END RSA PRIVATE KEY-----`)

## Step 3: Install the App on the Repository

1. In your GitHub App settings, click "Install App" in the left sidebar
2. Click "Install" next to your organization (clarklab)
3. Select "Only select repositories"
4. Choose the `chowdown` repository
5. Click "Install"
6. After installation, you'll be redirected to a URL that looks like: `https://github.com/organizations/clarklab/settings/installations/XXXXXXXX`
7. The number at the end (`XXXXXXXX`) is your **Installation ID** - save this!

## Step 4: Get Your App ID

1. Go back to your GitHub App settings page
2. Near the top, you'll see "App ID: XXXXXX"
3. Copy this number - this is your **App ID**

## Step 5: Add Environment Variables to Netlify

1. Go to your Netlify site dashboard
2. Navigate to "Site settings" → "Environment variables"
3. Add the following three environment variables:

### GITHUB_APP_ID
- Value: The App ID from Step 4 (e.g., `123456`)

### GITHUB_INSTALLATION_ID
- Value: The Installation ID from Step 3 (e.g., `12345678`)

### GITHUB_PRIVATE_KEY
- Value: The entire contents of the private key file from Step 2
- **Important**: Paste the entire key including the header and footer lines
- **Critical Format Issue**: The key must be pasted as a multi-line string in Netlify
  
**How to paste in Netlify:**
1. When adding the environment variable in Netlify, click in the value field
2. Paste the ENTIRE key including `-----BEGIN RSA PRIVATE KEY-----` and `-----END RSA PRIVATE KEY-----`
3. The key should appear as multiple lines in the Netlify interface
4. If Netlify converts newlines to `\n`, that's okay - the code handles both formats

- Example format (how it should look in your .pem file):
```
-----BEGIN RSA PRIVATE KEY-----
MIIEpAIBAAKCAQEA...
(multiple lines - could be 20-30 lines)
...
-----END RSA PRIVATE KEY-----
```

**Troubleshooting:**
- If you get "secretOrPrivateKey must be an asymmetric key" error, the key format is wrong
- Make sure you copied the ENTIRE key including the BEGIN and END lines
- Don't add any extra spaces or characters
- The key should be exactly as GitHub generated it

4. Click "Save" for each variable

## Step 6: Deploy

1. Commit and push your changes to GitHub
2. Netlify will automatically deploy the new version
3. Once deployed, test the "Submit to Chowdown" button!

## Testing

1. Generate a recipe using the tool
2. Click "Submit to Chowdown" on a recipe card
3. You should see a success message with a link to the pull request
4. Check the pull request in the Chowdown repository to verify:
   - Recipe markdown is in `_recipes/` folder
   - Image is in `images/` folder
   - PR description credits make.chowdown.io

## Troubleshooting

### "GitHub App not configured" error
- Check that all three environment variables are set correctly in Netlify
- Verify there are no extra spaces or newlines in the variable values
- Redeploy your site after adding environment variables

### "Permission denied" error
- Verify the GitHub App has the correct permissions (Contents & Pull requests: Read & Write)
- Make sure the app is installed on the `chowdown` repository

### "Repository not found" error
- Confirm the app is installed on the clarklab/chowdown repository
- Check that the Installation ID is correct

### Authentication issues
- Verify the private key is copied completely with no modifications
- Check that newlines in the key are preserved (may need to use `\\n` in Netlify)

## Security Notes

- The private key should be kept secret and never committed to the repository
- The GitHub App only has access to the repositories you specifically install it on
- You can revoke access at any time from the GitHub App settings
- Pull requests still require manual review before merging

