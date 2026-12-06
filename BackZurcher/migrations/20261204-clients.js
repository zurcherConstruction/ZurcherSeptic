'use strict';

/**
 * 👥 Clientes — fichas de clientes con sus contactos
 * Uso: node run-migration.js 20261204-clients
 *
 * - Clients: una ficha por cliente (persona o empresa/constructor), con notas internas
 * - ClientContacts: emails y teléfonos de cada ficha. Un email o teléfono pertenece a una sola ficha.
 *
 * Las fichas se llenan solas desde presupuestos, permits, leads, obras, invoices y simple works
 * (la primera vez que se abre la sección Clientes). No modifica ninguna otra tabla.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = (await queryInterface.showAllTables()).map(t => (typeof t === 'string' ? t : t.tableName));

    if (!tables.includes('Clients')) {
      await queryInterface.createTable('Clients', {
        idClient: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        name: { type: Sequelize.STRING, allowNull: false },
        companyName: { type: Sequelize.STRING, allowNull: true },
        notes: { type: Sequelize.TEXT, allowNull: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
      await queryInterface.addIndex('Clients', ['name'], { name: 'clients_name_idx' });
      console.log('✅ Tabla Clients creada');
    } else {
      console.log('ℹ️ Tabla Clients ya existe');
    }

    if (!tables.includes('ClientContacts')) {
      await queryInterface.createTable('ClientContacts', {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        clientId: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: 'Clients', key: 'idClient' },
          onDelete: 'CASCADE',
          onUpdate: 'CASCADE',
        },
        name: { type: Sequelize.STRING, allowNull: true },
        email: { type: Sequelize.STRING, allowNull: true },
        phone: { type: Sequelize.STRING(20), allowNull: true },
        role: { type: Sequelize.STRING, allowNull: true },
        isPrimary: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        source: { type: Sequelize.STRING(20), allowNull: false, defaultValue: 'auto' },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
      await queryInterface.addIndex('ClientContacts', ['clientId'], { name: 'client_contacts_client_idx' });
      await queryInterface.sequelize.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS client_contacts_email_unique ON "ClientContacts" (email) WHERE email IS NOT NULL'
      );
      await queryInterface.sequelize.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS client_contacts_phone_unique ON "ClientContacts" (phone) WHERE phone IS NOT NULL'
      );
      console.log('✅ Tabla ClientContacts creada');
    } else {
      console.log('ℹ️ Tabla ClientContacts ya existe');
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('ClientContacts').catch(() => {});
    await queryInterface.dropTable('Clients').catch(() => {});
  },
};
