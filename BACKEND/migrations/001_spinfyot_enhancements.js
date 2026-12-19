/**
 * Migration 001: Spinfyot Enhancements
 * - Expands students.status on MySQL/TiDB from ENUM to VARCHAR(100) to support
 *   granular post-enrollment workflow statuses while preserving existing records.
 * - Creates student_status_histories, counsellor_shared_documents, and counsellor_notes tables.
 */
module.exports = {
  name: '001_spinfyot_enhancements',

  async up(sequelize) {
    const dialect = sequelize.getDialect();

    if (dialect === 'sqlite') {
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS student_status_histories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          studentId INTEGER NOT NULL,
          previousStatus VARCHAR(255),
          newStatus VARCHAR(255) NOT NULL,
          remarks TEXT,
          updatedByRole VARCHAR(50) NOT NULL,
          updatedById INTEGER NOT NULL,
          updatedByName VARCHAR(255) NOT NULL,
          updatedByCounsellorCode VARCHAR(100),
          createdAt DATETIME NOT NULL,
          updatedAt DATETIME NOT NULL
        );
      `);

      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS counsellor_shared_documents (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          counsellorId INTEGER NOT NULL,
          uploadedByAdminId INTEGER NOT NULL,
          title VARCHAR(255) NOT NULL,
          description TEXT,
          originalName VARCHAR(255) NOT NULL,
          fileName VARCHAR(255) NOT NULL,
          filePath VARCHAR(500) NOT NULL,
          mimeType VARCHAR(255) NOT NULL,
          fileSize INTEGER,
          isRevoked TINYINT(1) DEFAULT 0,
          revokedAt DATETIME,
          createdAt DATETIME NOT NULL,
          updatedAt DATETIME NOT NULL
        );
      `);

      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS counsellor_notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          counsellorId INTEGER NOT NULL,
          title VARCHAR(255) NOT NULL,
          content TEXT NOT NULL,
          createdAt DATETIME NOT NULL,
          updatedAt DATETIME NOT NULL
        );
      `);
    } else {
      // MySQL / TiDB: expand students.status ENUM -> VARCHAR(100) if students table already exists
      try {
        await sequelize.query("ALTER TABLE `students` MODIFY COLUMN `status` VARCHAR(100) NOT NULL DEFAULT 'New';");
      } catch (e) {
        // Table may not exist yet on fresh DB; sequelize.sync() will create it with VARCHAR(100)
      }

      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS \`student_status_histories\` (
          \`id\` INTEGER NOT NULL AUTO_INCREMENT,
          \`studentId\` INTEGER NOT NULL,
          \`previousStatus\` VARCHAR(255),
          \`newStatus\` VARCHAR(255) NOT NULL,
          \`remarks\` TEXT,
          \`updatedByRole\` VARCHAR(50) NOT NULL,
          \`updatedById\` INTEGER NOT NULL,
          \`updatedByName\` VARCHAR(255) NOT NULL,
          \`updatedByCounsellorCode\` VARCHAR(100),
          \`createdAt\` DATETIME NOT NULL,
          \`updatedAt\` DATETIME NOT NULL,
          PRIMARY KEY (\`id\`)
        );
      `);

      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS \`counsellor_shared_documents\` (
          \`id\` INTEGER NOT NULL AUTO_INCREMENT,
          \`counsellorId\` INTEGER NOT NULL,
          \`uploadedByAdminId\` INTEGER NOT NULL,
          \`title\` VARCHAR(255) NOT NULL,
          \`description\` TEXT,
          \`originalName\` VARCHAR(255) NOT NULL,
          \`fileName\` VARCHAR(255) NOT NULL,
          \`filePath\` VARCHAR(500) NOT NULL,
          \`mimeType\` VARCHAR(255) NOT NULL,
          \`fileSize\` INTEGER,
          \`isRevoked\` TINYINT(1) DEFAULT 0,
          \`revokedAt\` DATETIME,
          \`createdAt\` DATETIME NOT NULL,
          \`updatedAt\` DATETIME NOT NULL,
          PRIMARY KEY (\`id\`)
        );
      `);

      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS \`counsellor_notes\` (
          \`id\` INTEGER NOT NULL AUTO_INCREMENT,
          \`counsellorId\` INTEGER NOT NULL,
          \`title\` VARCHAR(255) NOT NULL,
          \`content\` TEXT NOT NULL,
          \`createdAt\` DATETIME NOT NULL,
          \`updatedAt\` DATETIME NOT NULL,
          PRIMARY KEY (\`id\`)
        );
      `);
    }
  }
};
