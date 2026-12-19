const migration001 = require('./001_spinfyot_enhancements');

const MIGRATIONS = [
  migration001
];

async function ensureMigrationsTable(sequelize) {
  const dialect = sequelize.getDialect();
  if (dialect === 'sqlite') {
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name VARCHAR(255) NOT NULL UNIQUE,
        appliedAt DATETIME NOT NULL
      );
    `);
  } else {
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
        \`id\` INTEGER NOT NULL AUTO_INCREMENT,
        \`name\` VARCHAR(255) NOT NULL,
        \`appliedAt\` DATETIME NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uniq_migration_name\` (\`name\`)
      );
    `);
  }
}

async function runMigrations(sequelize) {
  await ensureMigrationsTable(sequelize);
  const [appliedRows] = await sequelize.query('SELECT name FROM schema_migrations;');
  const appliedSet = new Set(appliedRows.map((r) => r.name));

  for (const migration of MIGRATIONS) {
    if (appliedSet.has(migration.name)) continue;
    console.log(`[Migration] Applying ${migration.name}...`);
    await migration.up(sequelize);
    await sequelize.query(
      'INSERT INTO schema_migrations (name, appliedAt) VALUES (?, ?);',
      { replacements: [migration.name, new Date().toISOString()] }
    );
    console.log(`[Migration] Applied ${migration.name}.`);
  }
}

module.exports = { runMigrations, MIGRATIONS };
