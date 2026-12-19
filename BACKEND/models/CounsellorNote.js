const sequelize = require('../config/database');
const { DataTypes } = require('sequelize');

const CounsellorNote = sequelize.define('CounsellorNote', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  counsellorId: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false
  }
}, {
  timestamps: true,
  tableName: 'counsellor_notes'
});

module.exports = CounsellorNote;
