const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const API_KEY_FILE = path.join(__dirname, '../../busyApiKey.json');

const getApiKey = () => {
  try {
    if (fs.existsSync(API_KEY_FILE)) {
      const data = fs.readFileSync(API_KEY_FILE, 'utf8');
      const parsed = JSON.parse(data);
      if (parsed.apiKey) {
        return parsed.apiKey;
      }
    }
  } catch (error) {
    console.error('Error reading API key file:', error);
  }
  return generateApiKey();
};

const generateApiKey = () => {
  try {
    const newKey = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(API_KEY_FILE, JSON.stringify({ apiKey: newKey }, null, 2), 'utf8');
    return newKey;
  } catch (error) {
    console.error('Error writing API key file:', error);
    return null;
  }
};

module.exports = {
  getApiKey,
  generateApiKey
};
