const cron = require('node-cron');
const { Op } = require('sequelize');
const {
  FleetAsset,
  FleetMaintenance,
  Staff,
  Reminder,
  ReminderAssignment,
} = require('../data');
const { sendEmail } = require('../utils/notifications/emailService');
const { getRoutedStaff } = require('../utils/getRoutedStaff');

const ALERT_DAYS = Number(process.env.FLEET_EXPIRY_ALERT_DAYS || 30);

const addDays = (date, days) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};

const toDateOnly = (date) => date.toISOString().split('T')[0];

// Fecha de hoy en Florida como 'YYYY-MM-DD' (el servidor corre en UTC)
const floridaToday = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

// Normaliza un DATEONLY (string o Date) a 'YYYY-MM-DD' sin correrlo por zona horaria
const dateOnlyStr = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const m = String(value).match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

const addDaysStr = (ymd, days) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const diffDays = (fromYmd, toYmd) =>
  Math.round((new Date(`${toYmd}T00:00:00Z`) - new Date(`${fromYmd}T00:00:00Z`)) / 86400000);

const companyLabel = (asset) => {
  if (asset.companyType === 'zurcher') return 'ZURCHER';
  if (asset.companyType === 'invertech') return 'INVERTECH';
  if (asset.companyType === 'other') return asset.companyOtherName || 'OTRA';
  return 'ZURCHER';
};

const expiryKinds = [
  {
    key: 'registration',
    field: 'registrationExpiry',
    title: 'Vencimiento de Placa/Registracion',
  },
  {
    key: 'insurance',
    field: 'insuranceExpiry',
    title: 'Vencimiento de Seguro',
  },
];

/**
 * Etapa de aviso según los días que faltan. Cada etapa crea UNA orden (se deduplica por título),
 * así el aviso se repite aunque la orden anterior se haya marcado como completada:
 *  - 30 a 8 días antes  → aviso inicial
 *  - 7 a 1 días antes   → segundo aviso
 *  - vencido            → aviso el día del vencimiento y después uno por semana,
 *                         hasta que se actualice la fecha o el activo se dé de baja
 */
function getAlertStage(kind, assetName, dueDate, daysLeft) {
  if (daysLeft > ALERT_DAYS) return null;
  if (daysLeft > 7) {
    return { title: `${kind.title} - ${assetName} (${dueDate})`, priority: 'high', overdue: false };
  }
  if (daysLeft > 0) {
    return { title: `${kind.title} en 7 dias - ${assetName} (${dueDate})`, priority: 'high', overdue: false };
  }
  const week = Math.floor(-daysLeft / 7);
  return {
    title: `VENCIDO: ${kind.title} - ${assetName} (${dueDate})${week > 0 ? ` - semana ${week}` : ''}`,
    priority: 'urgent',
    overdue: true,
  };
}

async function createReminderAndNotifyOwners({ owners, asset, kind, dueDate, daysLeft, stage }) {
  const linkedEntityType = 'fleet';
  const linkedEntityId = String(asset.id);
  const label = companyLabel(asset);
  const plateOrSerial = asset.licensePlate || asset.serialNumber || 'N/D';

  const existing = await Reminder.findOne({
    where: { linkedEntityType, linkedEntityId, title: stage.title },
  });
  if (existing) return false;

  const statusLine = stage.overdue
    ? `VENCIDO hace ${-daysLeft} dias. Si ya se renovo, actualizar la fecha en Fleet para que el sistema deje de avisar.`
    : `Faltan ${daysLeft} dias.`;

  const description = [
    `Empresa: ${label}`,
    `Activo: ${asset.name}`,
    `Identificacion: ${plateOrSerial}`,
    `${kind.title}: ${dueDate}`,
    statusLine,
  ].join('\n');

  const reminder = await Reminder.create({
    title: stage.title,
    description,
    type: 'tagged',
    priority: stage.priority,
    dueDate,
    linkedEntityType,
    linkedEntityId,
    linkedEntityLabel: asset.name,
    createdBy: owners[0].id,
  });

  await ReminderAssignment.bulkCreate(
    owners.map((owner) => ({ reminderId: reminder.id, staffId: owner.id })),
    { ignoreDuplicates: true }
  );

  const dashboardUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/fleet/${asset.id}`;
  const color = stage.overdue ? '#dc2626' : '#1d4ed8';

  for (const owner of owners) {
    if (!owner.email) continue;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937;">
        <h2 style="color: ${color}; margin-bottom: 8px;">${stage.overdue ? 'Vencimiento de Flota SIN RENOVAR' : 'Recordatorio de Flota'}</h2>
        <p style="margin-top: 0; color: #4b5563;">${statusLine}</p>

        <div style="background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; margin: 16px 0;">
          <p style="margin: 0 0 8px;"><strong>Empresa:</strong> ${label}</p>
          <p style="margin: 0 0 8px;"><strong>Activo:</strong> ${asset.name}</p>
          <p style="margin: 0 0 8px;"><strong>Identificacion:</strong> ${plateOrSerial}</p>
          <p style="margin: 0;"><strong>${kind.title}:</strong> ${dueDate}</p>
        </div>

        <a href="${dashboardUrl}" style="display:inline-block;background:${color};color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;">
          Ver activo en Fleet
        </a>
      </div>
    `;

    await sendEmail({
      to: owner.email,
      subject: stage.overdue
        ? `Fleet VENCIDO: ${kind.title} - ${asset.name} (${dueDate})`
        : `Fleet Alert: ${kind.title} - ${asset.name} (${dueDate})`,
      html,
      text: `${kind.title}: ${asset.name} (${dueDate}) - ${statusLine}`,
    });
  }

  return true;
}

const checkFleetExpiryReminders = async () => {
  try {
    console.log('\n🔍 [CRON - FLEET REMINDERS] Verificando vencimientos de flota...');

    const today = floridaToday();
    const maxDate = addDaysStr(today, ALERT_DAYS);

    // Routing configurable: usa el responsable asignado a cada tipo de evento
    const registrationOwners = await getRoutedStaff('fleet_registration');
    const insuranceOwners    = await getRoutedStaff('fleet_insurance');

    // Incluye los ya vencidos (sin límite inferior): siguen avisando hasta que se actualice la fecha
    const assets = await FleetAsset.findAll({
      where: {
        status: { [Op.ne]: 'retired' },
        [Op.or]: [
          { registrationExpiry: { [Op.lte]: maxDate } },
          { insuranceExpiry: { [Op.lte]: maxDate } },
        ],
      },
      order: [['name', 'ASC']],
    });

    if (!assets.length) {
      console.log('✅ [CRON - FLEET REMINDERS] No hay vencimientos proximos');
      return;
    }

    let createdCount = 0;

    for (const asset of assets) {
      for (const kind of expiryKinds) {
        const dueDate = dateOnlyStr(asset[kind.field]);
        if (!dueDate) continue;

        const daysLeft = diffDays(today, dueDate);
        const stage = getAlertStage(kind, asset.name, dueDate, daysLeft);
        if (!stage) continue;

        const owners = kind.key === 'registration' ? registrationOwners : insuranceOwners;
        if (!owners.length) continue;

        const created = await createReminderAndNotifyOwners({
          owners, asset, kind, dueDate, daysLeft, stage,
        });
        if (created) createdCount += 1;
      }
    }

    console.log(`✅ [CRON - FLEET REMINDERS] Alertas creadas: ${createdCount}`);
  } catch (error) {
    console.error('❌ [CRON - FLEET REMINDERS] Error:', error.message);
  }
};

// ─────────────────────────────────────────────────────────────
// MANTENIMIENTOS PROGRAMADOS: alerta 30 días antes de nextServiceDate
// ─────────────────────────────────────────────────────────────
const checkFleetMaintenanceAlerts = async () => {
  try {
    console.log('\n🔧 [CRON - FLEET MAINTENANCE] Verificando próximos mantenimientos...');

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const maxDate = addDays(today, ALERT_DAYS);

    const owners = await getRoutedStaff('fleet_maintenance');

    if (!owners.length) return;

    const maintenances = await FleetMaintenance.findAll({
      where: {
        status: 'scheduled',
        nextServiceDate: {
          [Op.gte]: toDateOnly(today),
          [Op.lte]: toDateOnly(maxDate),
        },
      },
      include: [
        {
          model: FleetAsset,
          as: 'asset',
          where: { status: { [Op.ne]: 'retired' } },
          attributes: ['id', 'name', 'licensePlate', 'serialNumber', 'companyType', 'companyOtherName'],
        },
      ],
    });

    if (!maintenances.length) {
      console.log('✅ [CRON - FLEET MAINTENANCE] Sin mantenimientos próximos');
      return;
    }

    let createdCount = 0;

    for (const maint of maintenances) {
      const asset = maint.asset;
      if (!asset) continue;

      const dueDate = toDateOnly(new Date(maint.nextServiceDate));
      const label = companyLabel(asset);
      const plateOrSerial = asset.licensePlate || asset.serialNumber || 'N/D';
      const maintType = maint.maintenanceType || 'Mantenimiento';

      const reminderTitle = `Próx. Service: ${maintType} - ${asset.name} (${dueDate})`;

      const existing = await Reminder.findOne({
        where: {
          linkedEntityType: 'fleet',
          linkedEntityId: String(asset.id),
          dueDate,
          title: reminderTitle,
        },
      });

      if (existing) continue;

      const daysLeft = Math.max(0, Math.ceil((new Date(dueDate) - today) / (1000 * 60 * 60 * 24)));
      const description = [
        `Empresa: ${label}`,
        `Activo: ${asset.name}`,
        `Identificacion: ${plateOrSerial}`,
        `Tipo: ${maintType}`,
        `Fecha próx. service: ${dueDate}`,
        `Faltan ${daysLeft} dias.`,
      ].join('\n');

      const reminder = await Reminder.create({
        title: reminderTitle,
        description,
        type: 'tagged',
        priority: daysLeft <= 7 ? 'high' : 'medium',
        dueDate,
        linkedEntityType: 'fleet',
        linkedEntityId: String(asset.id),
        linkedEntityLabel: asset.name,
        createdBy: owners[0].id,
      });

      await ReminderAssignment.bulkCreate(
        owners.map((owner) => ({ reminderId: reminder.id, staffId: owner.id })),
        { ignoreDuplicates: true }
      );

      const dashboardUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/fleet/${asset.id}`;

      for (const owner of owners) {
        if (!owner.email) continue;
        const html = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937;">
            <h2 style="color: #d97706; margin-bottom: 8px;">Servicio Programado Próximo</h2>
            <p style="margin-top: 0; color: #4b5563;">Se acerca la fecha de un mantenimiento programado.</p>

            <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 14px; margin: 16px 0;">
              <p style="margin: 0 0 8px;"><strong>Empresa:</strong> ${label}</p>
              <p style="margin: 0 0 8px;"><strong>Activo:</strong> ${asset.name}</p>
              <p style="margin: 0 0 8px;"><strong>Identificacion:</strong> ${plateOrSerial}</p>
              <p style="margin: 0 0 8px;"><strong>Tipo de service:</strong> ${maintType}</p>
              <p style="margin: 0;"><strong>Fecha:</strong> ${dueDate} (faltan ${daysLeft} días)</p>
            </div>

            <a href="${dashboardUrl}" style="display:inline-block;background:#d97706;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;">
              Ver activo en Fleet
            </a>

            <p style="margin-top: 18px; font-size: 12px; color: #6b7280;">
              Este email se envía una sola vez por cada alerta generada.
            </p>
          </div>
        `;

        await sendEmail({
          to: owner.email,
          subject: `Fleet Service: ${maintType} - ${asset.name} en ${daysLeft} días`,
          html,
          text: `Próximo service ${maintType}: ${asset.name} (${dueDate}) - Faltan ${daysLeft} días`,
        });
      }

      createdCount += 1;
    }

    console.log(`✅ [CRON - FLEET MAINTENANCE] Alertas mantenimiento creadas: ${createdCount}`);
  } catch (error) {
    console.error('❌ [CRON - FLEET MAINTENANCE] Error:', error.message);
  }
};

const startFleetExpiryRemindersCron = () => {
  if (process.env.ENABLE_FLEET_EXPIRY_REMINDERS === 'false') {
    console.log('ℹ️ Fleet expiry reminders deshabilitado (ENABLE_FLEET_EXPIRY_REMINDERS=false)');
    return;
  }

  console.log(`✅ Cron Fleet reminders activo: 07:15 AM (alerta ${ALERT_DAYS} dias)`);

  cron.schedule('15 7 * * *', async () => {
    await checkFleetExpiryReminders();
  }, {
    scheduled: true,
    timezone: 'America/New_York',
  });
};

module.exports = {
  startFleetExpiryRemindersCron,
  checkFleetExpiryReminders,
};
