const sequelize = require('../config/database');
const { DataTypes } = require('sequelize');

const StudentStatusHistory = sequelize.define('StudentStatusHistory', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  studentId: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  previousStatus: {
    type: DataTypes.STRING,
    allowNull: true
  },
  newStatus: {
    type: DataTypes.STRING,
    allowNull: false
  },
  remarks: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  updatedByRole: {
    type: DataTypes.STRING,
    allowNull: false
  },
  updatedById: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  updatedByName: {
    type: DataTypes.STRING,
    allowNull: false
  },
  updatedByCounsellorCode: {
    type: DataTypes.STRING,
    allowNull: true
  }
}, {
  timestamps: true,
  tableName: 'student_status_histories'
});

module.exports = StudentStatusHistory;
