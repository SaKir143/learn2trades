module.exports = {
  testEnvironment: "node",
  testMatch: ["<rootDir>/apps/**/*.spec.ts", "<rootDir>/packages/**/*.spec.ts"],
  transform: {
    "^.+\\.[tj]s$": ["@swc/jest"],
  },
  moduleNameMapper: {
    "^@learn2trades/shared$": "<rootDir>/packages/shared/src/index.ts",
  },
  clearMocks: true,
};
