const path = require('path');
const { PrismaClient } = require(path.resolve(__dirname, '..', 'node_modules', '@prisma', 'client'));
const prisma = new PrismaClient();

async function run() {
  const columns = [
    { name: 'warmupEnabled', sql: 'ALTER TABLE WhatsappGlobalSetting ADD COLUMN warmupEnabled BOOLEAN DEFAULT 1' },
    { name: 'warmupStartDate', sql: "ALTER TABLE WhatsappGlobalSetting ADD COLUMN warmupStartDate TEXT DEFAULT ''" },
    { name: 'warmupCurrentDay', sql: 'ALTER TABLE WhatsappGlobalSetting ADD COLUMN warmupCurrentDay INTEGER DEFAULT 1' },
    { name: 'warmupCustomCeiling', sql: 'ALTER TABLE WhatsappGlobalSetting ADD COLUMN warmupCustomCeiling INTEGER DEFAULT 1000' },
    { name: 'spintaxAiEnabled', sql: 'ALTER TABLE WhatsappGlobalSetting ADD COLUMN spintaxAiEnabled BOOLEAN DEFAULT 1' }
  ];

  for (const col of columns) {
    try {
      await prisma.$executeRawUnsafe(col.sql);
      console.log(`✔ Added column ${col.name}`);
    } catch (e) {
      console.log(`ℹ Column ${col.name}: ${e.message}`);
    }
  }

  // Set default minDelaySeconds to 4 and maxDelaySeconds to 14 if they were at 15 and 45
  try {
    await prisma.$executeRawUnsafe(`
      UPDATE WhatsappGlobalSetting 
      SET minDelaySeconds = 4, maxDelaySeconds = 14 
      WHERE minDelaySeconds = 15 AND maxDelaySeconds = 45
    `);
    console.log('✔ Updated default delay jitter range to 4-14 seconds');
  } catch (e) {
    console.log('ℹ Delay update notice:', e.message);
  }

  // Ensure warmupStartDate is set if empty
  try {
    const nowIso = new Date().toISOString();
    await prisma.$executeRawUnsafe(`
      UPDATE WhatsappGlobalSetting 
      SET warmupStartDate = ? 
      WHERE warmupStartDate IS NULL OR warmupStartDate = ''
    `, nowIso);
    console.log('✔ Initialized warmupStartDate to current time');
  } catch (e) {
    console.log('ℹ warmupStartDate init notice:', e.message);
  }

  const tableInfo = await prisma.$queryRawUnsafe("PRAGMA table_info(WhatsappGlobalSetting)");
  console.log('All anti-ban columns:');
  tableInfo.filter(c => c.name.toLowerCase().includes('warmup') || c.name.toLowerCase().includes('delay') || c.name.toLowerCase().includes('spintax')).forEach(c => {
    console.log(`  - ${c.name} (${c.type}, default: ${c.dflt_value})`);
  });
}

run()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

