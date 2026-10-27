const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const columns = [
    { name: 'busyIncludePassbook', sql: 'ALTER TABLE WhatsappGlobalSetting ADD COLUMN busyIncludePassbook BOOLEAN DEFAULT 1' },
    { name: 'busyPassbookBaseUrl', sql: "ALTER TABLE WhatsappGlobalSetting ADD COLUMN busyPassbookBaseUrl TEXT DEFAULT ''" },
    { name: 'busyAutoAppendPassbook', sql: 'ALTER TABLE WhatsappGlobalSetting ADD COLUMN busyAutoAppendPassbook BOOLEAN DEFAULT 1' },
    { name: 'busyPassbookDefaultLang', sql: "ALTER TABLE WhatsappGlobalSetting ADD COLUMN busyPassbookDefaultLang TEXT DEFAULT 'MARATHI'" }
  ];

  for (const col of columns) {
    try {
      await prisma.$executeRawUnsafe(col.sql);
      console.log(`✔ Added column ${col.name}`);
    } catch (e) {
      console.log(`ℹ Column ${col.name}: ${e.message}`);
    }
  }

  const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
  console.log('Current setting columns:', Object.keys(setting || {}));
}

run()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
