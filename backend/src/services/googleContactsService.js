const fs = require('fs');
const path = require('path');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

class GoogleContactsService {
  constructor() {
    this.configPath = path.join(__dirname, '..', '..', 'data', 'google_contacts_settings.json');
    this.cacheExistingIndex = null;
    this.cacheExpiry = 0;
  }

  _ensureDataDir() {
    const dir = path.dirname(this.configPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  getConfig() {
    this._ensureDataDir();
    if (!fs.existsSync(this.configPath)) {
      const defaultCfg = {
        enabled: false,
        autoSyncOnBusySync: false,
        clientId: '',
        clientSecret: '',
        refreshToken: '',
        accessToken: '',
        tokenExpiry: null,
        userEmail: '',
        namePrefix: '',
        nameSuffix: '',
        contactLabel: '',
        includeTownInName: false,
        townSeparator: ', ',
        includeBillingCustomers: true,
        includeAadhar: true,
        includeDob: true,
        includeAnniversary: true,
        lastSyncAt: null,
        lastSyncStats: { total: 0, created: 0, existing: 0, failed: 0 }
      };
      fs.writeFileSync(this.configPath, JSON.stringify(defaultCfg, null, 2), 'utf8');
      return defaultCfg;
    }
    try {
      const data = fs.readFileSync(this.configPath, 'utf8');
      return JSON.parse(data);
    } catch  {
      return {};
    }
  }

  saveConfig(newConfig) {
    this._ensureDataDir();
    const current = this.getConfig();
    const updated = { ...current, ...newConfig };
    fs.writeFileSync(this.configPath, JSON.stringify(updated, null, 2), 'utf8');
    return updated;
  }

  getStatus() {
    const cfg = this.getConfig();
    const isConnected = Boolean(cfg.refreshToken && (cfg.accessToken || cfg.clientSecret));
    return {
      connected: isConnected,
      userEmail: cfg.userEmail || (isConnected ? 'Google Account Connected' : ''),
      enabled: Boolean(cfg.enabled),
      autoSyncOnBusySync: Boolean(cfg.autoSyncOnBusySync),
      hasCredentials: Boolean(cfg.clientId && cfg.clientSecret),
      clientId: cfg.clientId ? `${cfg.clientId.slice(0, 15)}...` : '',
      namePrefix: cfg.namePrefix || '',
      nameSuffix: cfg.nameSuffix || '',
      contactLabel: cfg.contactLabel || '',
      includeTownInName: Boolean(cfg.includeTownInName),
      townSeparator: cfg.townSeparator || ', ',
      includeBillingCustomers: cfg.includeBillingCustomers !== false,
      includeAadhar: cfg.includeAadhar !== false,
      includeDob: cfg.includeDob !== false,
      includeAnniversary: cfg.includeAnniversary !== false,
      lastSyncAt: cfg.lastSyncAt,
      lastSyncStats: cfg.lastSyncStats || { total: 0, created: 0, existing: 0, failed: 0 }
    };
  }

  getAuthUrl(redirectUri) {
    const cfg = this.getConfig();
    if (!cfg.clientId) {
      throw new Error('Google OAuth Client ID is not configured. Please save your Client ID & Secret first.');
    }
    const rootUrl = 'https://accounts.google.com/o/oauth2/v2/auth';
    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/contacts https://www.googleapis.com/auth/userinfo.email',
      access_type: 'offline',
      prompt: 'consent'
    });
    return `${rootUrl}?${params.toString()}`;
  }

  async handleCallback(code, redirectUri) {
    const cfg = this.getConfig();
    if (!cfg.clientId || !cfg.clientSecret) {
      throw new Error('Missing Google Client ID or Client Secret.');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok) {
      throw new Error(tokenData.error_description || tokenData.error || 'Failed to exchange authorization code.');
    }

    let userEmail = '';
    try {
      const infoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });
      if (infoRes.ok) {
        const info = await infoRes.json();
        userEmail = info.email || '';
      }
    } catch  {}

    const expiryTime = Date.now() + (tokenData.expires_in || 3600) * 1000;

    this.saveConfig({
      enabled: true,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || cfg.refreshToken,
      tokenExpiry: new Date(expiryTime).toISOString(),
      userEmail: userEmail || cfg.userEmail
    });

    return { success: true, email: userEmail };
  }

  async getValidAccessToken() {
    const cfg = this.getConfig();
    if (!cfg.refreshToken) {
      throw new Error('Google Account is not connected. Please authenticate first.');
    }

    const expiry = cfg.tokenExpiry ? new Date(cfg.tokenExpiry).getTime() : 0;
    const now = Date.now();

    // If access token is valid for at least 2 more minutes, reuse it
    if (cfg.accessToken && expiry - now > 120000) {
      return cfg.accessToken;
    }

    if (!cfg.clientId || !cfg.clientSecret) {
      throw new Error('Google Client ID / Client Secret required to refresh access token.');
    }

    const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        refresh_token: cfg.refreshToken,
        grant_type: 'refresh_token'
      })
    });

    const refreshData = await refreshRes.json();
    if (!refreshRes.ok) {
      throw new Error(refreshData.error_description || 'Failed to refresh Google access token.');
    }

    const newExpiry = Date.now() + (refreshData.expires_in || 3600) * 1000;
    this.saveConfig({
      accessToken: refreshData.access_token,
      tokenExpiry: new Date(newExpiry).toISOString()
    });

    return refreshData.access_token;
  }

  disconnect() {
    this.cacheExistingIndex = null;
    return this.saveConfig({
      accessToken: '',
      refreshToken: '',
      tokenExpiry: null,
      userEmail: '',
      enabled: false
    });
  }

  /**
   * Normalizes mobile numbers to 10-digit format for robust deduplication comparison
   */
  normalizePhoneNumber(phoneStr) {
    if (!phoneStr) return '';
    const clean = String(phoneStr).replace(/[^0-9]/g, '');
    if (clean.length === 10) return clean;
    if (clean.length > 10 && clean.startsWith('91')) return clean.slice(2);
    if (clean.length > 10 && clean.startsWith('0')) return clean.slice(1);
    return clean;
  }

  /**
   * Formats contact name with configurable prefix, suffix, and optional town appended.
   * Supports dynamic tags: {companyCode}, {group}, {masterCode}, {village}, {town}
   */
  formatContactName(account, config = null) {
    const cfg = config || this.getConfig();
    let prefix = (cfg.namePrefix || '').trim();
    let suffix = (cfg.nameSuffix || '').trim();
    const rawName = (account.partyName || account.name || '').trim();

    if (!rawName) return 'Unnamed Contact';

    // Resolve the town/village value from address
    const townValue = (account.address || account.town || '').split(',')[0].trim();

    const replacements = {
      '{companyCode}': account.companyId || account.companyCode || '',
      '{group}': account.parentGrp || '',
      '{masterCode}': account.masterCode || '',
      '{village}': townValue,
      '{town}': townValue
    };

    for (const [tag, val] of Object.entries(replacements)) {
      if (prefix.includes(tag)) prefix = prefix.replaceAll(tag, val);
      if (suffix.includes(tag)) suffix = suffix.replaceAll(tag, val);
    }

    // Build core name, optionally appending town directly after the raw name
    let fullName = rawName;
    if (cfg.includeTownInName && townValue) {
      const sep = cfg.townSeparator !== undefined ? cfg.townSeparator : ', ';
      fullName = `${fullName}${sep}${townValue}`;
    }

    if (prefix) fullName = `${prefix} ${fullName}`.trim();
    if (suffix) fullName = `${fullName} ${suffix}`.trim();

    return fullName;
  }

  /**
   * Parses common Indian date formats (DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD) into Google Contact Date object
   */
  parseDateParts(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const clean = dateStr.trim();
    if (!clean) return null;

    let day, month, year;

    if (clean.includes('/')) {
      const parts = clean.split('/');
      if (parts.length === 3) {
        day = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10);
        year = parseInt(parts[2], 10);
      }
    } else if (clean.includes('-')) {
      const parts = clean.split('-');
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          year = parseInt(parts[0], 10);
          month = parseInt(parts[1], 10);
          day = parseInt(parts[2], 10);
        } else {
          day = parseInt(parts[0], 10);
          month = parseInt(parts[1], 10);
          year = parseInt(parts[2], 10);
        }
      }
    }

    if (day && month && day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return {
        day,
        month,
        year: year && year > 1900 ? year : undefined,
        formatted: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}${year ? '/' + year : ''}`
      };
    }

    return null;
  }

  /**
   * Retrieves or creates a Google Contacts contactGroup (label) by name
   */
  async getOrCreateContactGroup(labelName, explicitToken = null) {
    if (!labelName || !labelName.trim()) return null;
    const cleanLabel = labelName.trim();
    if (!this._labelGroupCache) this._labelGroupCache = {};
    if (this._labelGroupCache[cleanLabel.toLowerCase()]) {
      return this._labelGroupCache[cleanLabel.toLowerCase()];
    }

    const token = explicitToken || (await this.getValidAccessToken());
    try {
      // 1. Check existing contact groups
      const listRes = await this.fetchWithRetry('https://people.googleapis.com/v1/contactGroups?pageSize=1000', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (listRes.ok) {
        const listData = await listRes.json();
        const existing = (listData.contactGroups || []).find(
          g => (g.name || g.formattedName || '').trim().toLowerCase() === cleanLabel.toLowerCase()
        );
        if (existing && existing.resourceName) {
          this._labelGroupCache[cleanLabel.toLowerCase()] = existing.resourceName;
          return existing.resourceName;
        }
      }

      // 2. Create contact group if it does not exist
      const createRes = await this.fetchWithRetry('https://people.googleapis.com/v1/contactGroups', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contactGroup: { name: cleanLabel }
        })
      });
      if (createRes.ok) {
        const createData = await createRes.json();
        if (createData.resourceName) {
          this._labelGroupCache[cleanLabel.toLowerCase()] = createData.resourceName;
          return createData.resourceName;
        }
      }
    } catch (e) {
      console.warn('[GoogleContacts] Failed to find or create contact group label:', e.message);
    }
    return null;
  }

  /**
   * Extracts parsed metadata from a Google Contact Person object
   */
  extractPersonData(person) {
    if (!person) return {};
    let birthDate = null;
    let anniversary = null;
    let aadharNo = null;
    let label = null;

    // 1. Birthday
    if (person.birthdays && person.birthdays.length > 0) {
      const b = person.birthdays[0].date;
      if (b && b.day && b.month) {
        birthDate = `${String(b.day).padStart(2, '0')}/${String(b.month).padStart(2, '0')}${b.year ? '/' + b.year : ''}`;
      }
    }

    // 2. Anniversary event
    if (person.events && person.events.length > 0) {
      const annEvent = person.events.find(e => e.type === 'anniversary' || (e.formattedType || '').toLowerCase() === 'anniversary');
      if (annEvent && annEvent.date && annEvent.date.day && annEvent.date.month) {
        const a = annEvent.date;
        anniversary = `${String(a.day).padStart(2, '0')}/${String(a.month).padStart(2, '0')}${a.year ? '/' + a.year : ''}`;
      }
    }

    // 3. User Defined fields (fallback for Aadhar, Birthday, Anniversary, Label)
    if (person.userDefined && person.userDefined.length > 0) {
      for (const u of person.userDefined) {
        const k = (u.key || '').trim().toLowerCase();
        if (k === 'aadhar no' || k === 'aadhar' || k === 'aadhaar') aadharNo = u.value;
        if (!birthDate && (k === 'birth date' || k === 'dob' || k === 'birthday')) birthDate = u.value;
        if (!anniversary && (k === 'anniversary' || k === 'wedding anniversary')) anniversary = u.value;
        if (k === 'label') label = u.value;
      }
    }

    const displayName = person.names?.[0]?.displayName || person.names?.[0]?.givenName || '';

    return {
      birthDate,
      anniversary,
      aadharNo,
      label,
      displayName
    };
  }

  /**
   * Resilient HTTP fetch wrapper with automatic rate-limit throttling and exponential backoff.
   * Automatically handles HTTP 429 ("Quota exceeded / Too Many Requests") and HTTP 503.
   */
  async fetchWithRetry(url, options = {}, maxRetries = 3) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const res = await fetch(url, options);
      if (res.status === 429 || res.status === 503) {
        if (attempt === maxRetries) {
          return res;
        }
        const retryAfterSec = parseInt(res.headers.get('Retry-After') || '0', 10);
        const waitMs = retryAfterSec > 0 ? (retryAfterSec + 1) * 1000 : Math.min(30000, 3000 * Math.pow(2, attempt));
        console.warn(`[GoogleContacts] Quota/Rate-limit hit (HTTP ${res.status}). Waiting ${Math.round(waitMs / 1000)}s before retry ${attempt + 1}/${maxRetries}...`);
        await new Promise(r => setTimeout(r, waitMs));
        continue;
      }
      return res;
    }
    return fetch(url, options);
  }

  /**
   * Fetches all existing Google Contacts and builds a high-speed in-memory deduplication index.
   * Cached for 15 minutes to avoid hitting Google's per-minute read request quotas.
   */
  async getExistingContactsIndex(forceRefresh = false, progressCallback = null) {
    const now = Date.now();
    if (!forceRefresh && this.cacheExistingIndex && this.cacheExpiry > now) {
      return this.cacheExistingIndex;
    }

    const token = await this.getValidAccessToken();
    const phoneSet = new Set();
    const nameSet = new Set();
    const personByPhone = new Map();
    const personByName = new Map();
    let nextPageToken = null;
    let totalFetched = 0;

    do {
      const url = new URL('https://people.googleapis.com/v1/people/me/connections');
      url.searchParams.set('personFields', 'names,phoneNumbers,birthdays,events,addresses,userDefined,memberships');
      url.searchParams.set('pageSize', '1000');
      if (nextPageToken) {
        url.searchParams.set('pageToken', nextPageToken);
      }

      const res = await this.fetchWithRetry(url.toString(), {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error?.message || 'Failed to fetch Google Contacts.');
      }

      const data = await res.json();
      const connections = data.connections || [];
      totalFetched += connections.length;

      if (progressCallback && totalFetched > 0) {
        progressCallback({
          type: 'status',
          message: `Indexing Google Contacts (${totalFetched.toLocaleString()} loaded)...`
        });
      }

      for (const person of connections) {
        if (person.phoneNumbers) {
          for (const p of person.phoneNumbers) {
            const norm = this.normalizePhoneNumber(p.value);
            if (norm) {
              phoneSet.add(norm);
              if (!personByPhone.has(norm)) personByPhone.set(norm, person);
            }
          }
        }
        if (person.names) {
          for (const n of person.names) {
            if (n.displayName) {
              const lower = n.displayName.trim().toLowerCase();
              nameSet.add(lower);
              if (!personByName.has(lower)) personByName.set(lower, person);
            }
          }
        }
      }

      nextPageToken = data.nextPageToken;
      // Gentle 200ms pause between pages to stay well under rate limits
      if (nextPageToken) {
        await new Promise(r => setTimeout(r, 200));
      }
    } while (nextPageToken);

    this.cacheExistingIndex = { phoneSet, nameSet, personByPhone, personByName, totalFetched };
    this.cacheExpiry = now + 15 * 60 * 1000; // 15 min cache
    return this.cacheExistingIndex;
  }

  /**
   * Checks if a single contact exists in Google Contacts
   */
  async checkContactExists(mobileNo, name) {
    const normPhone = this.normalizePhoneNumber(mobileNo);
    const lowerName = (name || '').trim().toLowerCase();

    try {
      const index = await this.getExistingContactsIndex();
      if (normPhone && index.phoneSet.has(normPhone)) {
        return { exists: true, reason: `Phone number matched in Google Contacts`, person: index.personByPhone.get(normPhone) };
      }
      if (lowerName && index.nameSet.has(lowerName)) {
        return { exists: true, reason: `Name matched in Google Contacts`, person: index.personByName.get(lowerName) };
      }
      return { exists: false };
    } catch (err) {
      return { exists: false, error: err.message };
    }
  }

  /**
   * Formats and creates a contact in Google Contacts with Custom Fields (Aadhar, DOB, Anniversary)
   */
  async createGoogleContact(account, options = {}) {
    const cfg = this.getConfig();
    const token = await this.getValidAccessToken();

    const formattedName = this.formatContactName(account, cfg);
    const normPhone = this.normalizePhoneNumber(account.mobileNo);

    if (!normPhone && !account.mobileNo) {
      throw new Error('Contact must have a valid phone number.');
    }

    const contactPayload = {
      names: [
        {
          givenName: formattedName,
          familyName: ''
        }
      ],
      phoneNumbers: [
        {
          value: normPhone ? (normPhone.length === 10 ? `+91${normPhone}` : `+${normPhone}`) : account.mobileNo,
          type: 'mobile'
        }
      ]
    };

    if (account.address && account.address.trim()) {
      contactPayload.addresses = [
        {
          streetAddress: account.address.trim(),
          type: 'work'
        }
      ];
    }

    const userDefined = [];

    // 1. Aadhar Number
    if (cfg.includeAadhar !== false && account.aadharNo && String(account.aadharNo).trim()) {
      const cleanAadhar = String(account.aadharNo).trim();
      userDefined.push({
        key: 'Aadhar No',
        value: cleanAadhar
      });
    }

    // 2. Birth Date
    if (cfg.includeDob !== false && account.dob) {
      const dobParsed = this.parseDateParts(account.dob);
      if (dobParsed) {
        contactPayload.birthdays = [
          {
            date: {
              day: dobParsed.day,
              month: dobParsed.month,
              ...(dobParsed.year ? { year: dobParsed.year } : {})
            }
          }
        ];
        userDefined.push({
          key: 'Birth Date',
          value: dobParsed.formatted
        });
      }
    }

    // 3. Anniversary
    if (cfg.includeAnniversary !== false && account.anniversary) {
      const annParsed = this.parseDateParts(account.anniversary);
      if (annParsed) {
        contactPayload.events = [
          {
            type: 'anniversary',
            date: {
              day: annParsed.day,
              month: annParsed.month,
              ...(annParsed.year ? { year: annParsed.year } : {})
            }
          }
        ];
        userDefined.push({
          key: 'Anniversary',
          value: annParsed.formatted
        });
      }
    }

    // 4. Contact Label / Tag
    if (cfg.contactLabel && cfg.contactLabel.trim()) {
      const cleanLabel = cfg.contactLabel.trim();
      userDefined.push({
        key: 'Label',
        value: cleanLabel
      });
      try {
        const groupResourceName = await this.getOrCreateContactGroup(cleanLabel, token);
        if (groupResourceName) {
          contactPayload.memberships = [
            {
              contactGroupMembership: {
                contactGroupResourceName: groupResourceName
              }
            }
          ];
        }
      } catch (err) {
        console.warn(`[GoogleContacts] Note: Could not attach contact to label group "${cleanLabel}":`, err.message);
      }
    }

    if (userDefined.length > 0) {
      contactPayload.userDefined = userDefined;
    }

    const res = await this.fetchWithRetry('https://people.googleapis.com/v1/people:createContact', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(contactPayload)
    });

    const resData = await res.json();
    if (!res.ok) {
      throw new Error(resData.error?.message || 'Failed to create Google Contact.');
    }

    // Add to in-memory deduplication index
    if (this.cacheExistingIndex) {
      if (normPhone) this.cacheExistingIndex.phoneSet.add(normPhone);
      this.cacheExistingIndex.nameSet.add(formattedName.toLowerCase());
    }

    return {
      success: true,
      name: formattedName,
      resourceName: resData.resourceName
    };
  }

  /**
   * Updates an existing contact in Google Contacts with latest details (Name, Town, DOB, Anniversary, Aadhar, Label)
   */
  async updateGoogleContact(resourceName, account, existingPerson = null, preserveExistingName = true) {
    const cfg = this.getConfig();
    const token = await this.getValidAccessToken();

    let person = existingPerson;
    if (!person || !person.etag) {
      const getRes = await this.fetchWithRetry(`https://people.googleapis.com/v1/${resourceName}?personFields=names,phoneNumbers,birthdays,events,addresses,userDefined,memberships`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!getRes.ok) {
        throw new Error('Failed to retrieve contact for update');
      }
      person = await getRes.json();
    }

    const formattedName = this.formatContactName(account, cfg);
    const normPhone = this.normalizePhoneNumber(account.mobileNo);

    const updatePayload = {
      etag: person.etag,
      phoneNumbers: [
        {
          value: normPhone ? (normPhone.length === 10 ? `+91${normPhone}` : `+${normPhone}`) : account.mobileNo,
          type: 'mobile'
        }
      ]
    };

    const fieldsToUpdate = ['phoneNumbers'];

    // DO NOT change the existing name in Google Contacts if the contact already has a name!
    const hasExistingName = person.names && person.names.length > 0 && Boolean(person.names[0].displayName || person.names[0].givenName);
    if (!preserveExistingName || !hasExistingName) {
      updatePayload.names = [
        {
          givenName: formattedName,
          familyName: ''
        }
      ];
      fieldsToUpdate.push('names');
    }

    if (account.address && account.address.trim()) {
      updatePayload.addresses = [
        {
          streetAddress: account.address.trim(),
          type: 'work'
        }
      ];
      fieldsToUpdate.push('addresses');
    }

    const userDefined = [];

    // 1. Aadhar Number
    if (cfg.includeAadhar !== false && account.aadharNo && String(account.aadharNo).trim()) {
      userDefined.push({
        key: 'Aadhar No',
        value: String(account.aadharNo).trim()
      });
    }

    // 2. Birth Date
    if (cfg.includeDob !== false && account.dob) {
      const dobParsed = this.parseDateParts(account.dob);
      if (dobParsed) {
        updatePayload.birthdays = [
          {
            date: {
              day: dobParsed.day,
              month: dobParsed.month,
              ...(dobParsed.year ? { year: dobParsed.year } : {})
            }
          }
        ];
        userDefined.push({
          key: 'Birth Date',
          value: dobParsed.formatted
        });
        fieldsToUpdate.push('birthdays');
      }
    }

    // 3. Anniversary
    if (cfg.includeAnniversary !== false && account.anniversary) {
      const annParsed = this.parseDateParts(account.anniversary);
      if (annParsed) {
        updatePayload.events = [
          {
            type: 'anniversary',
            date: {
              day: annParsed.day,
              month: annParsed.month,
              ...(annParsed.year ? { year: annParsed.year } : {})
            }
          }
        ];
        userDefined.push({
          key: 'Anniversary',
          value: annParsed.formatted
        });
        fieldsToUpdate.push('events');
      }
    }

    // 4. Contact Label / Tag
    if (cfg.contactLabel && cfg.contactLabel.trim()) {
      const cleanLabel = cfg.contactLabel.trim();
      userDefined.push({
        key: 'Label',
        value: cleanLabel
      });
      try {
        const groupResourceName = await this.getOrCreateContactGroup(cleanLabel, token);
        if (groupResourceName) {
          updatePayload.memberships = [
            {
              contactGroupMembership: {
                contactGroupResourceName: groupResourceName
              }
            }
          ];
          fieldsToUpdate.push('memberships');
        }
      } catch (err) {
        console.warn(`[GoogleContacts] Note: Could not attach contact to label group "${cleanLabel}":`, err.message);
      }
    }

    if (userDefined.length > 0) {
      updatePayload.userDefined = userDefined;
      fieldsToUpdate.push('userDefined');
    }

    const patchUrl = `https://people.googleapis.com/v1/${resourceName}:updateContact?updatePersonFields=${fieldsToUpdate.join(',')}`;
    const patchRes = await this.fetchWithRetry(patchUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(updatePayload)
    });

    const patchData = await patchRes.json();
    if (!patchRes.ok) {
      throw new Error(patchData.error?.message || 'Failed to update Google Contact.');
    }

    // Update in-memory deduplication index
    if (this.cacheExistingIndex) {
      if (normPhone) this.cacheExistingIndex.phoneSet.add(normPhone);
      this.cacheExistingIndex.nameSet.add(formattedName.toLowerCase());
      if (this.cacheExistingIndex.personByPhone && normPhone) {
        this.cacheExistingIndex.personByPhone.set(normPhone, patchData);
      }
      if (this.cacheExistingIndex.personByName) {
        this.cacheExistingIndex.personByName.set(formattedName.toLowerCase(), patchData);
      }
    }

    return {
      success: true,
      name: formattedName,
      resourceName: patchData.resourceName
    };
  }

  /**
   * Syncs or updates a single customer account with Google Contacts in real-time
   */
  async syncOrUpdateSingleAccount(prisma, accountCodeOrId, explicitData = null) {
    const cfg = this.getConfig();
    if (!cfg.refreshToken) {
      return { skipped: true, reason: 'Google Account is not connected' };
    }

    let account = explicitData;
    if (!account && accountCodeOrId) {
      account = await prisma.account.findFirst({
        where: {
          OR: [
            { masterCode: String(accountCodeOrId) },
            { id: isNaN(accountCodeOrId) ? -1 : Number(accountCodeOrId) }
          ]
        }
      });
    }

    if (!account || !account.mobileNo) {
      return { skipped: true, reason: 'Account not found or has no mobile number' };
    }

    const index = await this.getExistingContactsIndex(false);
    const normPhone = this.normalizePhoneNumber(account.mobileNo);
    const formattedName = this.formatContactName(account, cfg);
    const lowerName = formattedName.toLowerCase();

    const existingPerson = (normPhone && index.personByPhone?.get(normPhone)) || index.personByName?.get(lowerName);

    if (existingPerson && existingPerson.resourceName) {
      // 1. Two-way pull: check if Google Contacts has DOB, Anniversary, Aadhar that BusySync needs
      const gData = this.extractPersonData(existingPerson);
      let busysyncUpdateData = {};
      if (gData.birthDate && (!account.dob || !account.dob.trim())) {
        busysyncUpdateData.dob = gData.birthDate;
      }
      if (gData.anniversary && (!account.anniversary || !account.anniversary.trim())) {
        busysyncUpdateData.anniversary = gData.anniversary;
      }
      if (gData.aadharNo && (!account.aadharNo || !account.aadharNo.trim())) {
        busysyncUpdateData.aadharNo = gData.aadharNo;
      }
      if (Object.keys(busysyncUpdateData).length > 0 && account.id && typeof account.id === 'number') {
        try {
          await prisma.account.update({
            where: { id: account.id },
            data: busysyncUpdateData
          });
          Object.assign(account, busysyncUpdateData);
        } catch  {}
      }

      // 2. Push latest Birthday, Anniversary, Aadhar, Label to Google Contacts without changing their saved name!
      console.log(`[GoogleContacts] Updating existing contact in Google (preserving name): ${formattedName}`);
      const result = await this.updateGoogleContact(existingPerson.resourceName, account, existingPerson, true);
      return { success: true, action: 'updated', busysyncUpdated: Object.keys(busysyncUpdateData).length > 0, ...result };
    } else {
      // Contact does not exist in Google Contacts -> Create new contact!
      console.log(`[GoogleContacts] Creating new contact in Google: ${formattedName}`);
      const result = await this.createGoogleContact(account);
      return { success: true, action: 'created', ...result };
    }
  }

  /**
   * Aggregates all customer contacts across both Account Ledgers and Billing Sales Vouchers (Cash/Counter customers)
   */
  async getAllContactsForSync(prisma, options = {}) {
    const cfg = this.getConfig();
    const includeBilling = options.includeBillingCustomers !== undefined 
      ? Boolean(options.includeBillingCustomers) 
      : cfg.includeBillingCustomers !== false;

    const isGenericOrTaxAccount = name => {
      if (!name || name.trim() === '') return true;
      const n = name.trim().toLowerCase();
      if (/^cash|^pos|^self|^counter/i.test(n)) return true;
      if (n.includes('gst') || n.includes('tax') || n.includes('round off') || n.includes('sales of') || n.includes('sales account') || n.includes('purchase account') || n.includes('discount')) return true;
      return false;
    };

    const getCleanMobile = mob => {
      if (!mob) return '';
      const clean = String(mob).replace(/[^0-9]/g, '');
      return clean.length >= 10 ? clean.slice(-10) : '';
    };

    const contactsMap = new Map();

    // 1. Fetch from Account master table (Ledger Parties / Sundry Debtors)
    const accounts = await prisma.account.findMany({
      select: {
        id: true,
        masterCode: true,
        name: true,
        address: true,
        mobileNo: true,
        aadharNo: true,
        dob: true,
        anniversary: true,
        companyId: true
      }
    });

    const defaultCompanyId = await resolvePrimaryCompanyCode(prisma);
    for (const acc of accounts) {
      if (!acc.name || isGenericOrTaxAccount(acc.name)) continue;
      const cleanMob = getCleanMobile(acc.mobileNo);
      if (!cleanMob) continue;

      contactsMap.set(cleanMob, {
        id: acc.id,
        masterCode: acc.masterCode || '',
        name: acc.name,
        partyName: acc.name,
        address: acc.address || '',
        town: acc.address || '',
        mobileNo: cleanMob,
        aadharNo: acc.aadharNo || '',
        dob: acc.dob || '',
        anniversary: acc.anniversary || '',
        companyId: acc.companyId || defaultCompanyId,
        isLedgerAccount: true
      });
    }

    // 2. Fetch from Sales Vouchers (Billing / Counter / Retail customers)
    if (includeBilling) {
      const sales = await prisma.voucher.findMany({
        where: { type: 'SALES' },
        select: {
          accountCode: true,
          partyName: true,
          address: true,
          mobileNo: true,
          date: true
        },
        orderBy: { date: 'desc' }
      });

      for (const sale of sales) {
        if (!sale.mobileNo) continue;
        const cleanMob = getCleanMobile(sale.mobileNo);
        if (!cleanMob) continue;

        if (!contactsMap.has(cleanMob)) {
          if (isGenericOrTaxAccount(sale.partyName)) continue;
          const customerName = (sale.partyName || '').trim();
          if (!customerName) continue;

          contactsMap.set(cleanMob, {
            id: `VCH_${cleanMob}`,
            masterCode: sale.accountCode || '',
            name: customerName,
            partyName: customerName,
            address: sale.address || '',
            town: sale.address || '',
            mobileNo: cleanMob,
            aadharNo: '',
            dob: '',
            anniversary: '',
            companyId: defaultCompanyId,
            isLedgerAccount: false
          });
        } else {
          // If already indexed from Account table, fill in address/town if Account has none
          const existing = contactsMap.get(cleanMob);
          if ((!existing.address || !existing.address.trim()) && sale.address && sale.address.trim()) {
            existing.address = sale.address.trim();
            existing.town = sale.address.trim();
          }
        }
      }
    }

    return Array.from(contactsMap.values());
  }

  /**
   * Synchronizes all customers between SQLite and Google Contacts bi-directionally
   */
  async syncAllAccounts(prisma, options = {}, progressCallback = null) {
    const cfg = this.getConfig();
    if (!cfg.refreshToken) {
      throw new Error('Google Account is not connected. Please authenticate first.');
    }

    console.log('[GoogleContactsSync] Starting full contacts deduplication, updates & synchronization...');

    // Emit initial status: fetching existing contacts index
    if (progressCallback) progressCallback({ type: 'status', message: 'Checking Google Contacts directory...' });

    const forceRefresh = Boolean(options.forceRefresh);
    const index = await this.getExistingContactsIndex(forceRefresh, progressCallback);

    if (progressCallback) progressCallback({ type: 'status', message: 'Loading ledger & billing customer contacts...' });

    const contacts = await this.getAllContactsForSync(prisma, options);

    const stats = {
      total: contacts.length,
      created: 0,
      updated: 0,
      existing: 0,
      busysyncUpdated: 0,
      failed: 0,
      errors: []
    };

    // Emit total count so frontend can set up progress bar
    if (progressCallback) progressCallback({ type: 'total', total: stats.total });

    let processed = 0;

    for (const acc of contacts) {
      const normPhone = this.normalizePhoneNumber(acc.mobileNo);
      const formattedName = this.formatContactName(acc, cfg);
      const lowerFormattedName = formattedName.toLowerCase();

      const existingPerson = (normPhone && index.personByPhone?.get(normPhone)) || index.personByName?.get(lowerFormattedName);

      if (existingPerson && existingPerson.resourceName) {
        // Two-way synchronization check between Google Contacts and BusySync:
        const gData = this.extractPersonData(existingPerson);
        let busysyncNeedsUpdate = false;
        let busysyncUpdateData = {};

        // 1. If Google Contacts has Birthdate and BusySync is missing it -> update BusySync!
        if (gData.birthDate && (!acc.dob || !acc.dob.trim())) {
          busysyncUpdateData.dob = gData.birthDate;
          busysyncNeedsUpdate = true;
        }

        // 2. If Google Contacts has Anniversary and BusySync is missing it -> update BusySync!
        if (gData.anniversary && (!acc.anniversary || !acc.anniversary.trim())) {
          busysyncUpdateData.anniversary = gData.anniversary;
          busysyncNeedsUpdate = true;
        }

        // 3. If Google Contacts has Aadhar and BusySync is missing it -> update BusySync!
        if (gData.aadharNo && (!acc.aadharNo || !acc.aadharNo.trim())) {
          busysyncUpdateData.aadharNo = gData.aadharNo;
          busysyncNeedsUpdate = true;
        }

        if (busysyncNeedsUpdate) {
          try {
            if (acc.isLedgerAccount && typeof acc.id === 'number') {
              await prisma.account.update({
                where: { id: acc.id },
                data: busysyncUpdateData
              });
              Object.assign(acc, busysyncUpdateData);
              stats.busysyncUpdated++;
            } else if (normPhone) {
              const matchedAcc = await prisma.account.findFirst({
                where: {
                  OR: [
                    { mobileNo: normPhone },
                    { mobileNo: `+91${normPhone}` },
                    { mobileNo: `91${normPhone}` }
                  ]
                }
              });
              if (matchedAcc) {
                await prisma.account.update({
                  where: { id: matchedAcc.id },
                  data: busysyncUpdateData
                });
                stats.busysyncUpdated++;
              }
            }
          } catch  {}
        }

        // Check if Google Contacts needs Birthday, Anniversary, Aadhar or Label from BusySync:
        // IMPORTANT: NEVER change existing contact names in Google Contacts! Keep user's custom saved names intact!
        const dobNeedsUpdate = Boolean(acc.dob && acc.dob.trim() && acc.dob.trim() !== gData.birthDate);
        const annNeedsUpdate = Boolean(acc.anniversary && acc.anniversary.trim() && acc.anniversary.trim() !== gData.anniversary);
        const aadharNeedsUpdate = Boolean(acc.aadharNo && acc.aadharNo.trim() && acc.aadharNo.trim() !== gData.aadharNo);
        const labelNeedsUpdate = Boolean(cfg.contactLabel && cfg.contactLabel.trim() && gData.label !== cfg.contactLabel.trim());

        if (dobNeedsUpdate || annNeedsUpdate || aadharNeedsUpdate || labelNeedsUpdate) {
          try {
            // preserveExistingName = true ensures Google contact name is untouched
            await this.updateGoogleContact(existingPerson.resourceName, acc, existingPerson, true);
            stats.updated++;
            processed++;
            if (progressCallback) progressCallback({
              type: 'progress',
              processed,
              total: stats.total,
              created: stats.created,
              updated: stats.updated,
              existing: stats.existing,
              failed: stats.failed,
              currentName: acc.name || '',
              result: 'updated'
            });
            // Controlled 400ms pause between updates to stay comfortably under Google quota
            await new Promise(r => setTimeout(r, 400));
            continue;
          } catch  {
            // If patch fails, fall through to existing count
          }
        }

        stats.existing++;
        processed++;
        if (progressCallback) progressCallback({
          type: 'progress',
          processed,
          total: stats.total,
          created: stats.created,
          updated: stats.updated,
          existing: stats.existing,
          failed: stats.failed,
          currentName: acc.name || '',
          result: 'existing'
        });
        continue;
      }

      // Contact does not exist in Google Contacts -> Create new contact!
      try {
        await this.createGoogleContact(acc);
        stats.created++;
        processed++;
        if (progressCallback) progressCallback({
          type: 'progress',
          processed,
          total: stats.total,
          created: stats.created,
          updated: stats.updated,
          existing: stats.existing,
          failed: stats.failed,
          currentName: acc.name || '',
          result: 'created'
        });
        // Controlled 400ms pause between creations to stay comfortably under Google quota
        await new Promise(r => setTimeout(r, 400));
      } catch (err) {
        stats.failed++;
        processed++;
        if (stats.errors.length < 10) {
          stats.errors.push({ name: acc.name, phone: acc.mobileNo, error: err.message });
        }
        if (progressCallback) progressCallback({
          type: 'progress',
          processed,
          total: stats.total,
          created: stats.created,
          updated: stats.updated,
          existing: stats.existing,
          failed: stats.failed,
          currentName: acc.name || '',
          result: 'failed'
        });
      }
    }

    const nowIso = new Date().toISOString();
    this.saveConfig({
      lastSyncAt: nowIso,
      lastSyncStats: stats
    });

    console.log(`[GoogleContactsSync] Complete. Total: ${stats.total} | Created: ${stats.created} | Updated: ${stats.updated} | Existing: ${stats.existing} | BusySync Updated: ${stats.busysyncUpdated} | Failed: ${stats.failed}`);
    return stats;
  }

  /**
   * Generates a fully formatted CSV conforming to the official Google Contacts CSV specification
   */
  async exportGoogleContactsCsv(prisma, options = {}) {
    const cfg = this.getConfig();
    const contacts = await this.getAllContactsForSync(prisma, {
      includeBillingCustomers: options.includeBillingCustomers !== false
    });

    const headers = [
      'Name', 'Given Name', 'Additional Name', 'Family Name', 'Yomi Name', 'Given Name Yomi', 'Additional Name Yomi', 'Family Name Yomi',
      'Name Prefix', 'Name Suffix', 'Initials', 'Nickname', 'Short Name', 'Maiden Name', 'Birthday', 'Gender', 'Location', 'Billing Information',
      'Directory Server', 'Mileage', 'Occupation', 'Hobby', 'Sensitivity', 'Priority', 'Subject', 'Notes', 'Language', 'Photo', 'Group Membership',
      'E-mail 1 - Type', 'E-mail 1 - Value', 'Phone 1 - Type', 'Phone 1 - Value', 'Phone 2 - Type', 'Phone 2 - Value',
      'Address 1 - Type', 'Address 1 - Formatted', 'Address 1 - Street', 'Address 1 - City', 'Address 1 - PO Box', 'Address 1 - Region', 'Address 1 - Postal Code', 'Address 1 - Country', 'Address 1 - Extended Address',
      'Organization 1 - Type', 'Organization 1 - Name', 'Organization 1 - Title', 'Organization 1 - Department', 'Organization 1 - Symbol', 'Organization 1 - Location', 'Organization 1 - Job Description',
      'Custom Field 1 - Type', 'Custom Field 1 - Value'
    ];

    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const groupLabel = (cfg.contactLabel && cfg.contactLabel.trim()) ? cfg.contactLabel.trim() : 'BusySync Customers';
    const shopName = options.shopName || cfg.shopName || 'BusySync';

    const csvRows = [headers.join(',')];

    for (const acc of contacts) {
      const formattedName = this.formatContactName(acc, cfg);
      const rawName = (acc.partyName || acc.name || '').trim();
      const cleanBaseName = rawName.split(',')[0].replace(/\(.*?\)/g, '').trim();
      const nameParts = cleanBaseName.split(/\s+/).filter(Boolean);
      const givenName = nameParts[0] || rawName;
      const familyName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';
      const additionalName = nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : '';

      const normPhone = this.normalizePhoneNumber(acc.mobileNo);
      const phoneValue = normPhone ? (normPhone.length === 10 ? `+91${normPhone}` : `+${normPhone}`) : (acc.mobileNo ? `+${String(acc.mobileNo).replace(/[^0-9]/g, '')}` : '');

      const town = (acc.town || (acc.address ? acc.address.split(',')[0] : '') || '').trim();
      const notesParts = [];
      if (acc.masterCode) notesParts.push(`Account Code: ${acc.masterCode}`);
      if (town) notesParts.push(`Town: ${town}`);
      if (acc.aadharNo) notesParts.push(`Aadhar: ${acc.aadharNo}`);
      const notes = notesParts.join(' | ');

      let birthday = '';
      if (acc.dob) {
        const parsed = this.parseDateParts(acc.dob);
        if (parsed) {
          birthday = `${parsed.year || '1990'}-${String(parsed.month).padStart(2, '0')}-${String(parsed.day).padStart(2, '0')}`;
        }
      }

      const rowObj = {
        'Name': formattedName,
        'Given Name': givenName,
        'Additional Name': additionalName,
        'Family Name': familyName,
        'Birthday': birthday,
        'Notes': notes,
        'Group Membership': `* myContacts ::: ${groupLabel}`,
        'Phone 1 - Type': phoneValue ? 'Mobile' : '',
        'Phone 1 - Value': phoneValue,
        'Address 1 - Type': (acc.address || town) ? 'Home' : '',
        'Address 1 - Formatted': acc.address || town || '',
        'Address 1 - Street': acc.address || '',
        'Address 1 - City': town || '',
        'Organization 1 - Type': 'Work',
        'Organization 1 - Name': shopName,
        'Organization 1 - Title': 'Customer',
        'Custom Field 1 - Type': acc.masterCode ? 'Account Code' : '',
        'Custom Field 1 - Value': acc.masterCode || ''
      };

      const line = headers.map(h => escapeCsv(rowObj[h] || '')).join(',');
      csvRows.push(line);
    }

    return '\uFEFF' + csvRows.join('\r\n');
  }
}

module.exports = new GoogleContactsService();
