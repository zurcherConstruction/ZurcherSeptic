const { conn, PumpOutMonthlyReport } = require('../data');
const { QueryTypes } = require('sequelize');
const { uploadBufferToCloudinary } = require('../utils/cloudinaryUploader');
const { cloudinary } = require('../utils/cloudinaryConfig');

/**
 * 🚽 Desagotadora
 *
 * Cómo funciona el negocio: la empresa presta el nombre y se queda con una comisión fija por desagote
 * (PUMP_OUT_COMPANY_FEE, por defecto $40). Todo lo demás es del empleado.
 *
 * Saldo del empleado (positivo = le debe a la empresa · negativo = la empresa le debe a él):
 *   + $40 × desagote cobrado (en efectivo o por la cuenta)
 *   + gastos marcados como Desagotadora: vaciados (Supplier Invoices) y pagos al empleado (Upload Vouchers)
 *   − comisiones a favor del empleado (gasto "Comisión Vendedor" marcado como Desagotadora)
 *   − ingresos marcados como Desagotadora: cobros a clientes que entran a la cuenta de la empresa
 *     y pagos del empleado a la empresa (Upload Vouchers)
 *   El efectivo de los clientes lo cobra el empleado en mano: no mueve el saldo (ya lo tiene él).
 *
 * Liquidación mensual (PumpOutMonthlyReports): si un mes tiene saldo final cargado, ese pasa a ser el
 * saldo oficial al cierre del mes y el cálculo sigue desde ahí.
 */

const COMPANY_FEE = Number(process.env.PUMP_OUT_COMPANY_FEE) || 40;
const CREDIT_EXPENSE_TYPES = ['Comisión Vendedor'];

const round = (n) => Math.round((Number(n) || 0) * 100) / 100;

const emptyMonth = () => ({
  jobs: 0, invoiced: 0, paidJobs: 0, collected: 0, cashCollected: 0,
  customerIncome: 0, employeePayments: 0, disposal: 0, otherCharges: 0, credits: 0,
});

// Invoices PMP en efectivo sin Income asociado (los cobra el empleado en mano)
const CASH_SQL = `
  SELECT ci.id, ci."invoiceNumber", ci."clientName", ci."clientAddress", ci."issueDate"::text AS date,
         ci.total::float AS amount, ci."tankGallons"
  FROM "CustomInvoices" ci
  WHERE ci."invoiceType" = 'PMP' AND ci.status = 'paid' AND ci."paymentMethod" = 'Efectivo'
    AND NOT EXISTS (SELECT 1 FROM "Incomes" i WHERE i."customInvoiceId" = ci.id)
`;

// ¿El gasto viene de un invoice de proveedor? (vaciados)
const FROM_SUPPLIER_SQL = `EXISTS (SELECT 1 FROM "SupplierInvoiceExpenses" sie WHERE sie."expenseId" = e."idExpense")`;

// Totales por mes (YYYY-MM) hasta una fecha
const aggregateByMonth = async (to) => {
  const opts = { type: QueryTypes.SELECT, replacements: { to, credit: CREDIT_EXPENSE_TYPES } };
  const [invoiced, incomes, cash, expenses] = await Promise.all([
    conn.query(`
      SELECT to_char(ci."issueDate", 'YYYY-MM') AS month,
             COUNT(*)::int AS count, COALESCE(SUM(ci.total), 0)::float AS total,
             COUNT(*) FILTER (WHERE ci.status = 'paid')::int AS "paidCount",
             COALESCE(SUM(ci.total) FILTER (WHERE ci.status = 'paid'), 0)::float AS "paidTotal"
      FROM "CustomInvoices" ci
      WHERE ci."invoiceType" = 'PMP' AND ci.status <> 'void' AND ci."issueDate" <= :to
      GROUP BY 1`, opts),
    conn.query(`
      SELECT substr(i.date, 1, 7) AS month,
             COALESCE(SUM(i.amount) FILTER (WHERE i."customInvoiceId" IS NOT NULL), 0)::float AS customer,
             COALESCE(SUM(i.amount) FILTER (WHERE i."customInvoiceId" IS NULL), 0)::float AS employee
      FROM "Incomes" i
      WHERE i."isPumpOut" = true AND i.date <= :to
      GROUP BY 1`, opts),
    conn.query(`
      SELECT substr(c.date, 1, 7) AS month, COALESCE(SUM(c.amount), 0)::float AS total
      FROM (${CASH_SQL}) c
      WHERE c.date <= :to
      GROUP BY 1`, opts),
    conn.query(`
      SELECT substr(e.date, 1, 7) AS month,
             COALESCE(SUM(e.amount) FILTER (WHERE e."typeExpense"::text IN (:credit)), 0)::float AS credits,
             COALESCE(SUM(e.amount) FILTER (WHERE e."typeExpense"::text NOT IN (:credit) AND ${FROM_SUPPLIER_SQL}), 0)::float AS disposal,
             COALESCE(SUM(e.amount) FILTER (WHERE e."typeExpense"::text NOT IN (:credit) AND NOT ${FROM_SUPPLIER_SQL}), 0)::float AS other
      FROM "Expenses" e
      WHERE e."isPumpOut" = true AND e.date <= :to
      GROUP BY 1`, opts),
  ]);

  const months = {};
  const get = (m) => (months[m] ||= emptyMonth());
  invoiced.forEach(r => Object.assign(get(r.month), { jobs: r.count, invoiced: r.total, paidJobs: r.paidCount, collected: r.paidTotal }));
  incomes.forEach(r => Object.assign(get(r.month), { customerIncome: r.customer, employeePayments: r.employee }));
  cash.forEach(r => { get(r.month).cashCollected = r.total; });
  expenses.forEach(r => Object.assign(get(r.month), { disposal: r.disposal, otherCharges: r.other, credits: r.credits }));
  return months;
};

// Lo que el mes suma al saldo del empleado
const balanceChange = (m) =>
  COMPANY_FEE * m.paidJobs + m.disposal + m.otherCharges - m.credits - m.customerIncome - m.employeePayments;

const nextMonth = (key) => {
  const [y, m] = key.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

const reportToJson = (r) => r && ({
  id: r.id,
  month: r.month,
  fileUrl: r.fileUrl,
  originalName: r.originalName,
  closingBalance: r.closingBalance === null ? null : round(r.closingBalance),
  notes: r.notes,
  updatedAt: r.updatedAt,
});

// GET /pump-out/report?year=2026 → resumen por mes + saldo con el empleado
const getPumpOutReport = async (req, res) => {
  try {
    const year = parseInt(req.query.year, 10) || new Date().getFullYear();
    const lastMonth = `${year}-12`;

    const [data, reports, pending] = await Promise.all([
      aggregateByMonth(`${year}-12-31`),
      PumpOutMonthlyReport.findAll({ where: {}, order: [['month', 'ASC']] }),
      conn.query(`
        SELECT COUNT(*)::int AS count, COALESCE(SUM(ci.total - COALESCE(ci."paidAmount", 0)), 0)::float AS total
        FROM "CustomInvoices" ci
        WHERE ci."invoiceType" = 'PMP' AND ci.status NOT IN ('paid', 'void')`, { type: QueryTypes.SELECT }),
    ]);
    const reportByMonth = Object.fromEntries(reports.map(r => [r.month, r]));

    // Recorrer todos los meses desde el primer movimiento (o liquidación) hasta diciembre del año pedido
    const firstKeys = [...Object.keys(data), ...reports.map(r => r.month)].filter(k => k <= lastMonth).sort();
    let key = firstKeys[0] && firstKeys[0] < `${year}-01` ? firstKeys[0] : `${year}-01`;

    let running = 0;
    let openingBalance = 0;
    const months = [];
    while (key <= lastMonth) {
      if (key === `${year}-01`) openingBalance = round(running);
      const m = data[key] || emptyMonth();
      const calculated = running + balanceChange(m);
      const report = reportByMonth[key];
      const official = report && report.closingBalance !== null ? Number(report.closingBalance) : null;
      running = official !== null ? official : calculated;

      if (key >= `${year}-01`) {
        const companyProfit = COMPANY_FEE * m.paidJobs;
        months.push({
          month: key,
          jobs: m.jobs,
          paidJobs: m.paidJobs,
          invoiced: round(m.invoiced),
          collected: round(m.collected),
          cashCollected: round(m.cashCollected),
          customerIncome: round(m.customerIncome),
          companyProfit: round(companyProfit),
          disposal: round(m.disposal),
          otherCharges: round(m.otherCharges),
          credits: round(m.credits),
          employeePayments: round(m.employeePayments),
          employeeShare: round(m.collected - companyProfit - m.disposal + m.credits),
          calculatedBalance: round(calculated),
          balance: round(running), // saldo oficial al cierre del mes
          report: reportToJson(report),
        });
      }
      key = nextMonth(key);
    }

    const sum = (k) => round(months.reduce((a, r) => a + r[k], 0));
    const totals = {
      jobs: months.reduce((a, r) => a + r.jobs, 0),
      paidJobs: months.reduce((a, r) => a + r.paidJobs, 0),
      invoiced: sum('invoiced'),
      collected: sum('collected'),
      cashCollected: sum('cashCollected'),
      customerIncome: sum('customerIncome'),
      companyProfit: sum('companyProfit'),
      disposal: sum('disposal'),
      otherCharges: sum('otherCharges'),
      credits: sum('credits'),
      employeePayments: sum('employeePayments'),
      employeeShare: sum('employeeShare'),
    };

    res.json({
      year,
      companyFee: COMPANY_FEE,
      openingBalance,
      closingBalance: round(running),
      months,
      totals,
      pending: { count: pending[0]?.count || 0, total: round(pending[0]?.total) },
    });
  } catch (err) {
    console.error('❌ getPumpOutReport:', err);
    res.status(500).json({ error: true, message: 'Error al generar el reporte de la Desagotadora' });
  }
};

// GET /pump-out/report/month?month=2026-11 → detalle del mes
const getPumpOutMonthDetail = async (req, res) => {
  try {
    const month = String(req.query.month || '');
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ error: true, message: 'Parámetro month inválido (formato YYYY-MM)' });
    }
    const opts = { type: QueryTypes.SELECT, replacements: { month, credit: CREDIT_EXPENSE_TYPES } };

    const [invoices, incomes, cash, expenses, report] = await Promise.all([
      conn.query(`
        SELECT ci.id, ci."invoiceNumber", ci."clientName", ci."clientAddress", ci."issueDate"::text AS date,
               ci.total::float AS amount, ci.status, ci."paymentMethod", ci."tankGallons"
        FROM "CustomInvoices" ci
        WHERE ci."invoiceType" = 'PMP' AND ci.status <> 'void' AND to_char(ci."issueDate", 'YYYY-MM') = :month
        ORDER BY ci."issueDate", ci."invoiceNumber"`, opts),
      conn.query(`
        SELECT i."idIncome" AS id, i.date, i.amount::float AS amount, i."paymentMethod", i.notes,
               (i."customInvoiceId" IS NULL) AS "fromEmployee"
        FROM "Incomes" i
        WHERE i."isPumpOut" = true AND substr(i.date, 1, 7) = :month
        ORDER BY i.date`, opts),
      conn.query(`SELECT * FROM (${CASH_SQL}) c WHERE substr(c.date, 1, 7) = :month ORDER BY c.date`, opts),
      conn.query(`
        SELECT e."idExpense" AS id, e.date, e.amount::float AS amount, e."typeExpense", e.vendor, e.notes,
               e."paymentMethod", e."paymentStatus",
               CASE WHEN e."typeExpense"::text IN (:credit) THEN 'credit'
                    WHEN ${FROM_SUPPLIER_SQL} THEN 'disposal'
                    ELSE 'charge' END AS kind
        FROM "Expenses" e
        WHERE e."isPumpOut" = true AND substr(e.date, 1, 7) = :month
        ORDER BY e.date`, opts),
      PumpOutMonthlyReport.findOne({ where: { month } }),
    ]);

    res.json({ month, companyFee: COMPANY_FEE, invoices, incomes, cash, expenses, report: reportToJson(report) });
  } catch (err) {
    console.error('❌ getPumpOutMonthDetail:', err);
    res.status(500).json({ error: true, message: 'Error al obtener el detalle del mes' });
  }
};

// Parsear el saldo: '' / null → null; acepta "1,376" o "-325"
const parseBalance = (v) => {
  if (v === undefined) return undefined;
  if (v === null || String(v).trim() === '') return null;
  const n = parseFloat(String(v).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? round(n) : NaN;
};

// POST /pump-out/monthly-reports — subir/actualizar la liquidación de un mes (multipart: file, month, closingBalance, notes)
const upsertMonthlyReport = async (req, res) => {
  try {
    const month = String(req.body.month || '');
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ error: true, message: 'Mes inválido (formato YYYY-MM)' });
    }
    const closingBalance = parseBalance(req.body.closingBalance);
    if (Number.isNaN(closingBalance)) {
      return res.status(400).json({ error: true, message: 'Saldo final inválido' });
    }

    let report = await PumpOutMonthlyReport.findOne({ where: { month } });
    if (!report && !req.file) {
      return res.status(400).json({ error: true, message: 'Adjuntá el PDF de la liquidación' });
    }

    const updates = {
      uploadedByStaffId: req.staff?.id || null,
    };
    if (closingBalance !== undefined) updates.closingBalance = closingBalance;
    if (req.body.notes !== undefined) updates.notes = req.body.notes || null;

    if (req.file) {
      const isPdf = req.file.mimetype === 'application/pdf';
      const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
        folder: 'zurcher_pump_out_reports',
        resource_type: isPdf ? 'raw' : 'image',
        public_id: `liquidacion-desagotes-${month}-${Date.now()}${isPdf ? '.pdf' : ''}`,
        access_mode: 'public',
      });
      // Reemplazo: borrar el archivo anterior
      if (report?.publicId) {
        const oldIsRaw = /\.pdf$/i.test(report.publicId);
        cloudinary.uploader.destroy(report.publicId, { resource_type: oldIsRaw ? 'raw' : 'image' })
          .catch(err => console.warn('⚠️ No se pudo borrar la liquidación anterior:', err.message));
      }
      Object.assign(updates, {
        fileUrl: uploaded.secure_url,
        publicId: uploaded.public_id,
        originalName: req.file.originalname,
      });
    }

    if (report) await report.update(updates);
    else report = await PumpOutMonthlyReport.create({ month, ...updates });

    res.json({ error: false, data: reportToJson(report) });
  } catch (err) {
    console.error('❌ upsertMonthlyReport:', err);
    res.status(500).json({ error: true, message: 'Error al guardar la liquidación' });
  }
};

// DELETE /pump-out/monthly-reports/:month
const deleteMonthlyReport = async (req, res) => {
  try {
    const report = await PumpOutMonthlyReport.findOne({ where: { month: req.params.month } });
    if (!report) return res.status(404).json({ error: true, message: 'Liquidación no encontrada' });
    if (report.publicId) {
      const isRaw = /\.pdf$/i.test(report.publicId);
      cloudinary.uploader.destroy(report.publicId, { resource_type: isRaw ? 'raw' : 'image' })
        .catch(err => console.warn('⚠️ No se pudo borrar el archivo de la liquidación:', err.message));
    }
    await report.destroy();
    res.json({ error: false });
  } catch (err) {
    console.error('❌ deleteMonthlyReport:', err);
    res.status(500).json({ error: true, message: 'Error al borrar la liquidación' });
  }
};

module.exports = { getPumpOutReport, getPumpOutMonthDetail, upsertMonthlyReport, deleteMonthlyReport };
