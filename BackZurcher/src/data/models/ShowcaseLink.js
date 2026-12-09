const { DataTypes } = require('sequelize');

/**
 * 🔗 Enlace personal al portafolio (/our-work/:code) que se le manda a un cliente.
 * Muestra su nombre y un mensaje, y cuenta cuántas veces lo abrió.
 */
module.exports = (sequelize) => {
  sequelize.define('ShowcaseLink', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    code: {
      type: DataTypes.STRING(16),
      allowNull: false,
      unique: true,
    },
    recipientName: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    // Teléfono o email del cliente (uso interno, para mandarle el enlace)
    recipientContact: {
      type: DataTypes.STRING(160),
      allowNull: true,
    },
    // Categoría que se muestra primero (null = todo)
    category: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    views: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    firstViewedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    lastViewedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    // Enlace de campaña o publicación (email marketing, redes): no saluda a nadie, solo cuenta visitas
    isCampaign: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    createdByStaffId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    createdByName: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
  });
};
