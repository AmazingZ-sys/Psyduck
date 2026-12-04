export {
  connectDatabase,
  createDatabase,
  type Database,
  type DatabaseClient,
  type DatabaseClientOptions,
} from "./client.js";
export {
  checkDatabaseCompatibility,
  type CheckCompatibilityOptions,
  type CompatibilityIssue,
  type CompatibilityIssueCode,
  type DatabaseCompatibilityReport,
} from "./check-compat.js";
export {
  getExpectedMigrationCount,
  readMigrationDescriptors,
  resolveMigrationsFolder,
  type MigrationDescriptor,
} from "./migration-meta.js";
export { runMigrations, type MigrationRunResult } from "./migrate.js";
export { seedDatabase, type SeedOptions, type SeedResult } from "./seed.js";
export { seedResumeContent, type SeedResumeResult } from "./seed-resume.js";
export * from "./schema/index.js";
