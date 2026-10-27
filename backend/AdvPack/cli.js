#!/usr/bin/env node
const path = require('path');
const { PfaDbfReader, PfaDataParser, PfaSyncService, AdvSyncEngine, AdvWatcherService } = require('./index');

const command = process.argv[2] || 'scan';
const targetPath = process.argv[3] || 'C:\\pfa91';
const targetCompany = process.argv[4] || null;

console.log('====================================================');
console.log('       ADV - AdvPACK / PFA 9.1 Data & Sync Engine   ');
console.log('====================================================\n');

async function main() {
  switch (command.toLowerCase()) {
    case 'scan': {
      console.log(`[Scanning] Looking for PFA companies in: ${targetPath}`);
      const parser = new PfaDataParser(targetPath);
      const companies = parser.scanCompanies();

      if (companies.length === 0) {
        console.log('No PFA company databases ($s_*.dat) found in directory.');
        return;
      }

      console.log(`Found ${companies.length} PFA Company Database(s):\n`);
      for (const c of companies) {
        console.log(`  Company Code : ${c.companyCode} (Raw: ${c.rawCompCode})`);
        console.log(`  Name         : ${c.name}`);
        console.log(`  GSTIN        : ${c.gstin || 'N/A'}`);
        console.log(`  Year         : ${c.year} (${c.financialYears[0].folderName})`);
        console.log(`  Accounts     : ${c.accounts.length} mapped`);
        console.log(`  Items        : ${c.items.length} mapped`);
        console.log(`  Batches      : ${c.batches.length} mapped`);
        console.log(`  Vouchers     : ${c.vouchers ? c.vouchers.length : 0} mapped`);
        console.log(`  File Size    : ${c.rawSummary.datRecordsCount} DAT records, ${c.rawSummary.bk2Count} BK2 records, ${c.rawSummary.bk4Count} BK4 records`);
        console.log('  ------------------------------------------------');
      }
      break;
    }

    case 'sync': {
      console.log(`[Syncing] Running dedicated ADV synchronization from: ${targetPath}`);
      if (targetCompany) {
        console.log(`Targeting company: ${targetCompany}`);
      }

      const engine = new AdvSyncEngine({ folderPath: targetPath });
      const result = await engine.runSync({
        targetCompanyCode: targetCompany,
        folderPath: targetPath
      });

      console.log(`\nSynchronization Complete! Processed ${result.stats.companiesSynced} company/companies in ${result.stats.durationMs}ms:\n`);
      for (const res of result.results) {
        console.log(`  ✓ Code    : ${res.companyCode}`);
        console.log(`  ✓ Name    : ${res.name}`);
        console.log(`  ✓ GSTIN   : ${res.gstin}`);
        console.log(`  ✓ FY      : ${res.financialYear}`);
        console.log(`  ✓ Synced  : ${res.stats?.accountsSynced || 0} Accounts, ${res.stats?.itemsSynced || 0} Items, ${res.stats?.batchesSynced || 0} Batches, ${res.stats?.vouchersSynced || 0} Vouchers (${res.stats?.receiptsSynced || 0} Receipts, ${res.stats?.paymentsSynced || 0} Payments, ${res.stats?.salesSynced || 0} Sales)`);
        console.log('  ------------------------------------------------');
      }

      break;
    }

    case 'watch': {
      console.log(`[Watching] Starting real-time file watcher on: ${targetPath}`);
      const watcher = new AdvWatcherService(targetPath);
      watcher.start();
      console.log('Watcher active. Press Ctrl+C to terminate.');
      // Keep process alive
      process.on('SIGINT', () => {
        watcher.stop();
        process.exit(0);
      });
      break;
    }

    case 'inspect': {
      const fileToInspect = targetPath.endsWith('.dat') || targetPath.endsWith('.BK2') || targetPath.endsWith('.BK4')
        ? targetPath
        : path.join(targetPath, '$s_26001.dat');

      console.log(`[Inspecting] Binary Schema of: ${fileToInspect}`);
      const reader = new PfaDbfReader(fileToInspect);
      const schema = reader.readSchema();
      console.log('Header:', schema.header);
      console.log('\nField Descriptors:');
      console.table(schema.fields);

      const records = reader.readRecords({ maxRecords: 10 });
      console.log(`\nSample Records (First ${records.length}):`);
      console.log(records);
      break;
    }

    default:
      console.log(`Usage:`);
      console.log(`  node Adv/cli.js scan [folderPath]                - Scan folder for PFA databases`);
      console.log(`  node Adv/cli.js sync [folderPath] [companyCode]  - Sync PFA company into BusySync`);
      console.log(`  node Adv/cli.js watch [folderPath]               - Start real-time background file watcher`);
      console.log(`  node Adv/cli.js inspect [filePath]               - Inspect raw FoxPro DBF schema`);
      break;
  }
}

main().catch(err => {
  console.error('\n[Error]:', err.message);
  process.exit(1);
});
