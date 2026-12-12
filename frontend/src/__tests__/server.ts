import { setupServer } from 'msw/node';

/** Starts with no handlers. Add them in each test with `server.use(...)`. */
export const server = setupServer();

/** Builds a full API address, for example `apiUrl('/projects')`. */
export const apiUrl = (path: string): string => `${import.meta.env.VITE_API_URL}/api/v1${path}`;
