#!/usr/bin/env node
'use strict';

const path = require('path');
const AdvExportGenerator = require('./advExportGenerator');
const { resolvePrimaryCompanyCode } = require('../../src/utils/companyHelper');
const { getSharedPrisma } = require('../../src/utils/prismaClient');

const args = process.argv.slice(2);
const command = args[0] || 'export';
const companyCodeArg = args[1] || '';
const customOutputDir = args[2] || null;

console.log('================================================================');
console.log('    BUSY ➔ AdvPACK / PFA 9.1 Data Import File Generator        ');
console.log('       Converts BUSY ERP Records to Excel, CSV & XML           ');
console.log('================================================================\n');

async function main() {
  const companyCode = await resolvePrimaryCompanyCode(getSharedPrisma(), companyCodeArg);
  switch (command.toLowerCase()) {
    case 'export': {
      console.log(`[Target Company] : ${companyCode}`);
      const generator = new AdvExportGenerator();
      const startTime = Date.now();
      const manifest = await generator.generateAll(companyCode, customOutputDir);
      const duration = Date.now() - startTime;

      console.log('\n================================================================');
      console.log(`🎉 SUCCESS! Generated AdvPACK Import Files in ${duration}ms:`);
      console.log(`   - Company  : ${manifest.companyName} (${manifest.companyCode})`);
      console.log(`   - Accounts : ${manifest.counts.accounts} records`);
      console.log(`   - Items    : ${manifest.counts.items} records`);
      console.log(`   - Batches  : ${manifest.counts.batches} records`);
      console.log(`   - Vouchers : ${manifest.counts.vouchers} records`);
      console.log('\n📁 Generated File Locations:');
      if (manifest.files.excel) {
        console.log(`   [Excel] : ${manifest.files.excel}`);
      }
      if (manifest.files.xml) {
        console.log(`   [XML]   : ${manifest.files.xml}`);
      }
      if (manifest.files.csv) {
        console.log(`   [CSV]   :`);
        for (const [key, p] of Object.entries(manifest.files.csv)) {
          console.log(`             - ${key.padEnd(10)}: ${p}`);
        }
      }
      console.log('================================================================\n');
      break;
    }

    case 'help':
    default: {
      console.log('Usage:');
      console.log('  node AdvExportGenerator/cli.js export [companyCode] [outputDir]');
      console.log('\nExamples:');
      console.log('  node AdvExportGenerator/cli.js export COMP0001');
      console.log('  node AdvExportGenerator/cli.js export COMP0001 "C:\\pfa91\\Imports"');
      break;
    }
  }
}

main().catch(err => {
  console.error('\n[Error]:', err.message);
  process.exit(1);
});
