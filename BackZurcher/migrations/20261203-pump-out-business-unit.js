'use strict';

/**
 * 🚽 Desagotadora — separar sus movimientos y llevar la cuenta con el empleado
 * Uso: node run-migration.js 20261203-pump-out-business-unit
 *
 * - Expenses.isPumpOut / Incomes.isPumpOut (boolean, default false)
 * - Marca como Desagotadora los ingresos ya existentes que vienen de invoices de desagote (PMP)
 * - Tabla PumpOutMonthlyReports: liquidación mensual (PDF) y saldo final de cada mes
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    for (const table of ['Expenses', 'Incomes']) {
      const columns = await queryInterface.describeTable(table);
      if (!columns.isPumpOut) {
        await queryInterface.addColumn(table, 'isPumpOut', {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        });
        console.log(`✅ ${table}.isPumpOut agregada`);
      } else {
        console.log(`ℹ️ ${table}.isPumpOut ya existe`);
      }
    }

    const tables = (await queryInterface.showAllTables()).map(t => (typeof t === 'string' ? t : t.tableName));
    if (!tables.includes('PumpOutMonthlyReports')) {
      await queryInterface.createTable('PumpOutMonthlyReports', {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        month: { type: Sequelize.STRING(7), allowNull: false, unique: true },
        fileUrl: { type: Sequelize.STRING(1000), allowNull: true },
        publicId: { type: Sequelize.STRING, allowNull: true },
        originalName: { type: Sequelize.STRING, allowNull: true },
        closingBalance: { type: Sequelize.DECIMAL(10, 2), allowNull: true },
        notes: { type: Sequelize.TEXT, allowNull: true },
        uploadedByStaffId: { type: Sequelize.UUID, allowNull: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
      console.log('✅ Tabla PumpOutMonthlyReports creada');
    } else {
      console.log('ℹ️ Tabla PumpOutMonthlyReports ya existe');
    }

    const [, result] = await queryInterface.sequelize.query(`
      UPDATE "Incomes" i SET "isPumpOut" = true
      FROM "CustomInvoices" ci
      WHERE i."customInvoiceId" = ci.id AND ci."invoiceType" = 'PMP' AND i."isPumpOut" = false
    `);
    console.log(`✅ Ingresos de desagote existentes marcados: ${result?.rowCount ?? 0}`);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('PumpOutMonthlyReports').catch(() => {});
    for (const table of ['Expenses', 'Incomes']) {
      const columns = await queryInterface.describeTable(table);
      if (columns.isPumpOut) await queryInterface.removeColumn(table, 'isPumpOut');
    }
  },
};
