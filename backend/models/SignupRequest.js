'use strict';

module.exports = (sequelize, DataTypes) => {
  const SignupRequest = sequelize.define(
    'SignupRequest',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      phone: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      photoUrl: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM('pending', 'approved', 'rejected'),
        allowNull: false,
        defaultValue: 'pending',
      },
      adminNote: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      reviewedBy: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      reviewedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      createdUserId: {
        type: DataTypes.UUID,
        allowNull: true,
      },
    },
    {
      tableName: 'signup_requests',
      underscored: true,
    }
  );

  return SignupRequest;
};