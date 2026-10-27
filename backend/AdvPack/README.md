# Adv - AdvPACK / PFA 9.1 Dedicated Integration & Sync Suite

The `Adv` folder houses the dedicated, standalone integration engine for **AdvPACK / PFA 9.1** accounting software. It operates with a fully isolated binary parser, an independent sync process, real-time file watcher, and dedicated REST APIs.

---

## 📁 Dedicated Folder Structure

```
Adv/
├── pfaDbfReader.js        # Pure binary Visual FoxPro / dBASE DBF stream reader (no OLEDB required)
├── pfaDataParser.js       # High-level PFA company data extractor ($s_*.dat, .BK2, .BK4)
├── pfaSyncService.js      # BusySync SQLite & local Data directory synchronization bridge
├── advSyncEngine.js       # Dedicated ADV sync engine with isolated locking & progress events
├── advWatcherService.js   # Real-time background file watcher for sub-second auto-sync
├── advRoutes.js           # Dedicated Express API routes (/api/adv/status, /companies, /sync)
├── AdvConnectorPanel.jsx  # Frontend UI connector panel component
├── cli.js                 # Standalone CLI tool for scanning, syncing, watching, and inspecting
├── index.js               # Unified module export
└── README.md              # Documentation & usage guide
```

---

## ⚡ Why ADV Has a Dedicated Sync Process

1. **Format Differences**: AdvPACK / PFA 9.1 uses FoxPro binary tables (`$s_*.dat`), whereas BUSY ERP uses Microsoft Access `.mdb`/`.bds` databases.
2. **Sub-second Performance**: Reading FoxPro binary streams in Node.js takes **< 100 milliseconds**, completely bypassing heavy Access OleDB drivers.
3. **Zero Lock Contention**: `AdvSyncEngine` maintains its own sync state (`AdvSyncEngine.isSyncing`), meaning BUSY sync and ADV sync **never block each other**.
4. **Independent File Watcher**: `advWatcherService.js` specifically watches `C:\pfa91` for changes to `$s_*.dat`, `$S_*.BK2`, and `$S_*.BK4` and syncs immediately.

---

## 🚀 CLI Commands

### 1. Scan for PFA companies
```bash
node Adv/cli.js scan C:\pfa91
```

### 2. Synchronize ADV data into BusySync
```bash
node Adv/cli.js sync C:\pfa91
# Or target a single company:
node Adv/cli.js sync C:\pfa91 PFA_26001
```

### 3. Start real-time file watcher
```bash
node Adv/cli.js watch C:\pfa91
```

### 4. Inspect binary schema of any FoxPro table
```bash
node Adv/cli.js inspect C:\pfa91\$s_26001.dat
```

---

## 🌐 Dedicated REST API (`/api/adv`)

- `GET  /api/adv/status`         - Check connection, directory status, DBF count, and active sync state
- `GET  /api/adv/companies`      - List discovered ADV companies with account, item, and batch counts
- `POST /api/adv/sync`           - Trigger dedicated ADV sync (`{ folderPath, companyCode, isAsync }`)
- `GET  /api/adv/sync-progress`  - Real-time sync progress status
- `POST /api/adv/sync-reset`     - Reset any stale ADV sync locks
- `GET  /api/adv/stats`          - Get last sync summary metrics

---

## 💻 Programmatic Usage

```javascript
const { AdvSyncEngine, AdvWatcherService, PfaDataParser, PfaSyncService } = require('./Adv');

// 1. Run sync
const engine = new AdvSyncEngine({ folderPath: 'C:\\pfa91' });
await engine.runSync({ targetCompanyCode: 'PFA_26001' });

// 2. Start real-time watcher
const watcher = new AdvWatcherService('C:\\pfa91');
watcher.start();
```
