const fs = require('fs');
const path = require('path');
const os = require('os');

const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const startupDir = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');

const candidates = [
  'BusySync_Start.bat',
  'BusySync_Start.vbs',
  'BusySyncAutoStart.bat'
];

candidates.forEach(f => {
  const p = path.join(startupDir, f);
  if (fs.existsSync(p)) {
    try {
      fs.unlinkSync(p);
      console.log('Removed duplicate startup file:', p);
    } catch (e) {
      console.warn('Could not remove:', p, e.message);
    }
  }
});

const vbsPath = path.join(startupDir, 'BusySyncAutoStart.vbs');
const startHiddenVbs = path.resolve(__dirname, '..', 'start_hidden.vbs');

const vbsContent = `' BusySync Silent Windows Startup Launcher (Auto-Recovery Supervisor)
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "wscript.exe """ & "${startHiddenVbs.replace(/\\/g, '\\\\')}" & """", 0, False
Set WshShell = Nothing
`;

fs.writeFileSync(vbsPath, vbsContent, 'utf8');
console.log('Synchronized master startup script:', vbsPath);
console.log('Contents:\n' + fs.readFileSync(vbsPath, 'utf8'));
