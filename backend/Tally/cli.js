#!/usr/bin/env node
'use strict';

const { testTallyConnection, listOpenCompanies, syncTallyCompany } = require('./index');

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || '--help';

  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║       BusySync TallyPrime Connector (CLI Tool)        ║');
  console.log('╚═══════════════════════════════════════════════════════╝\n');

  if (command === '--test' || command === '-t') {
    const host = args[1] || '127.0.0.1';
    const port = parseInt(args[2] || '9000', 10);
    console.log(`Pinging TallyPrime at http://${host}:${port}...`);
    const res = await testTallyConnection(host, port);
    console.log('\nResult:');
    console.log(JSON.stringify(res, null, 2));
    process.exit(res.online ? 0 : 1);
  }

  if (command === '--companies' || command === '-c') {
    const host = args[1] || '127.0.0.1';
    const port = parseInt(args[2] || '9000', 10);
    console.log(`Fetching open companies from TallyPrime (${host}:${port})...`);
    try {
      const companies = await listOpenCompanies(host, port);
      console.log(`\nDiscovered ${companies.length} company(ies):`);
      companies.forEach((c, idx) => {
        console.log(`  [${idx + 1}] ${c.name} (${c.companyCode})`);
        if (c.gstin) console.log(`      GSTIN: ${c.gstin}`);
        if (c.address) console.log(`      Address: ${c.address}`);
      });
      process.exit(0);
    } catch (err) {
      console.error(`\nFailed to fetch companies:`, err.message);
      process.exit(1);
    }
  }

  if (command === '--sync' || command === '-s') {
    const companyName = args[1] || null;
    console.log(`Initiating sync from TallyPrime ${companyName ? `for "${companyName}"` : '(Active Company)'}...`);
    try {
      const result = await syncTallyCompany(companyName);
      console.log('\nSync Completed Successfully!');
      console.log(`Duration: ${(result.durationMs / 1000).toFixed(2)}s`);
      console.log(`Stats:`, result.stats);
      process.exit(0);
    } catch (err) {
      console.error('\nSync Failed:', err.message);
      process.exit(1);
    }
  }

  console.log('Usage:');
  console.log('  node cli.js --test [host] [port]         Test connectivity to TallyPrime');
  console.log('  node cli.js --companies [host] [port]    List open companies in Tally');
  console.log('  node cli.js --sync [companyName]         Sync Tally data into BusySync database\n');
}

main().catch(err => {
  console.error('Fatal CLI Error:', err);
  process.exit(1);
});
