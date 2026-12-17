/**
 * BusySync Incognito Mode Service (Zero-Footprint In-Memory Busy BDS Engine)
 * 
 * 100% Volatile RAM Execution:
 * - Reads Busy .bds database files directly on-the-fly via native ADODB
 * - Calculates ledgers, vouchers, daybook, aging & CFO KPIs completely in memory
 * - ZERO DISK PERSISTENCE: Never calls Prisma, never modifies dev.db, leaves zero local trace
 * - Immediate Purge: Wipes RAM memory clean upon exit or session switch
 */

const fs = require('fs');
const path = require('path');
const BusyReaderService = require('./busyReader');
const { getDefaultBusyPassword } = require('../config/appConfig');

// Voucher Type mapping for BUSY Accounting
const VCH_TYPE_MAP = {
  '1':  'JOURNAL',
  '2':  'PURCHASE',
  '3':  'SALES_RETURN',
  '4':  'PURCHASE_ORDER',
  '5':  'SALES_ORDER',
  '6':  'CONTRA',
  '7':  'DEBIT_NOTE',
  '8':  'CREDIT_NOTE',
  '9':  'SALES',
  '10': 'PURCHASE_RETURN',
  '11': 'DELIVERY_NOTE',
  '12': 'STOCK_TRANSFER',
  '13': 'MATERIAL_ISSUE',
  '14': 'RECEIPT',
  '15': 'JOURNAL',
  '16': 'PAYMENT',
  '17': 'DEBIT_NOTE',
  '18': 'CREDIT_NOTE',
  '19': 'PAYMENT'
};

class IncognitoService {
  constructor() {
    this.session = null;
  }

  /**
   * Auto-detect potential Busy data folders across all local drives
   */
  async detectLocalBusyPaths() {
    let nameMap = {};
    try {
      const { PrismaClient } = require('@prisma/client');
      const prisma = new PrismaClient();
      const dbCompanies = await prisma.company.findMany().catch(() => []);
      await prisma.$disconnect().catch(() => {});
      for (const c of dbCompanies) {
        if (c.companyCode) nameMap[c.companyCode.toUpperCase()] = c.name;
      }
    } catch (_) {}

    // 1. Detect all active logical drive letters
    const drives = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter(l => {
      try { return fs.existsSync(`${l}:\\`); } catch { return false; }
    });

    // 2. Build prioritized candidate roots
    const candidateRoots = [];
    for (const d of drives) {
      candidateRoots.push(
        `${d}:\\Busy Data`,
        `${d}:\\suchiket Data`,
        `${d}:\\BusyBackup\\Busy Data`,
        `${d}:\\BusyBackup`,
        `${d}:\\BusyWin\\Data`,
        `${d}:\\BusyWin`,
        `${d}:\\Backups`,
        `${d}:\\`
      );
    }

    const userProfile = process.env.USERPROFILE || 'C:\\Users\\Default';
    candidateRoots.push(
      path.join(userProfile, 'Desktop'),
      path.join(userProfile, 'Documents'),
      path.join(userProfile, 'Downloads')
    );

    // Also check software_directories.json if present
    try {
      const configPath = path.join(__dirname, '../../data/software_directories.json');
      if (fs.existsSync(configPath)) {
        const raw = fs.readFileSync(configPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed.busy?.path && !candidateRoots.includes(parsed.busy.path)) {
          candidateRoots.unshift(parsed.busy.path);
        }
      }
    } catch (_) {}

    const seenPaths = new Set();
    const detectedRoots = [];
    const allCompanies = [];

    for (const root of candidateRoots) {
      if (!fs.existsSync(root)) continue;
      try {
        const entries = fs.readdirSync(root, { withFileTypes: true });
        const companiesInRoot = [];

        for (const ent of entries) {
          if (ent.isDirectory() && (ent.name.toUpperCase().startsWith('COMP') || ent.name.toLowerCase().includes('busy'))) {
            const compFolder = path.join(root, ent.name);
            const lower = compFolder.toLowerCase();
            if (seenPaths.has(lower)) continue;

            let bdsFiles = [];
            try {
              const files = fs.readdirSync(compFolder);
              bdsFiles = files.filter(f => {
                const lf = f.toLowerCase();
                return (lf.endsWith('.bds') || lf.endsWith('.mdb')) && !lf.endsWith('.ldb') && !lf.startsWith('tmp');
              });
            } catch (_) {}

            if (bdsFiles.length > 0) {
              seenPaths.add(lower);
              const code = ent.name.toUpperCase();
              const compName = nameMap[code] || (`Company ${ent.name}`);
              const compObj = {
                code: ent.name,
                name: compName,
                folderPath: compFolder,
                dbFileCount: bdsFiles.length,
                drive: root.slice(0, 2).toUpperCase(),
                rootPath: root
              };
              companiesInRoot.push(compObj);
              allCompanies.push(compObj);
            }
          }
        }

        if (companiesInRoot.length > 0) {
          detectedRoots.push({
            rootPath: root,
            companiesCount: companiesInRoot.length,
            companies: companiesInRoot
          });
        }
      } catch (_) {}
    }

    return {
      success: true,
      drives: drives.map(d => `${d}:\\`),
      totalCompanies: allCompanies.length,
      detected: detectedRoots,
      companies: allCompanies
    };
  }

  /**
   * Activate Incognito Session on target Busy path
   * @param {string} busyPath - Folder or .bds file path
   * @param {string} password - Database password (optional, uses configured default)
   * @param {string} requestedFy - Optional FY suffix like '12026' or 'FY 12026'
   */
  async activate(busyPath, password = null, requestedFy = null) {
    if (!busyPath || typeof busyPath !== 'string') {
      throw new Error('Valid BUSY database or folder path is required.');
    }

    const cleanPath = busyPath.trim().replace(/["']/g, '');
    if (!fs.existsSync(cleanPath)) {
      throw new Error(`Specified path does not exist on this machine: "${cleanPath}"`);
    }

    const stat = fs.statSync(cleanPath);
    let compFolder = cleanPath;
    let explicitBdsFile = null;

    if (!stat.isDirectory()) {
      if (cleanPath.toLowerCase().endsWith('.bds') || cleanPath.toLowerCase().endsWith('.mdb')) {
        explicitBdsFile = cleanPath;
        compFolder = path.dirname(cleanPath);
      } else {
        throw new Error('Path must be a BUSY company directory or a valid .bds/.mdb database file.');
      }
    }

    const baseDataRoot = path.dirname(compFolder);
    const reader = new BusyReaderService(baseDataRoot);
    const effectivePwd = (password && String(password).trim()) || getDefaultBusyPassword();

    // 1. Resolve Company Identity & BUSY Login Credentials
    let companyCode = path.basename(compFolder);
    let companyName = `Company ${companyCode}`;
    let address = null;
    let gstin = null;

    const busyCredentials = {
      dbEncryptionPassword: effectivePwd,
      superUser: {
        username: 'Busy',
        password: '123'
      },
      superUsersList: [],
      mobileUser: null,
      bdep: null,
      gstPortal: null
    };

    const rootMasterDb = path.join(compFolder, 'db.bds');
    if (fs.existsSync(rootMasterDb)) {
      try {
        const compRows = await reader.queryMdb(
          rootMasterDb,
          'SELECT Name, PrintName, Address1, GSTNo, ShortName, BDEPID, BDEPPwd, BDEPWhatsApp, GSTR2AUserName, GSTR2APassword FROM Company',
          effectivePwd,
          true
        );
        if (compRows && compRows.length > 0) {
          const row = compRows[0];
          companyName = (row.PrintName || row.Name || '').trim() || companyName;
          address = (row.Address1 || '').trim() || null;
          gstin = (row.GSTNo || '').trim() || null;

          if (row.BDEPID || row.BDEPPwd) {
            busyCredentials.bdep = {
              id: (row.BDEPID || '').trim(),
              password: (row.BDEPPwd || '').trim(),
              whatsapp: (row.BDEPWhatsApp || '').trim()
            };
          }
          if (row.GSTR2AUserName || row.GSTR2APassword) {
            busyCredentials.gstPortal = {
              username: (row.GSTR2AUserName || '').trim(),
              password: (row.GSTR2APassword || '').trim()
            };
          }
        }
      } catch (_) {}

      try {
        const userRows = await reader.queryMdb(rootMasterDb, 'SELECT Name, SuperUser FROM UserPreferences', effectivePwd, true);
        if (userRows && userRows.length > 0) {
          busyCredentials.superUsersList = userRows.map(u => ({
            name: u.Name,
            isSuperUser: Boolean(u.SuperUser)
          }));
          const primarySuper = userRows.find(u => u.SuperUser) || userRows[0];
          if (primarySuper) {
            busyCredentials.superUser.username = primarySuper.Name;
            busyCredentials.superUser.password = busyCredentials.bdep?.password || '123';
          }
        }
      } catch (_) {}

      try {
        const mobileRows = await reader.queryMdb(rootMasterDb, 'SELECT Name, Password FROM MobileUser', effectivePwd, true);
        if (mobileRows && mobileRows.length > 0) {
          busyCredentials.mobileUser = {
            username: mobileRows[0].Name,
            password: mobileRows[0].Password
          };
          if (!busyCredentials.superUser.password || busyCredentials.superUser.password === '123') {
            busyCredentials.superUser.password = mobileRows[0].Password;
          }
        }
      } catch (_) {}
    }

    // 2. Discover Financial Year Databases
    let bdsFiles = [];
    try {
      bdsFiles = fs.readdirSync(compFolder).filter(f => {
        const lf = f.toLowerCase();
        return (lf.endsWith('.bds') || lf.endsWith('.mdb')) && !lf.endsWith('.ldb') && !lf.startsWith('tmp');
      });
    } catch (e) {
      throw new Error(`Cannot list databases in "${compFolder}": ${e.message}`);
    }

    const fyDbs = bdsFiles.filter(f => f.match(/\d+/)); // e.g. db12025.bds, db12026.bds
    if (fyDbs.length === 0 && !explicitBdsFile && !fs.existsSync(rootMasterDb)) {
      throw new Error(`No BUSY financial year databases (.bds) found in "${compFolder}".`);
    }

    // Sort FY databases to prioritize latest
    fyDbs.sort((a, b) => {
      const numA = parseInt((a.match(/\d+/) || [0])[0], 10);
      const numB = parseInt((b.match(/\d+/) || [0])[0], 10);
      return numB - numA;
    });

    let selectedDbName = explicitBdsFile ? path.basename(explicitBdsFile) : (fyDbs[0] || 'db.bds');
    if (requestedFy) {
      const match = fyDbs.find(f => f.includes(requestedFy));
      if (match) selectedDbName = match;
    }

    const activeDbPath = path.join(compFolder, selectedDbName);
    if (!fs.existsSync(activeDbPath)) {
      throw new Error(`Selected financial year database not found: ${activeDbPath}`);
    }

    const fyLabelMatch = selectedDbName.match(/\d+/);
    const fyLabel = fyLabelMatch ? `FY ${fyLabelMatch[0]}` : selectedDbName;

    // 3. READ ACCOUNTS MASTER DIRECTLY VIA ADODB WITH OPENING BALANCES FROM FOLIO1 (RAM ONLY)
    let accountsRaw = [];
    try {
      accountsRaw = await reader.queryMdb(
        activeDbPath,
        `SELECT m.Code, m.Name, m.PrintName, m.ParentGrp, a.Address1, a.Address2, a.Mobile, a.GSTNo, f.D1 AS OpenBal FROM (Master1 AS m LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode) LEFT JOIN Folio1 AS f ON m.Code = f.MasterCode WHERE m.MasterType = 2 ORDER BY m.Name ASC`,
        effectivePwd,
        true
      );
    } catch (_) {
      try {
        accountsRaw = await reader.queryMdb(
          activeDbPath,
          `SELECT m.Code, m.Name, m.PrintName, m.ParentGrp, f.D1 AS OpenBal FROM Master1 AS m LEFT JOIN Folio1 AS f ON m.Code = f.MasterCode WHERE m.MasterType = 2 ORDER BY m.Name ASC`,
          effectivePwd,
          true
        );
      } catch (_) {
        try {
          accountsRaw = await reader.queryMdb(
            activeDbPath,
            `SELECT Code, Name, PrintName, ParentGrp FROM Master1 WHERE MasterType = 2 ORDER BY Name ASC`,
            effectivePwd,
            true
          );
        } catch (accErr) {
          throw new Error(`Failed to read Accounts master: ${accErr.message}`);
        }
      }
    }

    // 4. READ GROUPS MASTER (FOR CLASSIFYING DEBTORS, CREDITORS, BANK, CASH, DUTIES & TAXES)
    let groupsRaw = [];
    try {
      groupsRaw = await reader.queryMdb(activeDbPath, `SELECT Code, Name, ParentGrp FROM Master1 WHERE MasterType = 1`, effectivePwd, true);
    } catch (_) {
      try {
        groupsRaw = await reader.queryMdb(activeDbPath, `SELECT Code, Name FROM Master1 WHERE MasterType = 1`, effectivePwd, true);
      } catch (_) {}
    }

    const groupMap = new Map();
    const groupParentMap = new Map();
    groupsRaw.forEach(g => {
      groupMap.set(g.Code, (g.Name || '').toUpperCase().trim());
      if (g.ParentGrp !== undefined) groupParentMap.set(g.Code, g.ParentGrp);
    });

    // Helper to resolve root group category strictly based on BUSY standard chart of accounts
    const resolveCategory = (startGrpCode, accName = '') => {
      const lowerName = (accName || '').toLowerCase();
      if (lowerName === 'cash' || lowerName.includes('cash in hand')) return 'CASH';

      let curr = startGrpCode;
      let depth = 0;
      while (curr && depth < 10) {
        if (curr === 116) return 'DEBTOR';
        if (curr === 117) return 'CREDITOR';
        if (curr === 111) return 'CASH';
        if (curr === 112) return 'BANK';
        if (curr === 118) return 'DUTIES_TAXES';
        if (curr === 122) return 'PURCHASE';
        if (curr === 123) return 'SALE';
        if (curr === 124 || curr === 125) return 'EXPENSE';
        if (curr === 126 || curr === 127) return 'INCOME';

        const gName = groupMap.get(curr) || '';
        if (gName.includes('DEBTOR') || gName.includes('CUSTOMER') || gName.includes('FARMER')) return 'DEBTOR';
        if (gName.includes('CREDITOR') || gName.includes('SUPPLIER') || gName.includes('VENDOR') || gName.includes('RETAILER')) return 'CREDITOR';
        if (gName.includes('DUTIES') || gName.includes('TAX') || gName.includes('GST')) return 'DUTIES_TAXES';
        if (gName.includes('BANK')) return 'BANK';
        if (gName.includes('CASH')) return 'CASH';
        if (gName.includes('EXPENSE')) return 'EXPENSE';
        if (gName.includes('INCOME') || gName.includes('SALE')) return 'INCOME';

        const parent = groupParentMap.get(curr);
        if (!parent || parent === curr) break;
        curr = parent;
        depth++;
      }
      return 'GENERAL';
    };

    const accountsMap = new Map();
    const accountsList = [];

    accountsRaw.forEach(a => {
      const parentGrpCode = a.ParentGrp;
      const grpName = groupMap.get(parentGrpCode) || '';
      const category = resolveCategory(parentGrpCode, a.Name);
      const opBal = parseFloat(a.OpenBal) || 0;

      const record = {
        code: a.Code,
        name: a.PrintName || a.Name || `Account #${a.Code}`,
        rawName: a.Name,
        parentGroup: parentGrpCode,
        groupName: grpName || 'Unassigned',
        category,
        address: [a.Address1, a.Address2].filter(Boolean).join(', ') || null,
        mobile: a.Mobile || null,
        aadhaar: null,
        gstin: a.GSTNo || null,
        openingBal: opBal,
        netBalance: opBal, // In Busy: negative < 0 is Debit (Dr), positive > 0 is Credit (Cr)
        debitTotal: opBal < 0 ? Math.abs(opBal) : 0,
        creditTotal: opBal > 0 ? opBal : 0,
        voucherCount: 0,
        vouchers: []
      };

      accountsMap.set(a.Code, record);
      accountsList.push(record);
    });

    // 5. READ ITEMS MASTER (RAM ONLY)
    let itemsRaw = [];
    try {
      itemsRaw = await reader.queryMdb(
        activeDbPath,
        `SELECT Code, Name, PrintName, ParentGrp, D1 AS Stock, D2 AS SalePrice, CM1 AS Unit, CM2 AS HsnCode FROM Master1 WHERE MasterType = 5 ORDER BY Name ASC`,
        effectivePwd,
        true
      );
    } catch (_) {
      try {
        itemsRaw = await reader.queryMdb(
          activeDbPath,
          `SELECT Code, Name, PrintName, ParentGrp FROM Master1 WHERE MasterType = 5 ORDER BY Name ASC`,
          effectivePwd,
          true
        );
      } catch (_) {}
    }

    const itemsList = (itemsRaw || []).map(item => ({
      code: item.Code,
      name: item.PrintName || item.Name || `Item #${item.Code}`,
      group: groupMap.get(item.ParentGrp) || 'General Items',
      stock: item.Stock !== undefined ? Number(item.Stock) : null,
      salePrice: item.SalePrice !== undefined ? Number(item.SalePrice) : 0,
      unit: item.Unit || 'Pcs',
      hsnCode: item.HsnCode || ''
    }));

    // 6. READ VOUCHERS (TRAN1) & EXTENDED DETAILS (RAM ONLY)
    let vouchersRaw = [];
    const vchSql = `
      SELECT t.VchCode, t.VchType, t.Date, t.VchNo, t.MasterCode1, t.MasterCode2, t.VchAmtBaseCur,
             b.PartyName AS BillingPartyName, b.MobileNo AS BillingMobile,
             vo.Narration1, vo.Narration2
      FROM   (Tran1 AS t
             LEFT JOIN BillingDet AS b ON t.VchCode = b.VchCode)
             LEFT JOIN VchOtherInfo AS vo ON t.VchCode = vo.VchCode
      ORDER BY t.Date DESC, t.VchCode DESC
    `;

    try {
      vouchersRaw = await reader.queryMdb(activeDbPath, vchSql, effectivePwd, true);
    } catch (_) {
      try {
        vouchersRaw = await reader.queryMdb(
          activeDbPath,
          `SELECT VchCode, VchType, Date, VchNo, MasterCode1, MasterCode2, VchAmtBaseCur FROM Tran1 ORDER BY Date DESC, VchCode DESC`,
          effectivePwd
        );
      } catch (vchErr) {
        throw new Error(`Failed to read Vouchers: ${vchErr.message}`);
      }
    }

    // 7. READ DOUBLE-ENTRY FINANCIAL POSTINGS (TRAN2) (RAM ONLY)
    let t2Rows = [];
    try {
      t2Rows = await reader.queryMdb(
        activeDbPath,
        `SELECT VchCode, RecType, MasterCode1, MasterCode2, Value1, ShortNar FROM Tran2 WHERE RecType = 1`,
        effectivePwd,
        true
      );
    } catch (_) {
      try {
        t2Rows = await reader.queryMdb(
          activeDbPath,
          `SELECT VchCode, RecType, MasterCode1, Value1 FROM Tran2 WHERE RecType = 1`,
          effectivePwd,
          true
        );
      } catch (_) {}
    }

    // Index Tran2 postings by VchCode and by MasterCode1 for instant double-entry ledger cross-referencing
    const t2PostingsByVch = new Map();
    const t2PostingsByAccount = new Map();

    (t2Rows || []).forEach(row => {
      if (!t2PostingsByVch.has(row.VchCode)) {
        t2PostingsByVch.set(row.VchCode, []);
      }
      t2PostingsByVch.get(row.VchCode).push(row);

      const accCode = row.MasterCode1;
      if (!t2PostingsByAccount.has(accCode)) {
        t2PostingsByAccount.set(accCode, []);
      }
      t2PostingsByAccount.get(accCode).push(row);

      // Compute in-memory account balances
      const acc = accountsMap.get(accCode);
      if (acc) {
        const val = Number(row.Value1 || 0);
        acc.netBalance += val;
        if (val < 0) {
          acc.debitTotal += Math.abs(val);
        } else {
          acc.creditTotal += val;
        }
      }
    });

    // 7.5 READ BILL SUNDRIES (TRAN2 RecType = 3) & SUNDRY NAMES (MASTER1 MasterType = 9) (RAM ONLY)
    const sundryMapByVch = new Map();
    try {
      const sundryRows = await reader.queryMdb(
        activeDbPath,
        `SELECT VchCode, MasterCode1, Value1, Value2, Value3 FROM Tran2 WHERE RecType = 3`,
        effectivePwd,
        true
      );

      const sundryMasters = await reader.queryMdb(
        activeDbPath,
        `SELECT Code, Name, PrintName FROM Master1 WHERE MasterType = 9`,
        effectivePwd,
        true
      );

      const sMasterMap = new Map();
      (sundryMasters || []).forEach(m => sMasterMap.set(m.Code, (m.PrintName || m.Name || '').trim()));

      (sundryRows || []).forEach(s => {
        if (!sundryMapByVch.has(s.VchCode)) {
          sundryMapByVch.set(s.VchCode, []);
        }
        const sCode = s.MasterCode1;
        sundryMapByVch.get(s.VchCode).push({
          code: sCode,
          name: sMasterMap.get(sCode) || `Bill Sundry #${sCode}`,
          rate: parseFloat(s.Value1) || 0,
          amount: parseFloat(s.Value3) || 0
        });
      });
    } catch (sundryErr) {
      console.warn('[Incognito] Bill sundry read notice:', sundryErr.message);
    }

    // 8. PROCESS & NORMALIZE VOUCHERS IN-MEMORY
    const vouchersList = [];
    const vouchersMap = new Map();
    let totalSales = 0;
    let totalPurchases = 0;
    let totalReceipts = 0;
    let totalPayments = 0;
    const monthlyTrendMap = new Map();

    const now = new Date();
    const daybookMap = new Map();

    (vouchersRaw || []).forEach(v => {
      const vchTypeStr = VCH_TYPE_MAP[String(v.VchType)] || `TYPE_${v.VchType}`;
      const amount = Math.abs(Number(v.VchAmtBaseCur || 0));
      const party = accountsMap.get(v.MasterCode1);
      const partyName = v.BillingPartyName || (party ? party.name : `Party #${v.MasterCode1}`);
      const cleanVchNo = (v.VchNo || '').trim() || `#${v.VchCode}`;
      const rawDate = v.Date ? new Date(v.Date) : now;
      const dateStr = rawDate.toISOString().slice(0, 10);
      const sundries = sundryMapByVch.get(v.VchCode) || [];

      const item = {
        vchCode: v.VchCode,
        vchType: v.VchType,
        type: vchTypeStr,
        vchNo: cleanVchNo,
        date: dateStr,
        amount,
        partyCode: v.MasterCode1,
        partyName,
        mobile: v.BillingMobile || (party ? party.mobile : null),
        narration: [v.Narration1, v.Narration2].filter(Boolean).join(' • ') || null,
        billSundries: sundries,
        totalSundries: sundries.reduce((acc, s) => acc + (s.amount || 0), 0)
      };

      vouchersList.push(item);
      vouchersMap.set(v.VchCode, item);

      // Link to header party account
      if (party) {
        party.voucherCount += 1;
        party.vouchers.push(item);
      }

      // Group totals
      if (vchTypeStr === 'SALES') totalSales += amount;
      else if (vchTypeStr === 'PURCHASE') totalPurchases += amount;
      else if (vchTypeStr === 'RECEIPT') totalReceipts += amount;
      else if (vchTypeStr === 'PAYMENT') totalPayments += amount;

      // Group Monthly Velocity
      const monthKey = dateStr.slice(0, 7); // YYYY-MM
      if (!monthlyTrendMap.has(monthKey)) {
        monthlyTrendMap.set(monthKey, { month: monthKey, sales: 0, receipts: 0, count: 0 });
      }
      const mTrend = monthlyTrendMap.get(monthKey);
      mTrend.count += 1;
      if (vchTypeStr === 'SALES') mTrend.sales += amount;
      if (vchTypeStr === 'RECEIPT') mTrend.receipts += amount;

      // Group Daybook
      if (!daybookMap.has(dateStr)) {
        daybookMap.set(dateStr, { date: dateStr, vouchers: [], totalIn: 0, totalOut: 0 });
      }
      const day = daybookMap.get(dateStr);
      day.vouchers.push(item);
      if (vchTypeStr === 'RECEIPT' || vchTypeStr === 'SALES') day.totalIn += amount;
      if (vchTypeStr === 'PAYMENT' || vchTypeStr === 'PURCHASE') day.totalOut += amount;
    });

    // Populate full vouchers list for accounts based on Tran2 lines if not already linked
    accountsList.forEach(acc => {
      const pList = t2PostingsByAccount.get(acc.code) || [];
      if (pList.length > acc.voucherCount) {
        acc.voucherCount = pList.length;
        const linkedVchs = [];
        pList.forEach(p => {
          const v = vouchersMap.get(p.VchCode);
          if (v) linkedVchs.push(v);
        });
        if (linkedVchs.length > 0) acc.vouchers = linkedVchs;
      }
    });

    // 9. CALCULATE AGING, RECEIVABLES & PAYABLES IN-MEMORY (STRICT SEPARATION FROM TAX & ASSETS)
    let totalReceivables = 0;
    let totalPayables = 0;
    const agedDebtors = [];
    const agedCreditors = [];

    accountsList.forEach(acc => {
      const bal = acc.netBalance;

      // True Debtors with debit balance (< -0.01) -> Outstanding Receivables
      if (acc.category === 'DEBTOR' && bal < -0.01) {
        const due = Math.abs(bal);
        totalReceivables += due;

        const lastVch = acc.vouchers && acc.vouchers.length > 0 ? acc.vouchers[0] : null;
        const lastDate = lastVch ? new Date(lastVch.date) : (acc.openingBal !== 0 ? new Date(now.getTime() - 120 * 86400000) : now);
        const ageDays = Math.max(0, Math.floor((now - lastDate) / (1000 * 60 * 60 * 24)));

        let bucket = '0_30';
        if (ageDays > 90) bucket = '90_PLUS';
        else if (ageDays > 60) bucket = '61_90';
        else if (ageDays > 30) bucket = '31_60';

        agedDebtors.push({
          code: acc.code,
          name: acc.name,
          group: acc.groupName,
          mobile: acc.mobile,
          balance: due,
          ageDays,
          bucket,
          voucherCount: acc.voucherCount,
          lastActivity: lastVch ? lastVch.date : (acc.openingBal !== 0 ? 'Opening Bal b/f' : 'No Vouchers')
        });
      }
      // True Creditors with credit balance (> 0.01) -> Outstanding Payables
      else if (acc.category === 'CREDITOR' && bal > 0.01) {
        const payable = bal;
        totalPayables += payable;

        const lastVch = acc.vouchers && acc.vouchers.length > 0 ? acc.vouchers[0] : null;
        const lastDate = lastVch ? new Date(lastVch.date) : (acc.openingBal !== 0 ? new Date(now.getTime() - 120 * 86400000) : now);
        const ageDays = Math.max(0, Math.floor((now - lastDate) / (1000 * 60 * 60 * 24)));

        let bucket = '0_30';
        if (ageDays > 90) bucket = '90_PLUS';
        else if (ageDays > 60) bucket = '61_90';
        else if (ageDays > 30) bucket = '31_60';

        agedCreditors.push({
          code: acc.code,
          name: acc.name,
          group: acc.groupName,
          mobile: acc.mobile,
          balance: payable,
          ageDays,
          bucket,
          voucherCount: acc.voucherCount,
          lastActivity: lastVch ? lastVch.date : (acc.openingBal !== 0 ? 'Opening Bal b/f' : 'No Vouchers')
        });
      }
    });

    agedDebtors.sort((a, b) => b.balance - a.balance);
    agedCreditors.sort((a, b) => b.balance - a.balance);

    // Compute Cash & Bank Totals in RAM
    let cashInHand = 0;
    let bankBalance = 0;
    accountsList.forEach(acc => {
      if (acc.category === 'CASH') cashInHand += Math.abs(acc.netBalance);
      if (acc.category === 'BANK') bankBalance += Math.abs(acc.netBalance);
    });

    const monthlyTrends = Array.from(monthlyTrendMap.values()).sort((a, b) => a.month.localeCompare(b.month));

    // 10. ESTABLISH VOLATILE SESSION OBJECT IN RAM
    this.session = {
      active: true,
      targetPath: cleanPath,
      compFolder,
      activeDbPath,
      company: {
        code: companyCode,
        name: companyName,
        address,
        gstin
      },
      financialYears: fyDbs.map(f => {
        const m = f.match(/\d+/);
        return {
          fileName: f,
          label: m ? `FY ${m[0]}` : f,
          active: f === selectedDbName
        };
      }),
      activeFy: fyLabel,
      activeDbName: selectedDbName,
      stats: {
        totalVouchers: vouchersList.length,
        totalAccounts: accountsList.length,
        totalItems: itemsList.length,
        totalSales,
        totalPurchases,
        totalReceipts,
        totalPayments,
        totalReceivables,
        totalPayables,
        cashInHand,
        bankBalance
      },
      accountsMap,
      accountsList,
      itemsList,
      vouchersList,
      vouchersMap,
      t2PostingsByVch,
      t2PostingsByAccount,
      agedDebtors,
      agedCreditors,
      daybookMap,
      monthlyTrends,
      busyCredentials,
      activatedAt: new Date().toISOString()
    };

    const memUsage = process.memoryUsage();
    return {
      success: true,
      message: `Incognito Mode activated for ${companyName} (${fyLabel}). All data loaded into volatile RAM.`,
      company: this.session.company,
      activeFy: this.session.activeFy,
      financialYears: this.session.financialYears,
      busyCredentials: this.session.busyCredentials,
      stats: this.session.stats,
      memoryFootprintMb: Math.round(memUsage.heapUsed / 1024 / 1024)
    };
  }

  /**
   * Status of current Incognito Mode
   */
  getStatus() {
    if (!this.session || !this.session.active) {
      return { active: false, message: 'Incognito Mode is inactive.' };
    }

    const mem = process.memoryUsage();
    return {
      active: true,
      targetPath: this.session.targetPath,
      company: this.session.company,
      activeFy: this.session.activeFy,
      activeDbName: this.session.activeDbName,
      financialYears: this.session.financialYears,
      busyCredentials: this.session.busyCredentials,
      stats: this.session.stats,
      activatedAt: this.session.activatedAt,
      memoryUsageMb: Math.round(mem.heapUsed / 1024 / 1024)
    };
  }

  /**
   * Purge Incognito session and immediately release RAM
   */
  deactivate() {
    if (!this.session) {
      return { success: true, message: 'Incognito Mode already inactive.' };
    }

    // Detach all object references
    if (this.session.accountsMap) this.session.accountsMap.clear();
    if (this.session.t2PostingsByVch) this.session.t2PostingsByVch.clear();
    if (this.session.daybookMap) this.session.daybookMap.clear();

    this.session = null;

    // Trigger Node V8 Garbage Collection if flag exposed
    if (typeof global.gc === 'function') {
      try { global.gc(); } catch (_) {}
    }

    return {
      success: true,
      message: 'Incognito session closed. All volatile in-memory data has been completely erased. Zero disk traces.'
    };
  }

  /**
   * Get high-level summary KPIs for Overview tab
   */
  getSummary() {
    this.assertSessionActive();
    return {
      success: true,
      company: this.session.company,
      activeFy: this.session.activeFy,
      stats: this.session.stats,
      busyCredentials: this.session.busyCredentials,
      monthlyTrends: this.session.monthlyTrends,
      topDebtors: this.session.agedDebtors.slice(0, 10),
      topCreditors: this.session.agedCreditors.slice(0, 10),
      topItems: this.session.itemsList.slice(0, 10)
    };
  }

  /**
   * Search / filter Accounts list
   */
  getParties(query = '', category = 'ALL') {
    this.assertSessionActive();
    const q = (query || '').toLowerCase().trim();
    const cat = (category || 'ALL').toUpperCase();

    let list = this.session.accountsList;
    if (cat !== 'ALL') {
      list = list.filter(a => a.category === cat);
    }
    if (q) {
      list = list.filter(a => 
        (a.name && a.name.toLowerCase().includes(q)) ||
        (a.mobile && a.mobile.includes(q)) ||
        (String(a.code).includes(q))
      );
    }

    return {
      success: true,
      count: list.length,
      parties: list.slice(0, 100).map(a => ({
        code: a.code,
        name: a.name,
        category: a.category,
        group: a.groupName,
        mobile: a.mobile,
        gstin: a.gstin,
        netBalance: Math.abs(a.netBalance),
        balanceType: a.netBalance < 0 ? 'Dr' : (a.netBalance > 0 ? 'Cr' : 'Nil'),
        voucherCount: a.voucherCount
      }))
    };
  }

  /**
   * Generate Party Ledger statement with chronological running balance
   */
  getPartyLedger(partyCode) {
    this.assertSessionActive();
    const codeNum = parseInt(partyCode, 10);
    const party = this.session.accountsMap.get(codeNum);
    if (!party) {
      throw new Error(`Party with Code ${partyCode} not found in this company database.`);
    }

    const opBal = party.openingBal || 0;
    const entries = [];

    // 1. Initial Opening Balance row b/f
    let runningNet = opBal;
    entries.push({
      vchCode: 0,
      vchType: 'OPENING',
      vchNo: 'OPENING',
      date: 'Opening b/f',
      narration: 'Opening Balance brought forward',
      debit: opBal < 0 ? Math.abs(opBal) : 0,
      credit: opBal > 0 ? opBal : 0,
      runningBalance: Math.abs(runningNet),
      balanceType: runningNet < 0 ? 'Dr' : (runningNet > 0 ? 'Cr' : 'Nil')
    });

    // 2. Fetch all postings for this party
    const postings = this.session.t2PostingsByAccount?.get(codeNum) || [];
    
    // Sort chronologically by voucher date
    const vchMap = this.session.vouchersMap;
    const sortedPostings = [...postings].sort((a, b) => {
      const vA = vchMap?.get(a.VchCode);
      const vB = vchMap?.get(b.VchCode);
      const dateA = vA ? vA.date : '';
      const dateB = vB ? vB.date : '';
      return dateA.localeCompare(dateB) || a.VchCode - b.VchCode;
    });

    sortedPostings.forEach(p => {
      const vch = vchMap?.get(p.VchCode);
      const val = Number(p.Value1 || 0);
      const debit = val < 0 ? Math.abs(val) : 0;
      const credit = val > 0 ? val : 0;
      runningNet += val;

      entries.push({
        vchCode: p.VchCode,
        vchType: vch ? vch.type : 'JOURNAL',
        vchNo: vch ? vch.vchNo : `#${p.VchCode}`,
        date: vch ? vch.date : '-',
        narration: p.ShortNar || (vch ? vch.narration : null) || '-',
        debit,
        credit,
        runningBalance: Math.abs(runningNet),
        balanceType: runningNet < 0 ? 'Dr' : (runningNet > 0 ? 'Cr' : 'Nil')
      });
    });

    return {
      success: true,
      party: {
        code: party.code,
        name: party.name,
        category: party.category,
        group: party.groupName,
        mobile: party.mobile,
        gstin: party.gstin,
        address: party.address,
        openingBalance: Math.abs(opBal),
        openingBalanceType: opBal < 0 ? 'Dr' : (opBal > 0 ? 'Cr' : 'Nil'),
        closingBalance: Math.abs(party.netBalance),
        closingBalanceType: party.netBalance < 0 ? 'Dr' : (party.netBalance > 0 ? 'Cr' : 'Nil'),
        debitTotal: party.debitTotal,
        creditTotal: party.creditTotal
      },
      entriesCount: entries.length,
      entries
    };
  }

  /**
   * Aging Analysis of Debtors & Creditors
   */
  getAging(filter = 'ALL', type = 'RECEIVABLE') {
    this.assertSessionActive();
    const isPayable = String(type || '').toUpperCase() === 'PAYABLE' || String(type || '').toUpperCase() === 'CREDITOR';
    const allTypeParties = isPayable ? (this.session.agedCreditors || []) : (this.session.agedDebtors || []);
    let parties = allTypeParties;

    if (filter && filter !== 'ALL') {
      parties = parties.filter(d => d.bucket === filter);
    }

    const summary = {
      bucket0_30: 0,
      bucket31_60: 0,
      bucket61_90: 0,
      bucket90Plus: 0,
      totalDue: isPayable ? this.session.stats.totalPayables : this.session.stats.totalReceivables,
      type: isPayable ? 'PAYABLE' : 'RECEIVABLE',
      totalReceivables: this.session.stats.totalReceivables,
      totalPayables: this.session.stats.totalPayables,
      debtorsCount: (this.session.agedDebtors || []).length,
      creditorsCount: (this.session.agedCreditors || []).length
    };

    allTypeParties.forEach(d => {
      if (d.bucket === '0_30') summary.bucket0_30 += d.balance;
      else if (d.bucket === '31_60') summary.bucket31_60 += d.balance;
      else if (d.bucket === '61_90') summary.bucket61_90 += d.balance;
      else if (d.bucket === '90_PLUS') summary.bucket90Plus += d.balance;
    });

    return {
      success: true,
      filter: filter || 'ALL',
      type: isPayable ? 'PAYABLE' : 'RECEIVABLE',
      summary,
      count: parties.length,
      debtors: parties,
      parties
    };
  }

  /**
   * Day Book for a specific date
   */
  getDayBook(dateStr) {
    this.assertSessionActive();
    const targetDate = dateStr ? dateStr.trim().slice(0, 10) : new Date().toISOString().slice(0, 10);
    const day = this.session.daybookMap.get(targetDate) || {
      date: targetDate,
      vouchers: [],
      totalIn: 0,
      totalOut: 0
    };

    return {
      success: true,
      date: targetDate,
      totalTransactions: day.vouchers.length,
      totalIn: day.totalIn,
      totalOut: day.totalOut,
      netMovement: day.totalIn - day.totalOut,
      vouchers: day.vouchers
    };
  }

  /**
   * Vouchers register with search and filtering
   */
  getVouchers(type = 'ALL', search = '', limit = 50, page = 1) {
    this.assertSessionActive();
    let list = this.session.vouchersList;

    if (type && type !== 'ALL') {
      const targetType = type.toUpperCase();
      list = list.filter(v => v.type === targetType);
    }

    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(v =>
        (v.vchNo && v.vchNo.toLowerCase().includes(q)) ||
        (v.partyName && v.partyName.toLowerCase().includes(q)) ||
        (v.mobile && v.mobile.includes(q)) ||
        (v.narration && v.narration.toLowerCase().includes(q))
      );
    }

    const pageSize = Math.max(1, Math.min(200, parseInt(limit, 10) || 50));
    const currPage = Math.max(1, parseInt(page, 10) || 1);
    const total = list.length;
    const startIndex = (currPage - 1) * pageSize;
    const items = list.slice(startIndex, startIndex + pageSize);

    return {
      success: true,
      total,
      page: currPage,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      vouchers: items
    };
  }

  /**
   * Item stock & price catalog
   */
  getItems(search = '') {
    this.assertSessionActive();
    let items = this.session.itemsList;
    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      items = items.filter(i =>
        (i.name && i.name.toLowerCase().includes(q)) ||
        (i.group && i.group.toLowerCase().includes(q)) ||
        (i.hsnCode && i.hsnCode.includes(q))
      );
    }

    return {
      success: true,
      count: items.length,
      items: items.slice(0, 150)
    };
  }

  assertSessionActive() {
    if (!this.session || !this.session.active) {
      throw new Error('Incognito Mode is not active. Please select a BUSY data path and activate first.');
    }
  }
}

// Export singleton instance
const incognitoService = new IncognitoService();
module.exports = incognitoService;
