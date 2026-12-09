const { DataTypes } = require('sequelize');

/**
 * 🎬 Portafolio para ventas (/our-work): datos de cada foto o video de la galería (carpeta
 * work_gallery de Cloudinary). Se identifica por la URL porque hay dos cuentas de Cloudinary y el
 * public_id solo no alcanza. Si una foto no tiene fila acá, se muestra igual, sin título.
 */
module.exports = (sequelize) => {
  sequelize.define('ShowcaseItem', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    url: {
      type: DataTypes.STRING(1000),
      allowNull: false,
      unique: true,
    },
    publicId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    resourceType: {
      type: DataTypes.STRING(10), // image | video
      allowNull: true,
    },
    title: {
      type: DataTypes.STRING(160),
      allowNull: true,
    },
    // atu | conventional | drainfield | replacement | commercial | maintenance | other
    category: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    city: {
      type: DataTypes.STRING(80),
      allowNull: true,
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
