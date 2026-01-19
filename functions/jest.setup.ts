// File: jest.setup.ts
import { jest } from '@jest/globals';

// 1) Turn off Pino’s logging during tests
process.env.LOG_LEVEL = 'silent';

// 2) Stub out express-pino-logger so it never logs in tests
jest.mock('express-pino-logger', () =>
  () => (req: any, res: any, next: () => void) => next()
);