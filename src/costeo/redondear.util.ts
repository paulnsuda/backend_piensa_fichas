/**
 * Redondea solo para MOSTRAR (montos a 2, cantidades/pesos hasta 4).
 * Los cálculos internos nunca se redondean.
 * Usa notación exponencial para evitar errores de coma flotante (1.005 → 1.01).
 */
export function redondear(valor: number, decimales: number): number;
export function redondear(valor: number | null, decimales: number): number | null;
export function redondear(
  valor: number | null,
  decimales: number,
): number | null {
  if (valor === null || !Number.isFinite(valor)) return null;
  const signo = valor < 0 ? -1 : 1;
  const absoluto = Math.abs(valor);
  const redondeado = Number(
    `${Math.round(Number(`${absoluto}e${decimales}`))}e-${decimales}`,
  );
  return signo * redondeado;
}
