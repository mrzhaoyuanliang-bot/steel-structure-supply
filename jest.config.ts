import type { Config } from "jest";
import nextJest from "next/jest.js";

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files
  dir: "./",
});

const config: Config = {
  // Add more setup options before each test is run
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],

  // Module file extensions for modules
  moduleFileExtensions: ["ts", "tsx", "js", "jsx"],

  // Test file match pattern
  testMatch: ["<rootDir>/src/**/*.test.(ts|tsx|js)", "<rootDir>/src/**/*.spec.(ts|tsx|js)"],

  // An array of regexp pattern strings that are matched against all module paths before those paths are to the 'module name' mapper.
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },

  // An array of directory names to be searched recursively up from the requiring module's location.
  moduleDirectories: ["node_modules"],

  // The test environment
  testEnvironment: "jsdom",

  // Collect coverage from files
  collectCoverageFrom: [
    "src/**/*.(ts|tsx)",
    "!src/**/*.d.ts",
    "!src/**/*.stories.(ts|tsx)",
    "!src/**/__tests__/**",
    "!src/**/*.test.(ts|tsx)",
  ],

  // Coverage thresholds
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70,
    },
  },

  // Coverage reporters
  coverageReporters: ["text", "lcov", "html"],

  // Transform
  transform: {
    "^.+\\.(js|jsx)$": "babel-jest",
  },
};

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
export default createJestConfig(config);
