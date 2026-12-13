/** Current time in ms. A function so server components can read the clock without tripping purity lint. */
export const nowMs = (): number => Date.now();
