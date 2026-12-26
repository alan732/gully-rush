export function logInfo(scope: string, message: string, meta?: Record<string, unknown>): void {
  const ts = new Date().toISOString();
  if (meta) {
    console.log(`[${ts}] [INFO] [${scope}] ${message}`, JSON.stringify(meta));
  } else {
    console.log(`[${ts}] [INFO] [${scope}] ${message}`);
  }
}

export function logWarn(scope: string, message: string, meta?: Record<string, unknown>): void {
  const ts = new Date().toISOString();
  if (meta) {
    console.warn(`[${ts}] [WARN] [${scope}] ${message}`, JSON.stringify(meta));
  } else {
    console.warn(`[${ts}] [WARN] [${scope}] ${message}`);
  }
}

export function logError(scope: string, message: string, err?: unknown): void {
  const ts = new Date().toISOString();
  console.error(`[${ts}] [ERROR] [${scope}] ${message}`, err instanceof Error ? err.message : err ?? '');
}
