#!/usr/bin/env node
'use strict';

const AdvDataInjector = require('./advDataInjector');
const { resolvePrimaryCompanyCode } = require('../../src/utils/companyHelper');
const { getSharedPrisma } = require('../../src/utils/prismaClient');

const args = process.argv.slice(2);
const sourceCompanyArg = args[0] || '';
const targetCompany = args[1] || '';
const limit = args[2] ? parseInt(args[2], 10) : null;

console.log('================================================================');
console.log('     BUSY ➔ AdvPACK / PFA 9.1 Direct Database Injector          ');
console.log('       Injects Masters & Balances Directly into DBF Tables      ');
console.log('================================================================\n');

async function main() {
  const sourceCompany = await resolvePrimaryCompanyCode(getSharedPrisma(), sourceCompanyArg);
  if (!targetCompany) {
    console.error('Usage: node cli.js <sourceCompanyCode> <targetAdvCompanyCode> [limit]');
    process.exit(1);
  }
  console.log(`Source BUSY Company : ${sourceCompany}`);
  console.log(`Target AdvPACK Code  : ${targetCompany}`);
  if (limit) console.log(`Limit               : ${limit} records`);

  const injector = new AdvDataInjector();
  const startTime = Date.now();
  const result = await injector.injectData(sourceCompany, targetCompany, limit);
  const duration = Date.now() - startTime;

  console.log('\n================================================================');
  console.log(`🎉 INJECTION SUCCESSFUL in ${duration}ms:`);
  console.log(`   - Accounts Injected : ${result.accountsAdded}`);
  console.log(`   - Items Injected    : ${result.itemsAdded}`);
  console.log(`   - Total DAT Records : ${result.totalDatRecords}`);
  console.log(`   - Total BK2 Records : ${result.totalBk2Records}`);
  console.log(`   - Total BK4 Records : ${result.totalBk4Records}`);
  console.log('================================================================\n');
}

main().catch(err => {
  console.error('\n[Error]:', err.message);
  process.exit(1);
});
