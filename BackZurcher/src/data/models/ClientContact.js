const { DataTypes } = require('sequelize');

/**
 * 📇 Contacto de una ficha de cliente: email y/o teléfono.
 * Un email o teléfono pertenece a una sola ficha (índices únicos parciales en la migración).
 * email se guarda en minúsculas; phone solo con los 10 dígitos (sin +1 ni símbolos).
 * source: 'auto' (lo encontró el sistema) | 'manual' (lo cargó alguien a mano)
 */
module.exports = (sequelize) => {
  sequelize.define('ClientContact', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    clientId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    role: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    isPrimary: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    source: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'auto',
    },
  }, {
    tableName: 'ClientContacts',
    timestamps: true,
  });
};
