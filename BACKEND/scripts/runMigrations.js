require('dotenv').config();
const { syncDatabase, sequelize } = require('../models');

async function main() {
  try {
    await syncDatabase();
    console.log('Database sync and migrations completed.');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

main();
