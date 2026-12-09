'use strict';

/**
 * 🎬 Portafolio para ventas (/our-work)
 * Uso: node run-migration.js 20261208-showcase
 *
 * - ShowcaseItems: título, categoría, ciudad, destacado y oculto de cada foto/video de la galería
 * - ShowcaseProjects: obras elegidas, con las fotos de sus etapas (antes → terminado)
 * - ShowcaseLinks: enlaces personales que se mandan a cada cliente (con contador de visitas)
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = (await queryInterface.showAllTables()).map(t => (typeof t === 'string' ? t : t.tableName));

    if (!tables.includes('ShowcaseItems')) {
      await queryInterface.createTable('ShowcaseItems', {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        url: { type: Sequelize.STRING(1000), allowNull: false, unique: true },
        publicId: { type: Sequelize.STRING, allowNull: true },
        resourceType: { type: Sequelize.STRING(10), allowNull: true },
        title: { type: Sequelize.STRING(160), allowNull: true },
        category: { type: Sequelize.STRING(30), allowNull: true },
        city: { type: Sequelize.STRING(80), allowNull: true },
        featured: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        hidden: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
      console.log('✅ Tabla ShowcaseItems creada');
    } else {
      console.log('ℹ️ Tabla ShowcaseItems ya existe');
    }

    if (!tables.includes('ShowcaseProjects')) {
      await queryInterface.createTable('ShowcaseProjects', {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        idWork: { type: Sequelize.UUID, allowNull: true, unique: true },
        title: { type: Sequelize.STRING(160), allowNull: false },
        category: { type: Sequelize.STRING(30), allowNull: true },
        city: { type: Sequelize.STRING(80), allowNull: true },
        description: { type: Sequelize.TEXT, allowNull: true },
        photos: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },
        featured: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        hidden: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
      console.log('✅ Tabla ShowcaseProjects creada');
    } else {
      console.log('ℹ️ Tabla ShowcaseProjects ya existe');
    }

    if (!tables.includes('ShowcaseLinks')) {
      await queryInterface.createTable('ShowcaseLinks', {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        code: { type: Sequelize.STRING(16), allowNull: false, unique: true },
        recipientName: { type: Sequelize.STRING(120), allowNull: false },
        recipientContact: { type: Sequelize.STRING(160), allowNull: true },
        category: { type: Sequelize.STRING(30), allowNull: true },
        message: { type: Sequelize.TEXT, allowNull: true },
        views: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        firstViewedAt: { type: Sequelize.DATE, allowNull: true },
        lastViewedAt: { type: Sequelize.DATE, allowNull: true },
        isCampaign: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
        createdByStaffId: { type: Sequelize.UUID, allowNull: true },
        createdByName: { type: Sequelize.STRING(120), allowNull: true },
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false },
      });
      console.log('✅ Tabla ShowcaseLinks creada');
    } else {
      console.log('ℹ️ Tabla ShowcaseLinks ya existe');
      const columns = await queryInterface.describeTable('ShowcaseLinks');
      if (!columns.isCampaign) {
        await queryInterface.addColumn('ShowcaseLinks', 'isCampaign', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
        console.log('✅ ShowcaseLinks.isCampaign agregada');
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('ShowcaseLinks').catch(() => {});
    await queryInterface.dropTable('ShowcaseProjects').catch(() => {});
    await queryInterface.dropTable('ShowcaseItems').catch(() => {});
  },
};
