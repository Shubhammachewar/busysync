const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const autoBackupService = require('../services/autoBackupService');

// GET /api/backup/status
router.get('/status', async (req, res) => {
  try {
    const config = autoBackupService.getConfig();
    const listData = await autoBackupService.listBackups();
    res.json({
      success: true,
      config,
      totalCount: listData.totalCount,
      totalSizeMb: listData.totalSizeMb,
      destination: listData.destination,
      secondaryDestination: listData.secondaryDestination,
      recentBackups: listData.backups.slice(0, 5)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/backup/config
router.post('/config', async (req, res) => {
  try {
    const updated = autoBackupService.updateConfig(req.body);
    res.json({
      success: true,
      message: 'Auto-Backup settings updated successfully.',
      config: updated
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/backup/run
router.post('/run', async (req, res) => {
  try {
    const label = req.body?.reason || 'On-Demand Manual Backup via UI';
    const result = await autoBackupService.createBackup({ manual: true, reason: label });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/backup/list
router.get('/list', async (req, res) => {
  try {
    const data = await autoBackupService.listBackups();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/backup/download/:fileName
router.get('/download/:fileName', (req, res) => {
  try {
    const { fileName } = req.params;
    // Security sanitization on filename
    const safeName = path.basename(fileName);
    if (!safeName.endsWith('.zip')) {
      return res.status(400).json({ error: 'Invalid backup file format' });
    }

    const config = autoBackupService.getConfig();
    const targetDir = config.primaryDestination || path.resolve(__dirname, '../../data/backups');
    const filePath = path.join(targetDir, safeName);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Backup file not found on disk' });
    }

    res.download(filePath, safeName);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/backup/verify/:fileName
router.post('/verify/:fileName', async (req, res) => {
  try {
    const { fileName } = req.params;
    const safeName = path.basename(fileName);
    const result = await autoBackupService.verifyBackup(safeName);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/backup/:fileName
router.delete('/:fileName', async (req, res) => {
  try {
    const { fileName } = req.params;
    const safeName = path.basename(fileName);
    const result = await autoBackupService.deleteBackup(safeName);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/backup/restore/:fileName
router.post('/restore/:fileName', async (req, res) => {
  try {
    const { fileName } = req.params;
    const safeName = path.basename(fileName);
    const options = req.body || {};
    const result = await autoBackupService.restoreBackup(safeName, options);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/backup/cloud-sync/:fileName
router.post('/cloud-sync/:fileName', async (req, res) => {
  try {
    const { fileName } = req.params;
    const safeName = path.basename(fileName);
    const config = autoBackupService.getConfig();
    const targetDir = config.primaryDestination || path.resolve(__dirname, '../../data/backups');
    const filePath = path.join(targetDir, safeName);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'Backup file not found on disk.' });
    }
    const stat = fs.statSync(filePath);
    const result = await autoBackupService.dispatchCloudSync(filePath, {
      fileName: safeName,
      sizeBytes: stat.size,
      sizeMb: (stat.size / (1024 * 1024)).toFixed(2)
    });
    res.json({ success: true, message: 'Cloud sync dispatched successfully.', result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/backup/test-whatsapp
router.post('/test-whatsapp', async (req, res) => {
  try {
    const config = autoBackupService.getConfig();
    const phone = req.body?.phone || config.whatsappAlertPhone;
    if (!phone) {
      return res.status(400).json({ success: false, error: 'Please set a WhatsApp alert phone number first.' });
    }

    await autoBackupService.sendWhatsAppBackupNotification({
      success: true,
      fileName: 'BusySync_Backup_TEST_ALERT.zip',
      sizeMb: '42.50',
      durationMs: 1250,
      filesCount: 14,
      secondaryMirrored: true,
      cloudSynced: true,
      sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    });
    res.json({ success: true, message: `Test WhatsApp backup notification dispatched to ${phone}.` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/backup/system-drives
const { execSync } = require('child_process');
router.get('/system-drives', (req, res) => {
  try {
    const drives = [];
    if (process.platform === 'win32') {
      try {
        const psCmd = `Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID, Description, VolumeName, Size, FreeSpace, DriveType | ConvertTo-Json`;
        const raw = execSync(`powershell.exe -NoProfile -NonInteractive -Command "${psCmd}"`, { timeout: 4000 }).toString('utf8');
        let parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) parsed = [parsed];

        for (const d of parsed) {
          if (!d.DeviceID) continue;
          const letter = d.DeviceID;
          const typeNum = Number(d.DriveType);
          let typeLabel = 'Local Disk';
          let isUsb = false;

          if (typeNum === 2) {
            typeLabel = 'USB / Pen Drive';
            isUsb = true;
          } else if (typeNum === 3) {
            typeLabel = 'Fixed Disk';
          } else if (typeNum === 4) {
            typeLabel = 'Network Share (NAS)';
          }

          const freeGb = d.FreeSpace ? (d.FreeSpace / (1024 * 1024 * 1024)).toFixed(1) : '0';
          const totalGb = d.Size ? (d.Size / (1024 * 1024 * 1024)).toFixed(1) : '0';

          drives.push({
            letter,
            label: d.VolumeName || (isUsb ? 'Removable Storage' : 'Local Drive'),
            description: d.Description || typeLabel,
            type: typeLabel,
            isUsb,
            freeGb: Number(freeGb),
            totalGb: Number(totalGb),
            recommendedPrimary: `${letter}\\BusySync\\Backups`,
            recommendedMirror: `${letter}\\BusyBackup_${isUsb ? 'USB' : 'Mirror'}`
          });
        }
      } catch (psErr) {
        console.warn('[AutoBackup] PS drive query notice:', psErr.message);
      }
    }

    if (drives.length === 0) {
      ['C:', 'D:', 'E:', 'F:'].forEach(drv => {
        if (fs.existsSync(drv + '\\')) {
          drives.push({
            letter: drv,
            label: drv === 'C:' ? 'System Drive' : 'Secondary Drive',
            type: drv === 'C:' ? 'Fixed Disk' : 'External/USB Disk',
            isUsb: drv !== 'C:',
            freeGb: 50,
            totalGb: 250,
            recommendedPrimary: `${drv}\\BusySync\\Backups`,
            recommendedMirror: `${drv}\\BusyBackup_Mirror`
          });
        }
      });
    }

    res.json({ success: true, drives });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/backup/validate-path
router.post('/validate-path', (req, res) => {
  try {
    const { targetPath } = req.body || {};
    if (!targetPath || typeof targetPath !== 'string') {
      return res.status(400).json({ valid: false, error: 'Path is required' });
    }

    const trimmed = targetPath.trim();
    const parsed = path.parse(trimmed);
    const root = parsed.root;

    if (root && !fs.existsSync(root)) {
      return res.json({
        valid: false,
        exists: false,
        error: `Drive "${root}" is disconnected or offline. Please insert the USB drive.`
      });
    }

    let exists = fs.existsSync(trimmed);
    let writable = false;

    try {
      if (!exists) {
        fs.mkdirSync(trimmed, { recursive: true });
        exists = true;
      }
      const testFile = path.join(trimmed, `.test_write_${Date.now()}.tmp`);
      fs.writeFileSync(testFile, 'write_test', 'utf8');
      fs.unlinkSync(testFile);
      writable = true;
    } catch (writeErr) {
      return res.json({
        valid: false,
        exists,
        writable: false,
        error: `Write permission denied: ${writeErr.message}`
      });
    }

    res.json({
      valid: true,
      exists,
      writable,
      message: 'Path verified and writable.'
    });
  } catch (err) {
    res.status(500).json({ valid: false, error: err.message });
  }
});

// POST /api/backup/browse-folder
router.post('/browse-folder', (req, res) => {
  try {
    if (process.platform !== 'win32') {
      return res.status(400).json({ error: 'Folder picker is only supported on Windows' });
    }

    const psScript = `
      Add-Type -AssemblyName System.Windows.Forms
      $form = New-Object System.Windows.Forms.Form
      $form.TopMost = $true
      $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
      $dialog.Description = 'Select Backup Destination Folder'
      $dialog.ShowNewFolderButton = $true
      if ($dialog.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) {
        Write-Output $dialog.SelectedPath
      }
    `;

    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    const selectedPath = execSync(`powershell.exe -STA -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`, {
      timeout: 60000
    }).toString('utf8').trim();

    if (selectedPath) {
      res.json({ success: true, selectedPath });
    } else {
      res.json({ success: false, cancelled: true });
    }
  } catch (err) {
    res.json({ success: false, cancelled: true, error: err.message });
  }
});

module.exports = router;
