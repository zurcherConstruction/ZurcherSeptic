const { DataTypes } = require('sequelize');

/**
 * 🚽 Liquidación mensual de la Desagotadora (PDF generado con ZurcherAI) — una por mes
 * closingBalance: saldo final según la liquidación (positivo = el empleado le debe a la empresa,
 * negativo = la empresa le debe al empleado). Si está cargado, pasa a ser el saldo oficial al cierre
 * de ese mes y el sistema arrastra desde ahí.
 */
module.exports = (sequelize) => {
  sequelize.define('PumpOutMonthlyReport', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    month: {
      type: DataTypes.STRING(7), // YYYY-MM
      allowNull: false,
      unique: true,
    },
    fileUrl: {
      type: DataTypes.STRING(1000),
      allowNull: true,
    },
    publicId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    originalName: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    closingBalance: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    uploadedByStaffId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  });
};
