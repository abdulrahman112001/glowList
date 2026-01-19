// File: jest.config.js

module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  verbose: true,                     // ✅ show ticks and crosses
  silent: true,                      // 🤫 suppress console.log etc.
  setupFiles: ['<rootDir>/jest.setup.ts'],
  testMatch: ['**/*.test.ts'],       // still pick up both test files
  moduleFileExtensions: ['ts','js','json','node'],
};