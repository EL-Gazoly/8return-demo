/** Test-only values for the e2e server. They are not secrets: they protect nothing but a throw-away database. */
export const E2E_PORT = 3101;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
export const E2E_OPS_USER = "ops";
export const E2E_OPS_PASSWORD = "e2e-ops-password";
export const E2E_SESSION_SECRET = "e2e-session-secret-e2e-session-secret";
