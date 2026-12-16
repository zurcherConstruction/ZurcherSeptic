'use strict';

/**
 * ⚖️ Nuevo tipo de gasto "Abogados" (honorarios y gastos legales)
 * Uso: node run-migration.js 20261215-abogados-expense-type
 *
 * Agrega 'Abogados' a los enums de Expenses.typeExpense y Receipts.type.
 * Es idempotente: si el valor ya existe, no hace nada.
 */
const VALUE = 'Abogados';
const ENUMS = ['enum_Expenses_typeExpense', 'enum_Receipts_type'];

module.exports = {
  async up(queryInterface) {
    const sequelize = queryInterface.sequelize;
    for (const enumName of ENUMS) {
      const [rows] = await sequelize.query(
        `SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
          WHERE t.typname = :enumName AND e.enumlabel = :value`,
        { replacements: { enumName, value: VALUE } }
      );
      if (rows.length) {
        console.log(`ℹ️ '${VALUE}' ya existe en ${enumName}`);
        continue;
      }
      await sequelize.query(`ALTER TYPE "${enumName}" ADD VALUE IF NOT EXISTS '${VALUE}';`);
      console.log(`✅ '${VALUE}' agregado a ${enumName}`);
    }
  },

  // Postgres no permite quitar valores de un enum; no hay down.
  async down() {},
};
