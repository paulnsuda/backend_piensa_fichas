import { ValueTransformer } from 'typeorm';

/**
 * PostgreSQL devuelve las columnas numeric como string (para no perder precisión).
 * Este transformer las convierte a number al leer. Usarlo en TODAS las columnas numeric.
 */
export const numericTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | number | null | undefined): number | null => {
    if (value === null || value === undefined) return null;
    return typeof value === 'number' ? value : parseFloat(value);
  },
};
