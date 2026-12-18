'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Attendance extends Model {
    static associate(models) {
      Attendance.belongsTo(models.User, {
        foreignKey: 'userId',
        as: 'user',
        onDelete: 'CASCADE',
      });
    }
  }

  Attendance.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'user_id',
      },
      date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      clockIn: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'clock_in',
      },
      clockOut: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'clock_out',
      },
      hours: {
        type: DataTypes.FLOAT,
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM('present', 'late', 'absent', 'on_leave'),
        allowNull: false,
      },

      // GPS at check-in
      checkinLat: {
        type: DataTypes.DOUBLE,
        allowNull: true,
        field: 'checkin_lat',
      },
      checkinLng: {
        type: DataTypes.DOUBLE,
        allowNull: true,
        field: 'checkin_lng',
      },
      checkinCity: {
        type: DataTypes.STRING(150),
        allowNull: true,
        field: 'checkin_city',
      },
      mockedGps: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'mocked_gps',
      },
      distanceM: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'distance_m',
      },

      selfieUrl: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'selfie_url',
      },
      deviceId: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'device_id',
      },
    },
    {
      sequelize,
      modelName: 'Attendance',
      tableName: 'attendance',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [
        { unique: true, fields: ['user_id', 'date'] },
        { fields: ['user_id'] },
        { fields: ['date'] },
        { fields: ['status'] },
      ],
    }
  );

  return Attendance;
};