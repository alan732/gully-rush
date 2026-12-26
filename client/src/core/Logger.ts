export const logger = {
  info(scope: string, message: string, data?: unknown) {
    if (data !== undefined) {
      console.log(`[GULLY RUSH] [${scope}] ${message}`, data);
    } else {
      console.log(`[GULLY RUSH] [${scope}] ${message}`);
    }
  },
  warn(scope: string, message: string, data?: unknown) {
    if (data !== undefined) {
      console.warn(`[GULLY RUSH] [${scope}] ${message}`, data);
    } else {
      console.warn(`[GULLY RUSH] [${scope}] ${message}`);
    }
  },
  error(scope: string, message: string, err?: unknown) {
    console.error(`[GULLY RUSH] [${scope}] ${message}`, err ?? '');
  },
};
