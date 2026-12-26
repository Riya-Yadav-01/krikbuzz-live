/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts'],
  setupFilesAfterFramework: [],
  globals: {
    'ts-jest': {
      tsconfig: { strict: false },
    },
  },
  testTimeout: 15000,
};
