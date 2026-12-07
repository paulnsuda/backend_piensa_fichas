/**
 * Redondea solo para MOSTRAR (montos a 2, cantidades/pesos hasta 4).
 * Los cálculos internos nunca se redondean.
 *
 * Redondeo "half away from zero" (negativos simétricos) que funciona con
 * cualquier número finito, incluidos los muy pequeños o grandes que JavaScript
 * escribe en notación exponencial (1e-7, 1e21).
 *
 * Para que 1.005 → 1.01 (en binario 1.005 es 1.00499999…), se compensa el error
 * de representación con un margen relativo de unos pocos ULP antes de redondear.
 */
export function redondear(valor: number, decimales: number): number;
export function redondear(
  valor: number | null,
  decimales: number,
): number | null;
export function redondear(
  valor: number | null,
  decimales: number,
): number | null {
  if (valor === null || !Number.isFinite(valor)) return null;
  if (valor === 0) return 0;

  const d = Math.max(0, Math.trunc(decimales));
  const factor = 10 ** d;
  const absoluto = Math.abs(valor);
  const escalado = absoluto * factor;

  // Ya no hay decimales que redondear en este rango (o el factor desborda)
  if (!Number.isFinite(escalado) || escalado >= Number.MAX_SAFE_INTEGER) {
    return valor;
  }

  // Margen relativo: corrige 1.005 * 100 = 100.49999999999999 → 100.5
  const corregido = escalado * (1 + 4 * Number.EPSILON);
  const resultado = Math.round(corregido) / factor;

  // Sin -0
  return resultado === 0 ? 0 : Math.sign(valor) * resultado;
}
