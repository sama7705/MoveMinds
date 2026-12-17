// config.ts reads window.location at import time; give the node test environment a minimal window.
const g = globalThis as unknown as { window?: unknown };
g.window ??= { location: { search: '' }, innerWidth: 1440, innerHeight: 900 };
