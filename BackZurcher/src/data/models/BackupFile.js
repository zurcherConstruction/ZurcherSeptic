const { DataTypes } = require('sequelize');

// 💾 Archivo de Cloudinary ya copiado al respaldo de Google Drive
module.exports = (sequelize) => {
  return sequelize.define('BackupFile', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    url: { type: DataTypes.TEXT, allowNull: false, unique: true },
    driveFileId: { type: DataTypes.STRING(128), allowNull: true },
    folder: { type: DataTypes.TEXT, allowNull: true },
    size: { type: DataTypes.BIGINT, allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'done' }, // done | missing
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lastError: { type: DataTypes.TEXT, allowNull: true },
  }, {
    tableName: 'BackupFiles',
    timestamps: true,
  });
};
