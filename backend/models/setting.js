'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Setting extends Model {
    static associate() {
      // no associations
    }
  }

  Setting.init(
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        defaultValue: 1,
        autoIncrement: false,
      },
      companyName: {
        type: DataTypes.STRING(200),
        defaultValue: 'Superdouble T General Trading PLC',
        field: 'company_name',
      },
      contactPhone: {
        type: DataTypes.STRING(30),
        allowNull: true,
        field: 'contact_phone',
      },

      geofenceRadiusM: {
        type: DataTypes.INTEGER,
        defaultValue: 500,
        field: 'geofence_radius_m',
      },

      shiftStart: {
        type: DataTypes.STRING(10),
        defaultValue: '08:30',
        field: 'shift_start',
      },
      shiftEnd: {
        type: DataTypes.STRING(10),
        defaultValue: '17:30',
        field: 'shift_end',
      },
      graceMinutes: {
        type: DataTypes.INTEGER,
        defaultValue: 15,
        field: 'grace_minutes',
      },

      defaultPassword: {
        type: DataTypes.STRING,
        defaultValue: '1234',
        field: 'default_password',
      },

      autoCheckout: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        field: 'auto_checkout',
      },
      requireSelfie: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        field: 'require_selfie',
      },
      requireLocation: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        field: 'require_location',
      },
      autoAssignSupervisor: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'auto_assign_supervisor',
      },
      lateAlerts: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        field: 'late_alerts',
      },
      leaveNotifications: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        field: 'leave_notifications',
      },
    },
    {
      sequelize,
      modelName: 'Setting',
      tableName: 'settings',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return Setting;
};