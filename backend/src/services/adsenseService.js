const fs = require('fs');
const path = require('path');

const DB_FILE = path.resolve(__dirname, '../../prisma/dev.db');
const DATA_DIR = path.resolve(__dirname, '../../data');
const FALLBACK_JSON = path.join(DATA_DIR, 'adsense_ads.json');

if (!fs.existsSync(DATA_DIR)) {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch  {}
}

const TRACTOR_AD_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="200" viewBox="0 0 1080 200"><defs><linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%23fffbeb"/><stop offset="100%" stop-color="%23fef3c7"/></linearGradient></defs><rect width="1080" height="200" rx="12" fill="url(%23g1)" stroke="%23f59e0b" stroke-width="2.5"/><rect x="24" y="16" width="220" height="26" rx="5" fill="%23d97706"/><text x="134" y="34" fill="%23ffffff" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">SPONSORED FESTIVAL</text><text x="24" y="85" fill="%231c1917" font-family="sans-serif" font-size="32" font-weight="900">MAHINDRA &amp; SWARAJ TRACTOR FESTIVAL</text><text x="24" y="125" fill="%23d97706" font-family="sans-serif" font-size="20" font-weight="bold">0% Interest EMI Scheme + ₹1,50,000 Instant Exchange Bonus</text><rect x="880" y="24" width="176" height="96" rx="8" fill="%23dc2626"/><text x="968" y="75" fill="%23ffffff" font-family="sans-serif" font-size="38" font-weight="900" text-anchor="middle">₹150K</text><text x="968" y="105" fill="%23ffffff" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">EXCHANGE BONUS</text><rect x="0" y="156" width="1080" height="44" rx="0" fill="%231c1917"/><text x="540" y="184" fill="%23fef08a" font-family="monospace" font-size="15" font-weight="bold" text-anchor="middle">Nearest Dealership: 1800-425-6576   |   www.mahindratractor.com</text></svg>`;

const SOLAR_AD_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="200" viewBox="0 0 1080 200"><defs><linearGradient id="g2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%23f0fdf4"/><stop offset="100%" stop-color="%23dcfce7"/></linearGradient></defs><rect width="1080" height="200" rx="12" fill="url(%23g2)" stroke="%2310b981" stroke-width="2.5"/><rect x="24" y="16" width="220" height="26" rx="5" fill="%23059669"/><text x="134" y="34" fill="%23ffffff" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">GOVT SUBSIDY SCHEME</text><text x="24" y="85" fill="%230f172a" font-family="sans-serif" font-size="32" font-weight="900">PM-KUSUM SOLAR PUMP 90% SUBSIDY</text><text x="24" y="125" fill="%23059669" font-family="sans-serif" font-size="20" font-weight="bold">Install 5HP/7.5HP Solar Water Pumps • 24x7 Continuous Irrigation</text><rect x="880" y="24" width="176" height="96" rx="8" fill="%23dc2626"/><text x="968" y="75" fill="%23ffffff" font-family="sans-serif" font-size="44" font-weight="900" text-anchor="middle">90%</text><text x="968" y="105" fill="%23ffffff" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">GOVT SUBSIDY</text><rect x="0" y="156" width="1080" height="44" rx="0" fill="%230f172a"/><text x="540" y="184" fill="%23a7f3d0" font-family="monospace" font-size="15" font-weight="bold" text-anchor="middle">Apply Online: www.solarkisan.gov.in   |   Helpline: 1800-111-777</text></svg>`;

const DRONE_AD_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="200" viewBox="0 0 1080 200"><defs><linearGradient id="g3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%23f8fafc"/><stop offset="100%" stop-color="%23e2e8f0"/></linearGradient></defs><rect width="1080" height="200" rx="12" fill="url(%23g3)" stroke="%233b82f6" stroke-width="2.5"/><rect x="24" y="16" width="220" height="26" rx="5" fill="%232563eb"/><text x="134" y="34" fill="%23ffffff" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">AGRI-TECH INNOVATION</text><text x="24" y="85" fill="%230f172a" font-family="sans-serif" font-size="32" font-weight="900">KISAN DRONE 80% SUBSIDY SCHEME</text><text x="24" y="125" fill="%232563eb" font-family="sans-serif" font-size="20" font-weight="bold">Precision Spraying in 10 mins/acre • ₹10 Lakh Grant for FPOs &amp; CHCs</text><rect x="880" y="24" width="176" height="96" rx="8" fill="%23dc2626"/><text x="968" y="75" fill="%23ffffff" font-family="sans-serif" font-size="44" font-weight="900" text-anchor="middle">80%</text><text x="968" y="105" fill="%23ffffff" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">SMAM GRANT</text><rect x="0" y="156" width="1080" height="44" rx="0" fill="%231e293b"/><text x="540" y="184" fill="%2393c5fd" font-family="monospace" font-size="15" font-weight="bold" text-anchor="middle">Kisan Drone Scheme   |   Demo Promotional Banner</text></svg>`;

const DEFAULT_ADSENSE_SEEDS = [
  {
    id: 'ad_tractor_fest',
    name: 'Mahindra & Swaraj Tractor Festival',
    image_data: TRACTOR_AD_SVG,
    image_fit: 'fill',
    start_date: '2026-08-01',
    end_date: '2026-12-31',
    is_active: 1,
    queue_order: 1,
    in_queue: 1,
    assigned_days: 'all'
  },
  {
    id: 'ad_solar_pump',
    name: 'PM-Kusum Solar Pump 90% Subsidy Scheme',
    image_data: SOLAR_AD_SVG,
    image_fit: 'fill',
    start_date: '2026-08-01',
    end_date: '2026-12-31',
    is_active: 1,
    queue_order: 2,
    in_queue: 1,
    assigned_days: 'all'
  },
  {
    id: 'ad_drone_solutions',
    name: 'Kisan Drone & Agri Tech 80% Grant',
    image_data: DRONE_AD_SVG,
    image_fit: 'fill',
    start_date: '2026-08-01',
    end_date: '2026-12-31',
    is_active: 1,
    queue_order: 3,
    in_queue: 1,
    assigned_days: 'all'
  }
];

let db = null;

try {
  const sqlite3 = require('sqlite3').verbose();
  db = new sqlite3.Database(DB_FILE, (err) => {
    if (err) {
      console.warn('[AdSenseService] SQLite database connect error, using JSON fallback:', err.message);
      db = null;
    } else {
      console.log('[AdSenseService] Connected to SQLite database:', DB_FILE);
      initTables();
    }
  });
} catch  {
  console.warn('[AdSenseService] sqlite3 not available, using JSON fallback.');
  db = null;
}

function initTables() {
  if (!db) return;
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS adsense_ads (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        image_data TEXT,
        image_fit TEXT DEFAULT 'fill',
        ad_placement TEXT DEFAULT 'below_invoice',
        start_date TEXT,
        end_date TEXT,
        is_active INTEGER DEFAULT 1,
        queue_order INTEGER DEFAULT 0,
        in_queue INTEGER DEFAULT 1,
        assigned_days TEXT DEFAULT 'all',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `, (err) => {
      if (!err) {
        // Safe migrations for extended AdSense CTA, sponsor, targeting & analytics columns
        const extraCols = [
          "ALTER TABLE adsense_ads ADD COLUMN ad_placement TEXT DEFAULT 'below_invoice'",
          "ALTER TABLE adsense_ads ADD COLUMN action_url TEXT DEFAULT ''",
          "ALTER TABLE adsense_ads ADD COLUMN action_phone TEXT DEFAULT ''",
          "ALTER TABLE adsense_ads ADD COLUMN action_label TEXT DEFAULT ''",
          "ALTER TABLE adsense_ads ADD COLUMN sponsor_name TEXT DEFAULT ''",
          "ALTER TABLE adsense_ads ADD COLUMN sponsor_rate_per_view REAL DEFAULT 0",
          "ALTER TABLE adsense_ads ADD COLUMN company_id TEXT DEFAULT 'ALL'",
          "ALTER TABLE adsense_ads ADD COLUMN target_group TEXT DEFAULT 'ALL'",
          "ALTER TABLE adsense_ads ADD COLUMN impressions INTEGER DEFAULT 0",
          "ALTER TABLE adsense_ads ADD COLUMN clicks INTEGER DEFAULT 0"
        ];
        extraCols.forEach((sql) => db.run(sql, () => {}));

        db.get("SELECT COUNT(*) AS count FROM adsense_ads WHERE image_data IS NOT NULL AND image_data != ''", (countErr, row) => {
          if (!countErr && (!row || row.count === 0)) {
            console.log('[AdSenseService] Seeding default agricultural sponsor ads into SQLite...');
            const insertStmt = db.prepare(`
              INSERT INTO adsense_ads (id, name, image_data, image_fit, ad_placement, start_date, end_date, is_active, queue_order, in_queue, assigned_days)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                image_data = excluded.image_data,
                image_fit = excluded.image_fit,
                ad_placement = excluded.ad_placement,
                start_date = excluded.start_date,
                end_date = excluded.end_date,
                is_active = excluded.is_active,
                queue_order = excluded.queue_order,
                in_queue = excluded.in_queue,
                assigned_days = excluded.assigned_days,
                updated_at = CURRENT_TIMESTAMP
            `);
            DEFAULT_ADSENSE_SEEDS.forEach((ad) => {
              insertStmt.run([
                ad.id, ad.name, ad.image_data, ad.image_fit, ad.ad_placement || 'below_invoice',
                ad.start_date, ad.end_date, ad.is_active, ad.queue_order, ad.in_queue, ad.assigned_days
              ]);
            });
            insertStmt.finalize();
          }
        });
      }
    });
  });
}

function readFallbackJson() {
  try {
    if (fs.existsSync(FALLBACK_JSON)) {
      const raw = fs.readFileSync(FALLBACK_JSON, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed.adsense_ads || parsed.adsense_ads.length === 0) {
        parsed.adsense_ads = DEFAULT_ADSENSE_SEEDS;
        writeFallbackJson(parsed);
      }
      return parsed;
    }
  } catch  {}
  const initial = { settings: {}, adsense_ads: DEFAULT_ADSENSE_SEEDS };
  writeFallbackJson(initial);
  return initial;
}

function writeFallbackJson(data) {
  try {
    fs.writeFileSync(FALLBACK_JSON, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('[AdSenseService] Failed to write fallback JSON:', err.message);
  }
}

async function getSetting(key) {
  if (db) {
    return new Promise((resolve) => {
      db.get('SELECT value FROM settings WHERE key = ?', [key], (err, row) => {
        if (err || !row) return resolve(null);
        resolve(row.value);
      });
    });
  } else {
    const data = readFallbackJson();
    return data.settings ? data.settings[key] || null : null;
  }
}

async function setSetting(key, value) {
  if (db) {
    return new Promise((resolve, reject) => {
      const stmt = db.prepare(`
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
      `);
      stmt.run([key, String(value)], function(err) {
        if (err) return reject(err);
        resolve(true);
      });
      stmt.finalize();
    });
  } else {
    const data = readFallbackJson();
    if (!data.settings) data.settings = {};
    data.settings[key] = String(value);
    writeFallbackJson(data);
    return true;
  }
}

async function getAllAds() {
  if (db) {
    return new Promise((resolve, reject) => {
      db.all('SELECT * FROM adsense_ads ORDER BY queue_order ASC, updated_at DESC', [], (err, rows) => {
        if (err) return reject(err);
        resolve(rows || []);
      });
    });
  } else {
    const data = readFallbackJson();
    return (data.adsense_ads || []).sort((a, b) => (a.queue_order || 0) - (b.queue_order || 0));
  }
}

async function getAdById(id) {
  if (db) {
    return new Promise((resolve) => {
      db.get('SELECT * FROM adsense_ads WHERE id = ?', [id], (err, row) => {
        if (err || !row) return resolve(null);
        resolve(row);
      });
    });
  } else {
    const data = readFallbackJson();
    return (data.adsense_ads || []).find(a => a.id === id) || null;
  }
}

async function getAdQueue() {
  if (db) {
    return new Promise((resolve, reject) => {
      db.all(`
        SELECT * FROM adsense_ads 
        WHERE is_active = 1 AND (in_queue = 1 OR in_queue IS NULL)
        ORDER BY queue_order ASC, updated_at DESC
      `, [], (err, rows) => {
        if (err) return reject(err);
        resolve(rows || []);
      });
    });
  } else {
    const data = readFallbackJson();
    return (data.adsense_ads || [])
      .filter(a => a.is_active === 1 && (a.in_queue === 1 || a.in_queue === undefined))
      .sort((a, b) => (a.queue_order || 0) - (b.queue_order || 0));
  }
}

async function updateAdQueueOrder(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return true;
  if (db) {
    return new Promise((resolve, reject) => {
      db.serialize(() => {
        const stmt = db.prepare('UPDATE adsense_ads SET queue_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
        orderedIds.forEach((id, index) => {
          stmt.run([index + 1, id]);
        });
        stmt.finalize((err) => {
          if (err) return reject(err);
          resolve(true);
        });
      });
    });
  } else {
    const data = readFallbackJson();
    if (data.adsense_ads) {
      orderedIds.forEach((id, index) => {
        const ad = data.adsense_ads.find(a => a.id === id);
        if (ad) ad.queue_order = index + 1;
      });
      writeFallbackJson(data);
    }
    return true;
  }
}

async function toggleAdInQueue(adId, inQueue) {
  const val = inQueue ? 1 : 0;
  if (db) {
    return new Promise((resolve, reject) => {
      db.run('UPDATE adsense_ads SET in_queue = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [val, adId], (err) => {
        if (err) return reject(err);
        resolve(true);
      });
    });
  } else {
    const data = readFallbackJson();
    if (data.adsense_ads) {
      const ad = data.adsense_ads.find(a => a.id === adId);
      if (ad) ad.in_queue = val;
      writeFallbackJson(data);
    }
    return true;
  }
}

async function getDocSendCounter() {
  const counterStr = await getSetting('adsense_doc_send_counter');
  const counter = parseInt(counterStr || '0', 10);
  return isNaN(counter) || counter < 0 ? 0 : counter;
}

async function advanceDocCounter() {
  const current = await getDocSendCounter();
  const next = current + 1;
  await setSetting('adsense_doc_send_counter', String(next));
  const activeAd = await getActiveAd();
  return { counter: next, activeAd };
}

async function resetDocCounter() {
  await setSetting('adsense_doc_send_counter', '0');
  const activeAd = await getActiveAd();
  return { counter: 0, activeAd };
}

async function getActiveAd(targetDate = null, options = {}) {
  // Channel-specific gating: PDF and Passbook channels are permanently removed
  const channel = options && options.channel;
  if (channel === 'pdf' || channel === 'passbook') {
    return null;
  }

  const isMasterEnabled = await getSetting('adsense_master_enabled');
  if (isMasterEnabled === 'false' || isMasterEnabled === '0') {
    return null;
  }

  if (channel === 'whatsapp') {
    const isWhatsappEnabled = await getSetting('adsense_whatsapp_enabled');
    if (isWhatsappEnabled === 'false' || isWhatsappEnabled === '0') {
      return null;
    }
  }

  const dateToMatch = targetDate || new Date().toISOString().split('T')[0];
  let rotationMode = 'daily_queue';
  try {
    const savedMode = await getSetting('adsense_rotation_mode');
    if (savedMode) rotationMode = savedMode;
  } catch  {}

  // Mode 0: Change on Every Document Sent (Per-Document Sequential Round-Robin)
  if (rotationMode === 'every_document' || rotationMode === 'per_document') {
    const queue = await getAdQueue();
    if (queue.length > 0) {
      const counter = await getDocSendCounter();
      const queueIndex = ((counter % queue.length) + queue.length) % queue.length;
      const selectedAd = queue[queueIndex];

      if (options && options.advance) {
        await setSetting('adsense_doc_send_counter', String(counter + 1));
      }

      return selectedAd;
    }
  }

  // Mode 1: Daily Auto-Rotating Queue
  if (rotationMode === 'daily_queue') {
    const queue = await getAdQueue();
    if (queue.length > 0) {
      let anchorDateStr = '2026-08-21';
      try {
        const savedAnchor = await getSetting('adsense_queue_anchor_date');
        if (savedAnchor) anchorDateStr = savedAnchor;
      } catch  {}

      const targetD = new Date(dateToMatch + 'T00:00:00Z');
      const anchorD = new Date(anchorDateStr + 'T00:00:00Z');
      const diffMs = targetD.getTime() - anchorD.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      
      const queueIndex = ((diffDays % queue.length) + queue.length) % queue.length;
      return queue[queueIndex];
    }
  }

  // Mode 2: Strict Date Range Scheduler
  if (rotationMode === 'date_schedule') {
    if (db) {
      const scheduledAd = await new Promise((resolve) => {
        db.get(`
          SELECT * FROM adsense_ads 
          WHERE is_active = 1 
            AND (start_date IS NULL OR start_date = '' OR start_date <= ?)
            AND (end_date IS NULL OR end_date = '' OR end_date >= ?)
          ORDER BY queue_order ASC, updated_at DESC LIMIT 1
        `, [dateToMatch, dateToMatch], (err, row) => {
          resolve(!err && row ? row : null);
        });
      });
      if (scheduledAd) return scheduledAd;
    } else {
      const data = readFallbackJson();
      const match = (data.adsense_ads || []).find(a => 
        a.is_active === 1 &&
        (!a.start_date || a.start_date <= dateToMatch) &&
        (!a.end_date || a.end_date >= dateToMatch)
      );
      if (match) return match;
    }
  }

  // Fallback / Mode 3: Manual Fixed Active Ad
  if (db) {
    return new Promise((resolve) => {
      db.get('SELECT * FROM adsense_ads WHERE is_active = 1 ORDER BY queue_order ASC, updated_at DESC LIMIT 1', [], (err, row) => {
        if (!err && row) return resolve(row);
        db.get('SELECT * FROM adsense_ads ORDER BY updated_at DESC LIMIT 1', [], (err2, row2) => {
          resolve(row2 || null);
        });
      });
    });
  } else {
    const data = readFallbackJson();
    const list = data.adsense_ads || [];
    return list.find(a => a.is_active === 1) || list[0] || null;
  }
}

async function getUpcomingAdSchedule(startDate = null, daysCount = 7) {
  let rotationMode = 'daily_queue';
  try {
    const savedMode = await getSetting('adsense_rotation_mode');
    if (savedMode) rotationMode = savedMode;
  } catch  {}

  // If in every_document mode, display next documents to be sent
  if (rotationMode === 'every_document' || rotationMode === 'per_document') {
    const queue = await getAdQueue();
    const currentCounter = await getDocSendCounter();
    const schedule = [];

    for (let i = 0; i < daysCount; i++) {
      const docNum = currentCounter + i + 1;
      let ad = null;
      if (queue.length > 0) {
        const idx = ((currentCounter + i) % queue.length + queue.length) % queue.length;
        ad = queue[idx];
      }
      schedule.push({
        date: `Doc #${docNum}`,
        docNumber: docNum,
        dayName: i === 0 ? 'Next Send' : `Send +${i}`,
        dayIndex: i,
        isToday: i === 0,
        isNextDoc: i === 0,
        ad: ad ? {
          id: ad.id,
          name: ad.name,
          image_data: ad.image_data,
          image_fit: ad.image_fit || 'fill',
          ad_placement: ad.ad_placement || 'below_invoice',
          queue_order: ad.queue_order
        } : null
      });
    }
    return schedule;
  }

  const baseDate = startDate || new Date().toISOString().split('T')[0];
  const schedule = [];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const todayStr = new Date().toISOString().split('T')[0];

  for (let i = 0; i < daysCount; i++) {
    const d = new Date(baseDate + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const dayName = dayNames[d.getUTCDay()];
    const ad = await getActiveAd(dateStr);
    schedule.push({
      date: dateStr,
      dayName,
      dayIndex: i,
      isToday: dateStr === todayStr,
      ad: ad ? {
        id: ad.id,
        name: ad.name,
        image_data: ad.image_data,
        image_fit: ad.image_fit || 'fill',
        ad_placement: ad.ad_placement || 'below_invoice',
        queue_order: ad.queue_order
      } : null
    });
  }
  return schedule;
}

async function saveAd(ad) {
  const adId = ad.id || `ad_${Date.now()}`;
  const name = (ad.name || 'Untitled Sponsor Ad').trim();
  const imageData = ad.image_data || ad.imageBase64 || '';
  const imageFit = ad.image_fit || ad.imageFit || 'fill';
  const adPlacement = ad.ad_placement || ad.adPlacement || 'below_invoice';
  const startDate = ad.start_date || ad.startDate || '';
  const endDate = ad.end_date || ad.endDate || '';
  const isActive = ad.is_active !== undefined ? (ad.is_active ? 1 : 0) : 1;
  const queueOrder = parseInt(ad.queue_order, 10) || 0;
  const inQueue = ad.in_queue !== undefined ? (ad.in_queue ? 1 : 0) : 1;
  const assignedDays = ad.assigned_days || 'all';
  const actionUrl = (ad.action_url || ad.actionUrl || '').trim();
  const actionPhone = (ad.action_phone || ad.actionPhone || '').trim();
  const actionLabel = (ad.action_label || ad.actionLabel || '').trim();
  const sponsorName = (ad.sponsor_name || ad.sponsorName || '').trim();
  const sponsorRate = Number.isFinite(Number(ad.sponsor_rate_per_view)) ? Number(ad.sponsor_rate_per_view) : 0;
  const companyId = (ad.company_id || ad.companyId || 'ALL').trim() || 'ALL';
  const targetGroup = (ad.target_group || ad.targetGroup || 'ALL').trim() || 'ALL';

  if (db) {
    return new Promise((resolve, reject) => {
      const stmt = db.prepare(`
        INSERT INTO adsense_ads (
          id, name, image_data, image_fit, ad_placement, start_date, end_date,
          is_active, queue_order, in_queue, assigned_days,
          action_url, action_phone, action_label, sponsor_name, sponsor_rate_per_view,
          company_id, target_group, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          image_data = excluded.image_data,
          image_fit = excluded.image_fit,
          ad_placement = excluded.ad_placement,
          start_date = excluded.start_date,
          end_date = excluded.end_date,
          is_active = excluded.is_active,
          queue_order = CASE WHEN excluded.queue_order > 0 THEN excluded.queue_order ELSE adsense_ads.queue_order END,
          in_queue = excluded.in_queue,
          assigned_days = excluded.assigned_days,
          action_url = excluded.action_url,
          action_phone = excluded.action_phone,
          action_label = excluded.action_label,
          sponsor_name = excluded.sponsor_name,
          sponsor_rate_per_view = excluded.sponsor_rate_per_view,
          company_id = excluded.company_id,
          target_group = excluded.target_group,
          updated_at = CURRENT_TIMESTAMP
      `);
      stmt.run([
        adId, name, imageData, imageFit, adPlacement, startDate, endDate,
        isActive, queueOrder, inQueue, assignedDays,
        actionUrl, actionPhone, actionLabel, sponsorName, sponsorRate,
        companyId, targetGroup
      ], function(err) {
        if (err) return reject(err);
        resolve({
          id: adId,
          name,
          image_data: imageData,
          image_fit: imageFit,
          ad_placement: adPlacement,
          start_date: startDate,
          end_date: endDate,
          is_active: isActive,
          queue_order: queueOrder,
          in_queue: inQueue,
          assigned_days: assignedDays,
          action_url: actionUrl,
          action_phone: actionPhone,
          action_label: actionLabel,
          sponsor_name: sponsorName,
          sponsor_rate_per_view: sponsorRate,
          company_id: companyId,
          target_group: targetGroup
        });
      });
      stmt.finalize();
    });
  } else {
    const data = readFallbackJson();
    if (!data.adsense_ads) data.adsense_ads = [];
    const idx = data.adsense_ads.findIndex(a => a.id === adId);
    const prev = idx >= 0 ? data.adsense_ads[idx] : {};
    const updated = {
      id: adId,
      name,
      image_data: imageData,
      image_fit: imageFit,
      ad_placement: adPlacement,
      start_date: startDate,
      end_date: endDate,
      is_active: isActive,
      queue_order: queueOrder,
      in_queue: inQueue,
      assigned_days: assignedDays,
      action_url: actionUrl,
      action_phone: actionPhone,
      action_label: actionLabel,
      sponsor_name: sponsorName,
      sponsor_rate_per_view: sponsorRate,
      company_id: companyId,
      target_group: targetGroup,
      impressions: prev.impressions || 0,
      clicks: prev.clicks || 0,
      updated_at: new Date().toISOString()
    };
    if (idx >= 0) {
      data.adsense_ads[idx] = updated;
    } else {
      data.adsense_ads.push(updated);
    }
    writeFallbackJson(data);
    return updated;
  }
}

async function setActiveAd(id, isActive = 1) {
  const activeVal = isActive ? 1 : 0;
  if (db) {
    return new Promise((resolve, reject) => {
      db.run('UPDATE adsense_ads SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [activeVal, id], function(err) {
        if (err) return reject(err);
        resolve(true);
      });
    });
  } else {
    const data = readFallbackJson();
    const target = (data.adsense_ads || []).find(a => a.id === id);
    if (target) target.is_active = activeVal;
    writeFallbackJson(data);
    return true;
  }
}

async function deleteAd(id) {
  if (db) {
    return new Promise((resolve, reject) => {
      db.run('DELETE FROM adsense_ads WHERE id = ?', [id], function(err) {
        if (err) return reject(err);
        resolve(this.changes > 0);
      });
    });
  } else {
    const data = readFallbackJson();
    if (data.adsense_ads) {
      data.adsense_ads = data.adsense_ads.filter(a => a.id !== id);
      writeFallbackJson(data);
    }
    return true;
  }
}

async function recordAdImpression(id) {
  if (!id) return false;
  if (db) {
    return new Promise((resolve) => {
      db.run(
        'UPDATE adsense_ads SET impressions = COALESCE(impressions, 0) + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [id],
        function(err) { resolve(!err && this.changes > 0); }
      );
    });
  }
  const data = readFallbackJson();
  const target = (data.adsense_ads || []).find(a => a.id === id);
  if (target) {
    target.impressions = (target.impressions || 0) + 1;
    writeFallbackJson(data);
    return true;
  }
  return false;
}

async function recordAdClick(id) {
  if (!id) return null;
  if (db) {
    return new Promise((resolve) => {
      db.run(
        'UPDATE adsense_ads SET clicks = COALESCE(clicks, 0) + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [id],
        async () => {
          const ad = await getAdById(id).catch(() => null);
          resolve(ad);
        }
      );
    });
  }
  const data = readFallbackJson();
  const target = (data.adsense_ads || []).find(a => a.id === id);
  if (target) {
    target.clicks = (target.clicks || 0) + 1;
    writeFallbackJson(data);
    return target;
  }
  return null;
}

async function getAdAnalytics(companyId = null) {
  const ads = await getAllAds();
  const filtered = companyId && companyId !== 'ALL'
    ? ads.filter(a => !a.company_id || a.company_id === 'ALL' || a.company_id === companyId)
    : ads;

  let totalImpressions = 0;
  let totalClicks = 0;
  let estimatedRevenue = 0;

  const campaigns = filtered.map((a) => {
    const impressions = Number(a.impressions || 0);
    const clicks = Number(a.clicks || 0);
    const rate = Number(a.sponsor_rate_per_view || 0);
    const revenue = Math.round(impressions * rate * 100) / 100;
    const ctr = impressions > 0 ? Math.round((clicks / impressions) * 10000) / 100 : 0;
    totalImpressions += impressions;
    totalClicks += clicks;
    estimatedRevenue += revenue;
    return {
      id: a.id,
      name: a.name,
      sponsor_name: a.sponsor_name || '',
      company_id: a.company_id || 'ALL',
      target_group: a.target_group || 'ALL',
      impressions,
      clicks,
      ctr,
      sponsor_rate_per_view: rate,
      estimatedRevenue: revenue,
      is_active: Boolean(a.is_active)
    };
  });

  const overallCtr = totalImpressions > 0 ? Math.round((totalClicks / totalImpressions) * 10000) / 100 : 0;
  return {
    totalCampaigns: campaigns.length,
    totalImpressions,
    totalClicks,
    overallCtr,
    estimatedRevenue: Math.round(estimatedRevenue * 100) / 100,
    campaigns: campaigns.sort((a, b) => b.impressions - a.impressions)
  };
}

async function getChannelSettings() {
  const master = await getSetting('adsense_master_enabled');
  const whatsapp = await getSetting('adsense_whatsapp_enabled');
  return {
    master_enabled: master !== 'false' && master !== '0',
    whatsapp_enabled: whatsapp !== 'false' && whatsapp !== '0',
    pdf_enabled: false,
    passbook_enabled: false
  };
}

module.exports = {
  getAllAds,
  getAdById,
  getActiveAd,
  getAdQueue,
  updateAdQueueOrder,
  toggleAdInQueue,
  getUpcomingAdSchedule,
  getDocSendCounter,
  advanceDocCounter,
  resetDocCounter,
  saveAd,
  setActiveAd,
  deleteAd,
  getSetting,
  setSetting,
  getChannelSettings,
  recordAdImpression,
  recordAdClick,
  getAdAnalytics,
  DEFAULT_ADSENSE_SEEDS
};
