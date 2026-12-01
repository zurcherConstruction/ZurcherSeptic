const express = require('express');
const router = express.Router();
const { allowRoles } = require('../middleware/byRol');
const { runNightlyBackup, getBackupStatus } = require('../services/backup/nightlyBackup');
const { isDriveBackupConfigured } = require('../services/backup/driveClient');

// verifyToken se aplica globalmente en routes/index.js
// 💾 Estado del respaldo en Google Drive (última corrida y archivos respaldados)
router.get('/status', allowRoles(['owner', 'admin']), async (req, res) => {
  try {
    res.json(await getBackupStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Correr el respaldo ahora (en segundo plano). Body opcional: { skipDatabase, skipFiles, maxFiles }
router.post('/run', allowRoles(['owner']), async (req, res) => {
  if (!isDriveBackupConfigured()) return res.status(400).json({ error: 'Respaldo en Drive no configurado' });
  const { skipDatabase, skipFiles, maxFiles } = req.body || {};
  runNightlyBackup({ skipDatabase: !!skipDatabase, skipFiles: !!skipFiles, maxFiles: Number(maxFiles) || undefined })
    .catch(err => console.error('❌ [Respaldo] manual:', err.message));
  res.json({ ok: true, message: 'Respaldo iniciado en segundo plano. Consultá /backup/status para ver el resultado.' });
});

module.exports = router;
