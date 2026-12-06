const { DataTypes } = require('sequelize');

/**
 * 👥 Ficha de cliente (persona o empresa/constructor).
 * Sus presupuestos, obras, leads, invoices, etc. se encuentran por los emails/teléfonos de sus contactos
 * (ClientContact) y por el nombre de la empresa (= contactCompany del presupuesto).
 */
module.exports = (sequelize) => {
  sequelize.define('Client', {
    idClient: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    companyName: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  }, {
    tableName: 'Clients',
    timestamps: true,
  });
};
