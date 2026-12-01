/**
 * 🗂️ Índice de archivos del sistema para respaldo
 *
 * Recorre la base y arma la lista de TODOS los archivos guardados en Cloudinary, cada uno con la
 * carpeta donde va en el respaldo. Todo lo de una propiedad queda junto, en la carpeta de su dirección:
 *
 *   Propiedades/<dirección>/01 Presupuesto
 *                          /02 Permiso
 *                          /03 PPI
 *                          /04 NOC
 *                          /05 Imágenes de obra
 *                          /06 Inspecciones
 *                          /07 Permiso de operación
 *                          /08 Contrato y servicio de mantenimiento
 *                          /09 Visitas de mantenimiento
 *                          /10 Notice to Owner y Lien
 *                          /11 Gastos
 *                          /12 Ingresos
 *                          /13 Change Orders
 *                          /14 Reclamos
 *                          /15 Otros documentos
 *   General/Gastos sin obra/<AAAA-MM>, General/Ingresos sin obra/<AAAA-MM>,
 *   General/Facturas de proveedores/<AAAA-MM>, General/Gastos fijos/<AAAA-MM>,
 *   General/Documentos firmados, General/Flota, General/Catálogo de items, General/ZurcherAI/<AAAA-MM>, ...
 *
 * Solo lee la base (SELECT). Devuelve [{ url, folder, fileName, date, source }] sin repetidos:
 * si un archivo aparece en varios lugares, queda en el primero (los de una dirección tienen prioridad).
 */
const { QueryTypes } = require('sequelize');

const URL_RE = /https?:\/\/res\.cloudinary\.com\/[^\s"'\\,)<>]+/g;

const C = {
  budget: '01 Presupuesto',
  permit: '02 Permiso',
  ppi: '03 PPI',
  noc: '04 NOC',
  images: '05 Imágenes de obra',
  inspections: '06 Inspecciones',
  operating: '07 Permiso de operación',
  maintenanceContract: '08 Contrato y servicio de mantenimiento',
  maintenanceVisits: '09 Visitas de mantenimiento',
  nto: '10 Notice to Owner y Lien',
  expenses: '11 Gastos',
  income: '12 Ingresos',
  changeOrders: '13 Change Orders',
  claims: '14 Reclamos',
  other: '15 Otros documentos',
};

// Nombre de carpeta válido en Windows/Drive a partir de una dirección
function addressFolder(address) {
  const clean = String(address || '')
    .replace(/[\\/:*?"<>|#%]+/g, ' ')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[ .]+$/, '')
    .trim();
  return clean ? clean.slice(0, 120) : null;
}

const safe = s => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
const month = d => (d ? new Date(d).toISOString().slice(0, 7) : 'sin-fecha');
const day = d => (d ? new Date(d).toISOString().slice(0, 10) : 'sin-fecha');

// Nombre de archivo: fecha + etiqueta (ej. tipo de comprobante) + nombre en Cloudinary (+ extensión si falta)
function fileNameFor(url, date, label) {
  let base = decodeURIComponent(url.split('?')[0].split('/').pop() || 'archivo');
  base = base.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120);
  if (!/\.[a-z0-9]{2,5}$/i.test(base)) {
    if (url.includes('/image/')) base += '.jpg';
    else if (url.includes('/video/')) base += '.mp4';
  }
  return `${day(date)}_${label ? `${safe(label).slice(0, 40)}_` : ''}${base}`;
}

/**
 * Fuentes. Cada una es un SELECT que devuelve addr (dirección) y d (fecha), y:
 *  - columns: { columna: carpeta } → cada columna va a su carpeta
 *  - o txt + category → todas las URLs del texto a esa carpeta
 * label (opcional): columna con una etiqueta para el nombre del archivo.
 * general: carpeta dentro de General/ cuando no hay dirección (byMonth: separada por mes).
 * El orden importa: lo primero que encuentra una URL define su carpeta.
 */
// Cuenta de Cloudinary (para armar la URL de archivos que en la base solo tienen el public_id)
const CLOUD = () => String(process.env.CLOUDINARY_CLOUD_NAME || '').replace(/[^a-zA-Z0-9_-]/g, '');

const SOURCES = [
  // Contrato firmado (SignNow/DocuSign): en signedPdfPath queda una ruta local del servidor; el archivo
  // real está en Cloudinary como raw con signedPdfPublicId → se arma la URL
  { name: 'Budgets', sql: () => `SELECT b."propertyAddress" AS addr, b."createdAt" AS d,
      CASE WHEN b."signedPdfPublicId" IS NOT NULL AND b."signedPdfPublicId" <> ''
        THEN 'https://res.cloudinary.com/${CLOUD()}/raw/upload/' || b."signedPdfPublicId" END AS "signedFromPublicId",
      b."signedPdfPath", b."legacySignedPdfUrl", b."manualSignedPdfPath", b."paymentInvoice" FROM "Budgets" b`,
    columns: { signedFromPublicId: C.budget, signedPdfPath: C.budget, legacySignedPdfUrl: C.budget, manualSignedPdfPath: C.budget, paymentInvoice: C.income },
    general: 'Presupuestos sin dirección' },
  { name: 'Permits', sql: `SELECT p."propertyAddress" AS addr, p."createdAt" AS d, p."permitPdfUrl", p."optionalDocsUrl", p."ppiGeneratedPath", p."ppiCloudinaryUrl", p."ppiSignedPdfUrl" FROM "Permits" p`,
    columns: { permitPdfUrl: C.permit, optionalDocsUrl: C.permit, ppiGeneratedPath: C.ppi, ppiCloudinaryUrl: C.ppi, ppiSignedPdfUrl: C.ppi }, general: 'Permisos sin dirección' },
  { name: 'Receipts:NOC', category: C.noc, general: 'NOC sin obra', byMonth: true, sql: `
    SELECT COALESCE(w."propertyAddress", s."propertyAddress") AS addr, r."createdAt" AS d, r."fileUrl" AS txt
    FROM "Receipts" r
    LEFT JOIN "Expenses" e ON r."relatedModel" = 'Expense' AND e."idExpense"::text = r."relatedId"
    LEFT JOIN "Works" w ON w."idWork" = e."workId"
    LEFT JOIN "SimpleWork" s ON s.id = e."simpleWorkId"
    WHERE r.type::text = 'NOC' OR e."typeExpense"::text = 'NOC'` },
  { name: 'Images', category: C.images, label: 'stage', general: 'Imágenes sin obra', sql: `
    SELECT w."propertyAddress" AS addr, i."createdAt" AS d, i."imageUrl" AS txt, i.stage
    FROM "Images" i LEFT JOIN "Works" w ON w."idWork" = i."idWork"` },
  { name: 'Inspections', category: C.inspections, label: 'type', general: 'Inspecciones sin obra', sql: `
    SELECT w."propertyAddress" AS addr, x."updatedAt" AS d, row_to_json(x)::text AS txt, x.type::text AS type
    FROM "Inspections" x LEFT JOIN "Works" w ON w."idWork" = x."workId"` },
  { name: 'Works', sql: `SELECT w."propertyAddress" AS addr, w."updatedAt" AS d, w."operatingPermitUrl", w."maintenanceServiceUrl", w."maintenanceContractSignedUrl",
      w."notice_to_owner_document_url", w."lien_document_url", w."extraDocumentUrl", w."noticeToOwnerDocumentUrl", w."lienDocumentUrl" FROM "Works" w`,
    columns: { operatingPermitUrl: C.operating, maintenanceServiceUrl: C.maintenanceContract, maintenanceContractSignedUrl: C.maintenanceContract,
      notice_to_owner_document_url: C.nto, lien_document_url: C.nto, noticeToOwnerDocumentUrl: C.nto, lienDocumentUrl: C.nto, extraDocumentUrl: C.other },
    general: 'Obras sin dirección' },
  { name: 'MaintenanceMedia', category: C.maintenanceVisits, general: 'Mantenimiento sin obra', sql: `
    SELECT w."propertyAddress" AS addr, m."createdAt" AS d, m."mediaUrl" AS txt
    FROM "MaintenanceMedia" m
    LEFT JOIN "MaintenanceVisits" v ON v.id = m."maintenanceVisitId"
    LEFT JOIN "Works" w ON w."idWork" = v."workId"` },
  { name: 'MaintenanceVisits', category: C.maintenanceVisits, general: 'Mantenimiento sin obra', sql: `
    SELECT w."propertyAddress" AS addr, v."updatedAt" AS d, row_to_json(v)::text AS txt, ('Visita ' || v."visitNumber") AS visit
    FROM "MaintenanceVisits" v LEFT JOIN "Works" w ON w."idWork" = v."workId"`, label: 'visit' },
  { name: 'Receipts:Expense', category: C.expenses, label: 'type', general: 'Gastos sin obra', byMonth: true, sql: `
    SELECT COALESCE(w."propertyAddress", s."propertyAddress") AS addr, r."createdAt" AS d, r."fileUrl" AS txt, r.type::text AS type
    FROM "Receipts" r
    LEFT JOIN "Expenses" e ON e."idExpense"::text = r."relatedId"
    LEFT JOIN "Works" w ON w."idWork" = e."workId"
    LEFT JOIN "SimpleWork" s ON s.id = e."simpleWorkId"
    WHERE r."relatedModel" = 'Expense'` },
  { name: 'Receipts:Income', category: C.income, label: 'type', general: 'Ingresos sin obra', byMonth: true, sql: `
    SELECT COALESCE(w."propertyAddress", s."propertyAddress") AS addr, r."createdAt" AS d, r."fileUrl" AS txt, r.type::text AS type
    FROM "Receipts" r
    LEFT JOIN "Incomes" i ON i."idIncome"::text = r."relatedId"
    LEFT JOIN "Works" w ON w."idWork" = i."workId"
    LEFT JOIN "SimpleWork" s ON s.id = i."simpleWorkId"
    WHERE r."relatedModel" = 'Income'` },
  { name: 'ChangeOrders', category: C.changeOrders, general: 'Change Orders sin obra', sql: `
    SELECT w."propertyAddress" AS addr, x."createdAt" AS d, x."pdfUrl" AS txt
    FROM "ChangeOrders" x LEFT JOIN "Works" w ON w."idWork" = x."workId"` },
  { name: 'Claim', category: C.claims, general: 'Reclamos sin dirección', sql: `
    SELECT c."propertyAddress" AS addr, c."createdAt" AS d, row_to_json(c)::text AS txt FROM "Claim" c` },
  { name: 'SimpleWork', category: C.other, general: 'Simple Works sin dirección', sql: `
    SELECT s."propertyAddress" AS addr, s."updatedAt" AS d, row_to_json(s)::text AS txt FROM "SimpleWork" s` },
  // --- Sin dirección ---
  { name: 'Receipts:FixedExpense', general: 'Gastos fijos', byMonth: true, label: 'type', sql: `
    SELECT NULL AS addr, r."createdAt" AS d, r."fileUrl" AS txt, r.type::text AS type FROM "Receipts" r WHERE r."relatedModel" NOT IN ('Expense', 'Income')` },
  { name: 'FixedExpensePayments', general: 'Gastos fijos', byMonth: true, sql: `
    SELECT NULL AS addr, x."createdAt" AS d, row_to_json(x)::text AS txt FROM "FixedExpensePayments" x` },
  { name: 'SupplierInvoices', general: 'Facturas de proveedores', byMonth: true, sql: `
    SELECT NULL AS addr, COALESCE(x."issueDate"::timestamp, x."createdAt") AS d, row_to_json(x)::text AS txt FROM "SupplierInvoices" x` },
  { name: 'SignatureDocuments', general: 'Documentos firmados', label: 'documentName', sql: `
    SELECT NULL AS addr, x."createdAt" AS d, row_to_json(x)::text AS txt, x."documentName" FROM "SignatureDocuments" x` },
  { name: 'fleet_assets', general: 'Flota', sql: `SELECT NULL AS addr, x."updatedAt" AS d, row_to_json(x)::text AS txt FROM "fleet_assets" x` },
  { name: 'fleet_asset_documents', general: 'Flota', label: 'name', sql: `SELECT NULL AS addr, x."createdAt" AS d, row_to_json(x)::text AS txt, x.name FROM "fleet_asset_documents" x` },
  { name: 'BudgetItems', general: 'Catálogo de items', sql: `SELECT NULL AS addr, x."updatedAt" AS d, row_to_json(x)::text AS txt FROM "BudgetItems" x` },
  { name: 'KnowledgeDocuments', general: 'Base de conocimiento', sql: `SELECT NULL AS addr, NULL AS d, row_to_json(x)::text AS txt FROM "KnowledgeDocuments" x` },
  { name: 'ContactFiles', general: 'Archivos de contacto web', sql: `SELECT NULL AS addr, x."createdAt" AS d, row_to_json(x)::text AS txt FROM "ContactFiles" x` },
  { name: 'AIMessages', general: 'ZurcherAI', byMonth: true, sql: `SELECT NULL AS addr, x."createdAt" AS d, row_to_json(x)::text AS txt FROM "AIMessages" x` },
];

async function buildFileIndex(sequelize, { log = () => {} } = {}) {
  const seen = new Map();
  const add = (url, folder, date, source, label) => {
    const clean = url.replace(/[.;:]+$/, '');
    if (seen.has(clean)) return;
    seen.set(clean, { url: clean, folder, fileName: fileNameFor(clean, date, label), date: date ? new Date(date).toISOString() : null, source });
  };
  const generalFolder = (src, d) => `General/${src.general || `Otros/${src.name}`}${src.byMonth ? `/${month(d)}` : ''}`;

  const covered = new Set();
  for (const src of SOURCES) {
    covered.add(src.name.split(':')[0]);
    let rows;
    try {
      rows = await sequelize.query(typeof src.sql === 'function' ? src.sql() : src.sql, { type: QueryTypes.SELECT });
    } catch (err) {
      log(`⚠️ ${src.name}: ${err.message.split('\n')[0]}`);
      continue;
    }
    let n = 0;
    for (const row of rows) {
      const addr = addressFolder(row.addr);
      const label = src.label ? row[src.label] : null;
      const targets = src.columns
        ? Object.entries(src.columns).map(([col, cat]) => [row[col], cat])
        : [[row.txt, src.category]];
      for (const [text, category] of targets) {
        const urls = String(text || '').match(URL_RE);
        if (!urls) continue;
        const folder = addr && category ? `Propiedades/${addr}/${category}` : generalFolder(src, row.d);
        for (const u of urls) { add(u, folder, row.d, src.name, label); n++; }
      }
    }
    log(`   ${src.name}: ${n} referencias`);
  }

  // Cualquier otra tabla con URLs de Cloudinary (para no dejar nada afuera)
  const cols = await sequelize.query(`
    SELECT table_name, column_name, data_type FROM information_schema.columns
    WHERE table_schema = 'public' AND data_type IN ('text', 'character varying', 'json', 'jsonb')`, { type: QueryTypes.SELECT });
  for (const { table_name: t, column_name: c, data_type: dt } of cols) {
    if (covered.has(t)) continue;
    const expr = dt.startsWith('json') ? `"${c}"::text` : `"${c}"`;
    const rows = await sequelize.query(`SELECT ${expr} AS txt, 1 AS x FROM "${t}" WHERE ${expr} LIKE '%res.cloudinary.com/%'`, { type: QueryTypes.SELECT }).catch(() => []);
    for (const row of rows) for (const u of (String(row.txt).match(URL_RE) || [])) add(u, `General/Otros/${t}`, null, t);
  }

  return [...seen.values()];
}

module.exports = { buildFileIndex, addressFolder, fileNameFor, CATEGORIES: C };
