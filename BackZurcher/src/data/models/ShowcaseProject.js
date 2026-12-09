const { DataTypes } = require('sequelize');

/**
 * 🏗️ Proyecto del portafolio (/our-work): una obra con las fotos elegidas de sus etapas
 * (antes, excavación, sistema instalado, terminado). En la página pública solo se muestra la
 * ciudad, nunca la dirección.
 * photos: [{ url, stage }] en el orden en que se muestran.
 */
module.exports = (sequelize) => {
  sequelize.define('ShowcaseProject', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    idWork: {
      type: DataTypes.UUID,
      allowNull: true,
      unique: true,
    },
    title: {
      type: DataTypes.STRING(160),
      allowNull: false,
    },
    category: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    city: {
      type: DataTypes.STRING(80),
      allowNull: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    photos: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    featured: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    hidden: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  });
};
