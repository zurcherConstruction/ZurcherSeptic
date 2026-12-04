const express = require('express');
const multer = require('multer');
const router = express.Router();
const { allowRoles } = require('../middleware/byRol');
const {
  getPumpOutReport,
  getPumpOutMonthDetail,
  upsertMonthlyReport,
  deleteMonthlyReport,
} = require('../controllers/pumpOutReportController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype === 'application/pdf' || file.mimetype.startsWith('image/');
    cb(ok ? null : new Error('Solo PDF o imagen'), ok);
  },
});

// verifyToken se aplica globalmente en routes/index.js
// 🚽 Desagotadora: ganancia de la empresa y saldo con el empleado
router.get('/report', allowRoles(['owner', 'admin', 'finance', 'finance-viewer']), getPumpOutReport);
router.get('/report/month', allowRoles(['owner', 'admin', 'finance', 'finance-viewer']), getPumpOutMonthDetail);

// Liquidación mensual (PDF generado con ZurcherAI + saldo final del mes)
router.post('/monthly-reports', allowRoles(['owner', 'admin', 'finance']), upload.single('file'), upsertMonthlyReport);
router.delete('/monthly-reports/:month', allowRoles(['owner', 'admin', 'finance']), deleteMonthlyReport);

module.exports = router;
