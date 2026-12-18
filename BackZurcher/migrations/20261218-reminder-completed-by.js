'use strict';

/**
 * ✅ Quién completó cada orden del tablero de tareas
 * Uso: node run-migration.js 20261218-reminder-completed-by
 *
 * ReminderAssignments:
 * - completed_by: Staff que marcó la orden como completada (puede ser un admin/owner
 *   completándola en nombre del asignado). NULL si está pendiente o es anterior a este cambio.
 *
 * Es idempotente: si la columna ya existe, no hace nada.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('ReminderAssignments');
    if (table.completed_by) {
      console.log('ℹ️ ReminderAssignments.completed_by ya existe');
      return;
    }
    await queryInterface.addColumn('ReminderAssignments', 'completed_by', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'Staffs', key: 'id' },
      onDelete: 'SET NULL',
    });
    console.log('✅ ReminderAssignments.completed_by agregada');
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('ReminderAssignments', 'completed_by').catch(() => {});
  },
};
