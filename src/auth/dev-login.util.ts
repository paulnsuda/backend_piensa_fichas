/** El login de desarrollo solo existe fuera de producción y si se pide explícitamente. */
export function isDevLoginEnabled(): boolean {
  return (
    process.env.DEV_LOGIN === 'true' && process.env.NODE_ENV !== 'production'
  );
}

/** Impide arrancar en producción con el login de desarrollo activado. */
export function assertDevLoginNotInProduction(): void {
  if (
    process.env.DEV_LOGIN === 'true' &&
    process.env.NODE_ENV === 'production'
  ) {
    throw new Error(
      'DEV_LOGIN=true no está permitido con NODE_ENV=production. Quita DEV_LOGIN para arrancar.',
    );
  }
}
