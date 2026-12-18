'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    static associate(models) {
      // Supervisor ↔ team (self-reference)
      User.belongsTo(models.User, {
        foreignKey: 'supervisorId',
        as: 'supervisor',
      });
      User.hasMany(models.User, {
        foreignKey: 'supervisorId',
        as: 'team',
      });

      User.hasMany(models.Attendance, {
        foreignKey: 'userId',
        as: 'attendance',
      });
      User.hasMany(models.LeaveRequest, {
        foreignKey: 'userId',
        as: 'leaveRequests',
      });
      User.hasMany(models.LeaveRequest, {
        foreignKey: 'reviewedById',
        as: 'reviewedLeaves',
      });
      User.hasMany(models.AuditLog, {
        foreignKey: 'adminId',
        as: 'auditLogs',
      });
    }
  }

  User.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING(150),
        allowNull: false,
      },
      phone: {
        type: DataTypes.STRING(30),
        allowNull: false,
        unique: true,
      },
      passwordHash: {
        type: DataTypes.STRING,
        allowNull: false,
        field: 'password_hash',
      },
      role: {
        type: DataTypes.ENUM('admin', 'supervisor', 'employee'),
        allowNull: false,
      },
      department: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },

      // employee-specific
      employeeCode: {
        type: DataTypes.STRING(30),
        allowNull: true,
        unique: true,
        field: 'employee_code',
      },
      supervisorId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'supervisor_id',
      },
      salesRegion: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'sales_region',
      },

      // assigned location (set by admin via map)
      assignedLat: {
        type: DataTypes.DOUBLE,
        allowNull: true,
        field: 'assigned_lat',
      },
      assignedLng: {
        type: DataTypes.DOUBLE,
        allowNull: true,
        field: 'assigned_lng',
      },
      assignedCity: {
        type: DataTypes.STRING(150),
        allowNull: true,
        field: 'assigned_city',
      },
      assignedRadiusM: {
        type: DataTypes.INTEGER,
        defaultValue: 500,
        field: 'assigned_radius_m',
      },

      photoUrl: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'photo_url',
      },
      active: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
      },

      // device binding
      deviceId: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'device_id',
      },
      deviceBoundAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'device_bound_at',
      },
    },
    {
      sequelize,
      modelName: 'User',
      tableName: 'users',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    }
  );

  return User;
};