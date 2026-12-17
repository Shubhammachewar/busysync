const express = require('express');
const router = express.Router();
const googleContactsService = require('../services/googleContactsService');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// 1. Get Status & Configuration
router.get('/status', (req, res) => {
  try {
    const status = googleContactsService.getStatus();
    res.json({ success: true, ...status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Save Configuration (Prefix, Suffix, Client ID, Secrets, Auto-Sync)
router.post('/config', (req, res) => {
  try {
    const {
      clientId,
      clientSecret,
      namePrefix,
      nameSuffix,
      autoSyncOnBusySync,
      enabled,
      includeAadhar,
      includeDob,
      includeAnniversary,
      includeTownInName,
      townSeparator,
      includeBillingCustomers,
      contactLabel
    } = req.body;

    const updated = googleContactsService.saveConfig({
      ...(clientId !== undefined ? { clientId: String(clientId).trim() } : {}),
      ...(clientSecret !== undefined ? { clientSecret: String(clientSecret).trim() } : {}),
      ...(namePrefix !== undefined ? { namePrefix: String(namePrefix) } : {}),
      ...(nameSuffix !== undefined ? { nameSuffix: String(nameSuffix) } : {}),
      ...(contactLabel !== undefined ? { contactLabel: String(contactLabel).trim() } : {}),
      ...(autoSyncOnBusySync !== undefined ? { autoSyncOnBusySync: Boolean(autoSyncOnBusySync) } : {}),
      ...(enabled !== undefined ? { enabled: Boolean(enabled) } : {}),
      ...(includeAadhar !== undefined ? { includeAadhar: Boolean(includeAadhar) } : {}),
      ...(includeDob !== undefined ? { includeDob: Boolean(includeDob) } : {}),
      ...(includeAnniversary !== undefined ? { includeAnniversary: Boolean(includeAnniversary) } : {}),
      ...(includeTownInName !== undefined ? { includeTownInName: Boolean(includeTownInName) } : {}),
      ...(townSeparator !== undefined ? { townSeparator: String(townSeparator) } : {}),
      ...(includeBillingCustomers !== undefined ? { includeBillingCustomers: Boolean(includeBillingCustomers) } : {})
    });

    res.json({ success: true, config: googleContactsService.getStatus() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Get OAuth 2.0 Authorization Consent URL
router.get('/auth-url', (req, res) => {
  try {
    const redirectUri = req.query.redirectUri || `${req.protocol}://${req.get('host')}/api/crm/google-contacts/oauth-callback-popup`;
    const url = googleContactsService.getAuthUrl(redirectUri);
    res.json({ success: true, url, redirectUri });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 4. OAuth Callback Exchange Endpoint
router.post('/oauth-callback', async (req, res) => {
  try {
    const { code, redirectUri } = req.body;
    if (!code) {
      return res.status(400).json({ success: false, error: 'Authorization code is required.' });
    }
    const result = await googleContactsService.handleCallback(code, redirectUri);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4b. Popup Callback HTML Receiver (for easy 1-click Google OAuth login popup)
router.get('/oauth-callback-popup', async (req, res) => {
  const { code, error } = req.query;
  const redirectUri = `${req.protocol}://${req.get('host')}/api/crm/google-contacts/oauth-callback-popup`;
  
  if (error) {
    return res.send(`
      <!DOCTYPE html>
      <html>
        <head><title>Google Contacts Authorization Error</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:50px;background:#0f172a;color:#f87171;">
          <h2 style="color:#ef4444;">Authorization Failed</h2>
          <p>${error}</p>
          <button onclick="window.close()" style="margin-top:20px;padding:10px 20px;background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:8px;cursor:pointer;">Close Window</button>
        </body>
      </html>
    `);
  }

  if (!code) {
    return res.send(`
      <!DOCTYPE html>
      <html>
        <head><title>Google Contacts Authorization</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:50px;background:#0f172a;color:#f8fafc;">
          <h2>No Authorization Code Received</h2>
          <button onclick="window.close()" style="margin-top:20px;padding:10px 20px;background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:8px;cursor:pointer;">Close Window</button>
        </body>
      </html>
    `);
  }

  try {
    const result = await googleContactsService.handleCallback(code, redirectUri);
    const email = result.email || 'Google Account';
    res.send(`
      <!DOCTYPE html>
      <html>
        <head><title>Google Contacts Authorized</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:50px;background:#0f172a;color:#f8fafc;">
          <div style="display:inline-block;width:60px;height:60px;line-height:60px;border-radius:50%;background:rgba(16,185,129,0.2);color:#34d399;font-size:32px;margin-bottom:15px;">✔</div>
          <h2 style="color:#34d399;margin-bottom:8px;">Connected Successfully!</h2>
          <p style="color:#94a3b8;font-size:15px;">Authenticated as <b>${email}</b></p>
          <p style="color:#64748b;font-size:13px;margin-top:20px;">Redirecting back to BusySync app...</p>
          <a href="http://${req.hostname}:5173/" style="display:inline-block;margin-top:15px;padding:9px 20px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:13px;">Open BusySync App</a>
          <script>
            try {
              localStorage.setItem('google_contacts_auth_done', '${Date.now()}');
              if (window.opener && !window.opener.closed) {
                window.opener.postMessage({ type: 'GOOGLE_AUTH_DONE', email: '${email}' }, '*');
                setTimeout(() => {
                  try { window.close(); } catch(e) {}
                }, 1200);
              } else {
                setTimeout(() => {
                  window.location.href = 'http://' + window.location.hostname + ':5173/';
                }, 1200);
              }
            } catch(e) {
              setTimeout(() => {
                window.location.href = 'http://' + window.location.hostname + ':5173/';
              }, 1800);
            }
          </script>
        </body>
      </html>
    `);
  } catch (err) {
    res.send(`
      <!DOCTYPE html>
      <html>
        <head><title>Google Contacts Authorization Error</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:50px;background:#0f172a;color:#f87171;">
          <h2 style="color:#ef4444;">Token Exchange Failed</h2>
          <p style="color:#fca5a5;">${err.message}</p>
          <button onclick="window.close()" style="margin-top:20px;padding:10px 20px;background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:8px;cursor:pointer;">Close Window</button>
        </body>
      </html>
    `);
  }
});

// 5. Disconnect Google Account
router.post('/disconnect', (req, res) => {
  try {
    googleContactsService.disconnect();
    res.json({ success: true, message: 'Google Account disconnected successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Check If Contact Already Exists in Google Contacts
router.post('/check', async (req, res) => {
  try {
    const { mobileNo, name } = req.body;
    const result = await googleContactsService.checkContactExists(mobileNo, name);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Sync or Update Single Customer Directly
router.post('/sync-single', async (req, res) => {
  try {
    const { masterCode, mobileNo, name, address, aadharNo, dob, anniversary, companyId } = req.body;

    const result = await googleContactsService.syncOrUpdateSingleAccount(prisma, masterCode, {
      masterCode: masterCode || '',
      name: name || '',
      partyName: name || '',
      mobileNo: mobileNo || '',
      address: address || '',
      aadharNo: aadharNo || '',
      dob: dob || '',
      anniversary: anniversary || '',
      companyId: await resolvePrimaryCompanyCode(prisma, companyId)
    });

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Run Full Deduplication & Batch Sync — streams progress via SSE
router.post('/sync-all', async (req, res) => {
  // Set up Server-Sent Events headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable Nginx buffering if present
  res.flushHeaders();

  const send = (data) => {
    try {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
      if (typeof res.flush === 'function') res.flush(); // For compression middleware
    } catch  {}
  };

  // Heartbeat to keep connection alive during slow fetches
  const heartbeat = setInterval(() => {
    try { res.write(': heartbeat\n\n'); } catch  {}
  }, 5000);

  // Send immediate status upon connection
  send({ type: 'status', message: 'Connected. Preparing Google Contacts sync...' });

  try {
    const stats = await googleContactsService.syncAllAccounts(prisma, req.body, send);
    send({ type: 'done', stats });
  } catch (err) {
    send({ type: 'error', error: err.message });
  } finally {
    clearInterval(heartbeat);
    res.end();
  }
});

// 9. Download full Google Contacts CSV file
router.get('/export-csv', async (req, res) => {
  try {
    const csvData = await googleContactsService.exportGoogleContactsCsv(prisma, req.query);
    const dateStr = new Date().toISOString().split('T')[0];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="google_contacts_import_${dateStr}.csv"`);
    res.send(csvData);
  } catch (err) {
    console.error('Error generating Google Contacts CSV:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
