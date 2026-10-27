const path = require('path');
const { buildInstallerExe } = require('./backend/src/services/installerBuilder');

console.log('========================================================');
console.log(' BusySync v1.3.1 ERP - Automated Packaging & EXE Builder');
console.log('========================================================\n');

(async () => {
  try {
    const result = await buildInstallerExe();
    console.log('\n========================================================');
    console.log(' SUCCESS: Executable (.exe) and Package Built Successfully!');
    console.log(` - File: ${result.fileName} (${result.fileSizeMb} MB)`);
    console.log(` - Path: ${result.filePath}`);
    console.log(` - SHA256: ${result.sha256}`);
    console.log('========================================================');
  } catch (err) {
    console.error('❌ Error compiling setup executable:', err.message);
    process.exit(1);
  }
})();
