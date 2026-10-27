const fs = require('fs');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    file = dir + '/' + file;
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) { 
      results = results.concat(walk(file));
    } else { 
      if (file.endsWith('.jsx')) results.push(file);
    }
  });
  return results;
}

const files = walk('src');
let hoistedCount = 0;

const funcsToHoist = [
  'fetchPurchaseData', 'fetchAllData', 'fetchTransactions', 'fetchLogs', 'fetchStockMovement', 
  'fetchSalesData', 'fetchCashFlowData', 'fetchSupplierData', 'fetchSettings', 'fetchData', 
  'fetchBillData', 'fetchOutstandingData', 'fetchStatus', 'fetchPreferences', 'fetchPassbookData', 
  'fetchBusyReformatSettings', 'fetchPassbookSamples', 'fetchTunnelStatus',
  'getGroupInfo', 'runCalculation', 'handleInstallPwa', 'handleFetchCrmImagePreview'
];

files.forEach(file => {
  let c = fs.readFileSync(file, 'utf8');
  let changed = false;
  
  funcsToHoist.forEach(fn => {
    const regexAsync = new RegExp('const\\\\s+' + fn + '\\\\s*=\\\\s*async\\\\s*\\\\(\\\\)\\\\s*=>\\\\s*{', 'g');
    const regexSync = new RegExp('const\\\\s+' + fn + '\\\\s*=\\\\s*\\\\(\\\\)\\\\s*=>\\\\s*{', 'g');
    
    // Wait, wait... in a normal string, \s needs to be \\s.
    const reAsync = new RegExp('const\\s+' + fn + '\\s*=\\s*async\\s*\\([^)]*\\)\\s*=>\\s*{', 'g');
    const reSync = new RegExp('const\\s+' + fn + '\\s*=\\s*\\([^)]*\\)\\s*=>\\s*{', 'g');

    if (c.match(reAsync)) {
       c = c.replace(reAsync, (match) => {
         // keep args
         const args = match.match(/async\s*\((.*?)\)/)[1];
         return `async function ${fn}(${args}) {`;
       });
       changed = true;
    } else if (c.match(reSync)) {
       c = c.replace(reSync, (match) => {
         const args = match.match(/\((.*?)\)/)[1];
         return `function ${fn}(${args}) {`;
       });
       changed = true;
    }
  });

  if (changed) {
    fs.writeFileSync(file, c);
    hoistedCount++;
  }
});

console.log('Hoisted functions in ' + hoistedCount + ' files.');
