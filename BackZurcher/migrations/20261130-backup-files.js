'use strict';

/**
 * 💾 Respaldo en Google Drive — registro de archivos ya respaldados
 * Uso: node run-migration.js 20261130-backup-files
 *
 * BackupFiles: una fila por archivo de Cloudinary copiado a la unidad compartida de Drive
 * (así el respaldo de cada noche sube solo lo nuevo).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    if (tables.includes('BackupFiles')) {
      console.log('ℹ️ BackupFiles ya existe');
      return;
    }
    await queryInterface.createTable('BackupFiles', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      url: { type: Sequelize.TEXT, allowNull: false },
      driveFileId: { type: Sequelize.STRING(128), allowNull: true },
      folder: { type: Sequelize.TEXT, allowNull: true },
      size: { type: Sequelize.BIGINT, allowNull: true },
      status: { type: Sequelize.STRING(20), allowNull: false, defaultValue: 'done' }, // done | missing
      attempts: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      lastError: { type: Sequelize.TEXT, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('BackupFiles', ['url'], { unique: true, name: 'backup_files_url_unique' });
    console.log('✅ BackupFiles creada');
  },

  async down(queryInterface) {
    await queryInterface.dropTable('BackupFiles');
  },
};
