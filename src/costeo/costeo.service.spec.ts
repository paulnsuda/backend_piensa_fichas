import { CosteoService, LineaCosteo } from './costeo.service';
import { redondear } from './redondear.util';

/** |real − esperado| ≤ tolerancia (las fichas de la profesora están redondeadas a 2 decimales). */
function cerca(real: number | null, esperado: number, tolerancia = 0.01) {
  expect(real).not.toBeNull();
  expect(Math.abs((real as number) - esperado)).toBeLessThanOrEqual(tolerancia);
}

const lineasFactor1 = (pares: [number, number][]): LineaCosteo[] =>
  pares.map(([cantidadKg, costoKgFinal]) => ({
    cantidadKg,
    costoKgFinal,
    factorCorreccion: 1,
  }));

describe('CosteoService', () => {
  const costeo = new CosteoService();

  describe('calcularPrueba (base de datos de la profesora)', () => {
    it('Tocino: subproducto casi todo el bruto', () => {
      const r = costeo.calcularPrueba({
        precioKg: 18,
        pesoBruto: 0.25,
        pesoNeto: 0.02,
        pesoDesperdicio: 0,
        pesoSubproducto: 0.23,
      });
      expect(r.costoKgFinal).toBeCloseTo(18, 6);
      expect(r.factorCorreccion).toBeCloseTo(12.5, 6);
      expect(r.rendimiento).toBeCloseTo(8, 6);
      expect(r.netoEquivalente).toBeCloseTo(0.08, 6);
      expect(r.subproductoEquivalente).toBeCloseTo(0.92, 6);
      expect(r.desperdicioEquivalente).toBe(0);
    });

    it('Lomo de cerdo: con desperdicio', () => {
      const r = costeo.calcularPrueba({
        precioKg: 6,
        pesoBruto: 0.6,
        pesoNeto: 0.5,
        pesoDesperdicio: 0.1,
        pesoSubproducto: 0,
      });
      expect(r.costoKgFinal).toBeCloseTo(7.2, 6);
      expect(r.factorCorreccion).toBeCloseTo(1.2, 6);
      expect(r.rendimiento).toBeCloseTo(83.33, 2);
      expect(r.desperdicioEquivalente).toBeCloseTo(0.1667, 4);
    });

    it('Leche', () => {
      const r = costeo.calcularPrueba({
        precioKg: 0.99,
        pesoBruto: 0.5,
        pesoNeto: 0.05,
        pesoDesperdicio: 0,
        pesoSubproducto: 0.45,
      });
      expect(r.costoKgFinal).toBeCloseTo(0.99, 6);
      expect(r.factorCorreccion).toBeCloseTo(10, 6);
    });

    it('Comino: pesos de 4 decimales que cuadran', () => {
      const p = {
        precioKg: 9,
        pesoBruto: 0.03,
        pesoNeto: 0.0002,
        pesoDesperdicio: 0,
        pesoSubproducto: 0.0298,
      };
      expect(costeo.validarPesos(p)).toEqual([]);
      expect(costeo.calcularPrueba(p).costoKgFinal).toBeCloseTo(9, 6);
    });

    it('devuelve null (no Infinity) si el neto o el bruto son 0', () => {
      const r = costeo.calcularPrueba({
        precioKg: 5,
        pesoBruto: 0,
        pesoNeto: 0,
        pesoDesperdicio: 0,
        pesoSubproducto: 0,
      });
      expect(Object.values(r).every((v) => v === null)).toBe(true);
    });
  });

  describe('validarPesos', () => {
    it('rechaza pesos que no cuadran con el bruto', () => {
      expect(
        costeo.validarPesos({
          pesoBruto: 1,
          pesoNeto: 0.75,
          pesoDesperdicio: 0.925,
          pesoSubproducto: 0,
        }),
      ).toEqual([
        'Neto + desperdicio + subproducto (1.675) debe ser igual al peso bruto (1)',
      ]);
    });

    it('rechaza neto 0', () => {
      const errores = costeo.validarPesos({
        pesoBruto: 1,
        pesoNeto: 0,
        pesoDesperdicio: 1,
        pesoSubproducto: 0,
      });
      expect(errores).toEqual(['El peso neto debe ser mayor que 0']);
    });

    it('rechaza bruto 0 y pesos negativos', () => {
      const errores = costeo.validarPesos({
        pesoBruto: 0,
        pesoNeto: 0.5,
        pesoDesperdicio: -0.2,
        pesoSubproducto: -0.3,
      });
      expect(errores).toContain('El peso bruto debe ser mayor que 0');
      expect(errores).toContain('El peso de desperdicio no puede ser negativo');
      expect(errores).toContain('El peso de subproducto no puede ser negativo');
    });

    it('acepta una diferencia dentro de la tolerancia de 0.001 kg', () => {
      expect(
        costeo.validarPesos({
          pesoBruto: 1,
          pesoNeto: 0.7995,
          pesoDesperdicio: 0.2,
          pesoSubproducto: 0,
        }),
      ).toEqual([]);
    });
  });

  describe('calcularFicha (fichas de ejemplo de la profesora)', () => {
    it('Puré de papa rosa', () => {
      const r = costeo.calcularFicha({
        lineas: lineasFactor1([
          [0.4, 1.74],
          [0.1, 0.99],
          [0.04, 8.96],
          [0.003, 1],
          [0.001, 9],
          [0.1, 1.93],
        ]),
        tamanoPorcionKg: 0.07,
        multiplicadorPvp: 3,
      });
      cerca(r.costoReceta, 1.36);
      expect(r.pesoTotal).toBeCloseTo(0.644, 6);
      cerca(r.numPorciones, 9.2);
      cerca(r.costoPorcion, 0.15);
      cerca(r.pvp, 0.44);
      cerca(r.costoKgElaboracion, 2.11);
      // factor 1 → gramaje bruto = cantidad
      expect(r.lineas[0]).toEqual({
        subtotal: expect.closeTo(0.696, 6),
        gramajeBrutoComprar: 0.4,
      });
    });

    it('Filet Mignon (subfichas como líneas con factor 1) — ejemplo de control de CLAUDE.md', () => {
      const r = costeo.calcularFicha({
        lineas: lineasFactor1([
          [0.1, 8.17],
          [0.05, 1.7],
          [0.02, 2.76],
          [0.07, 2.11],
          [0.08, 6.29],
        ]),
        tamanoPorcionKg: 0.25,
        multiplicadorPvp: 3,
      });
      cerca(r.costoReceta, 1.61);
      expect(r.pesoTotal).toBeCloseTo(0.32, 6);
      expect(r.numPorciones).toBeCloseTo(1.28, 6);
      cerca(r.costoPorcion, 1.26);
      cerca(r.pvp, 3.77);
      cerca(r.costoKgElaboracion, 5.02);
      // costoPorcion = tamanoPorcionKg × costoKgElaboracion
      expect(r.costoPorcion).toBeCloseTo(0.25 * (r.costoKgElaboracion as number), 10);
    });

    it('gramajeBrutoComprar usa el factor de corrección', () => {
      const r = costeo.calcularFicha({
        lineas: [{ cantidadKg: 0.02, costoKgFinal: 18, factorCorreccion: 12.5 }],
        tamanoPorcionKg: 0.02,
        multiplicadorPvp: 3,
      });
      expect(r.lineas[0].gramajeBrutoComprar).toBeCloseTo(0.25, 6);
      expect(r.lineas[0].subtotal).toBeCloseTo(0.36, 6);
    });

    it('pesoTotal 0 → los valores que dividen son null', () => {
      const r = costeo.calcularFicha({
        lineas: [],
        tamanoPorcionKg: 0.25,
        multiplicadorPvp: 3,
      });
      expect(r).toEqual({
        lineas: [],
        costoReceta: 0,
        pesoTotal: 0,
        numPorciones: null,
        costoPorcion: null,
        pvp: null,
        costoKgElaboracion: null,
      });
    });

    it('tamanoPorcionKg 0 → raciones, costo por porción y PVP null; costo kg sí se calcula', () => {
      const r = costeo.calcularFicha({
        lineas: lineasFactor1([[0.5, 2]]),
        tamanoPorcionKg: 0,
        multiplicadorPvp: 3,
      });
      expect(r.numPorciones).toBeNull();
      expect(r.costoPorcion).toBeNull();
      expect(r.pvp).toBeNull();
      expect(r.costoKgElaboracion).toBeCloseTo(2, 6);
    });
  });

  describe('redondear', () => {
    it('redondea solo al mostrar, sin errores de coma flotante', () => {
      expect(redondear(1.005, 2)).toBe(1.01);
      expect(redondear(83.33333, 2)).toBe(83.33);
      expect(redondear(0.00015, 4)).toBe(0.0002);
      expect(redondear(-1.005, 2)).toBe(-1.01);
      expect(redondear(null, 2)).toBeNull();
    });

    it('funciona con números muy pequeños y en notación exponencial', () => {
      expect(redondear(1e-7, 4)).toBe(0);
      expect(Object.is(redondear(-1e-7, 4), -0)).toBe(false); // sin -0
      expect(redondear(0.00005, 4)).toBe(0.0001);
      expect(redondear(5e-5, 4)).toBe(0.0001);
      expect(redondear(1.5e-3, 3)).toBe(0.002);
      expect(redondear(1e21, 2)).toBe(1e21);
    });

    it('negativos simétricos y valores normales', () => {
      expect(redondear(-1.005, 2)).toBe(-1.01);
      expect(redondear(565.2149, 2)).toBe(565.21);
      expect(redondear(-565.2149, 2)).toBe(-565.21);
      expect(redondear(2.675, 2)).toBe(2.68);
      expect(redondear(1.2345, 0)).toBe(1);
      expect(redondear(0, 2)).toBe(0);
    });

    it('Infinity y NaN → null', () => {
      expect(redondear(Infinity, 2)).toBeNull();
      expect(redondear(-Infinity, 2)).toBeNull();
      expect(redondear(NaN, 2)).toBeNull();
    });
  });
});
