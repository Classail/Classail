/// <reference types="jest" />
/// <reference types="node" />
// Test của @classail/web-core: jsdom + Testing Library, biên dịch TSX bằng SWC như apps/web. Chạy: pnpm nx test web-core
module.exports = {
  displayName: 'web-core',
  preset: '../../../jest.preset.js',
  testEnvironment: 'jsdom',
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
  setupFilesAfterEnv: ['<rootDir>/src/test-setup.ts'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  moduleNameMapper: {
    '\\.(css)$': '<rootDir>/src/test-style-mock.ts',
  },
  transform: {
    '^.+\\.[tj]sx?$': [
      '@swc/jest',
      {
        swcrc: false,
        jsc: {
          target: 'es2022',
          parser: { syntax: 'typescript', tsx: true },
          transform: { react: { runtime: 'automatic' } },
        },
        module: { type: 'commonjs' },
      },
    ],
  },
  coverageDirectory: '../../../coverage/libs/shared/web-core',
};
