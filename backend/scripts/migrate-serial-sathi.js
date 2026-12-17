const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbPath = path.resolve(__dirname, '../prisma/dev.db');
if (!fs.existsSync(dbPath)) {
  console.error('Database file not found at:', dbPath);
  process.exit(1);
}

const db = new sqlite3.Database(dbPath);

const sqlStatements = [
  `CREATE TABLE IF NOT EXISTS ItemSerial (
    id TEXT PRIMARY KEY,
    serialNo TEXT UNIQUE,
    imei2 TEXT,
    itemCode TEXT,
    itemName TEXT NOT NULL,
    companyCode TEXT DEFAULT '',
    brand TEXT,
    category TEXT,
    purchaseVchNo TEXT,
    purchaseDate TEXT,
    supplierName TEXT,
    purchaseRate REAL DEFAULT 0,
    saleVchNo TEXT,
    saleDate TEXT,
    customerName TEXT,
    customerPhone TEXT,
    customerAccountCode TEXT,
    warrantyMonths INTEGER DEFAULT 12,
    warrantyExpiry TEXT,
    status TEXT DEFAULT 'IN_STOCK',
    notes TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS ItemSerial_serialNo_idx ON ItemSerial(serialNo)`,
  `CREATE INDEX IF NOT EXISTS ItemSerial_customerPhone_idx ON ItemSerial(customerPhone)`,
  `CREATE INDEX IF NOT EXISTS ItemSerial_status_idx ON ItemSerial(status)`,
  `CREATE INDEX IF NOT EXISTS ItemSerial_companyCode_idx ON ItemSerial(companyCode)`,

  `CREATE TABLE IF NOT EXISTS SathiLotRegister (
    id TEXT PRIMARY KEY,
    lotNumber TEXT UNIQUE,
    cropName TEXT NOT NULL,
    varietyName TEXT NOT NULL,
    germinationPct REAL,
    geneticPurityPct REAL,
    testDate TEXT,
    validUpto TEXT,
    tagNumber TEXT,
    producerName TEXT,
    companyCode TEXT DEFAULT '',
    totalInwardBags REAL DEFAULT 0,
    totalSoldBags REAL DEFAULT 0,
    closingBags REAL DEFAULT 0,
    rawQrData TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS SathiLotRegister_lotNumber_idx ON SathiLotRegister(lotNumber)`,
  `CREATE INDEX IF NOT EXISTS SathiLotRegister_cropName_idx ON SathiLotRegister(cropName)`
];

db.serialize(() => {
  for (const sql of sqlStatements) {
    db.run(sql, (err) => {
      if (err) {
        console.error('Migration error running:', sql, err.message);
      }
    });
  }
  console.log('✅ SQLite Schema Migration Complete: ItemSerial & SathiLotRegister tables ready.');
});

db.close();
