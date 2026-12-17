/// <reference types="jest" />
/// <reference types="node" />
// Test web: jsdom + Testing Library, biên dịch TSX bằng SWC. Chạy: pnpm nx test @classail/web
module.exports = {
  displayName: '@classail/web',
  preset: '../../jest.preset.js',
  testEnvironment: 'jsdom',
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
  setupFilesAfterEnv: ['<rootDir>/src/test-setup.ts'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '\\.(css)$': '<rootDir>/src/test-style-mock.ts',
  },
  transform: {
    '^.+\\.[tj]sx?$': [
      '@swc/jest',
      {
        swcrc: false,
        jsc: {
          target: 'es2022',
          // decorators: quizExport.test.ts nạp bộ đọc tệp nhập của API (lớp NestJS) để test vòng tròn.
          parser: { syntax: 'typescript', tsx: true, decorators: true },
          transform: {
            react: { runtime: 'automatic' },
            legacyDecorator: true,
          },
        },
        module: { type: 'commonjs' },
      },
    ],
  },
  coverageDirectory: '../../coverage/apps/web',
};
