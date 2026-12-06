/**
 * Recorta y colapsa espacios internos, conservando mayúsculas y tildes.
 * Es la forma "tal como se escribió" que se guarda para mostrar.
 */
export function limpiarTexto(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Forma canónica para comparar y buscar: trim, espacios colapsados,
 * minúsculas y sin tildes/diacríticos. "  Azúcar  Morena " → "azucar morena".
 */
export function normalizarTexto(s: string | null | undefined): string {
  return limpiarTexto(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}
