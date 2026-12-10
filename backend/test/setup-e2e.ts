// Integration tests always run against the dedicated test database.
process.env.DB_NAME = process.env.DB_TEST_NAME ?? 'hrms_test';
