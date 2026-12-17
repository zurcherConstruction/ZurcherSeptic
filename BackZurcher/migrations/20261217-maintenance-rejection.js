'use strict';

/**
 * 🚫 Rechazo de mantenimiento firmado y "no había nadie" desde la app
 * Uso: node run-migration.js 20261217-maintenance-rejection
 *
 * MaintenanceVisits:
 * - client_rejection_pdf_url: PDF del rechazo firmado por el cliente (Cloudinary)
 * - client_rejection_signer_name: nombre de quien firmó el rechazo
 * - no_access_photo_url: foto de prueba cuando no había nadie en la visita
 * - cancel_location: "lat,lng" del celular al cancelar (rechazo o sin acceso)
 * - cancel_distance_m: distancia en metros entre el celular y la casa
 *
 * Es idempotente: si la columna ya existe, no hace nada.
 */
const COLUMNS = {
  client_rejection_pdf_url: { type: 'STRING', length: 500 },
  client_rejection_signer_name: { type: 'STRING', length: 200 },
  no_access_photo_url: { type: 'STRING', length: 500 },
  cancel_location: { type: 'STRING', length: 60 },
  cancel_distance_m: { type: 'INTEGER' },
};

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('MaintenanceVisits');
    for (const [name, def] of Object.entries(COLUMNS)) {
      if (table[name]) {
        console.log(`ℹ️ MaintenanceVisits.${name} ya existe`);
        continue;
      }
      await queryInterface.addColumn('MaintenanceVisits', name, {
        type: def.length ? Sequelize[def.type](def.length) : Sequelize[def.type],
        allowNull: true,
      });
      console.log(`✅ MaintenanceVisits.${name} agregada`);
    }
  },

  async down(queryInterface) {
    for (const name of Object.keys(COLUMNS)) {
      await queryInterface.removeColumn('MaintenanceVisits', name).catch(() => {});
    }
  },
};
