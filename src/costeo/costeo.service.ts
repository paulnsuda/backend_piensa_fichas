import { Injectable } from '@nestjs/common';
import { redondear } from './redondear.util';

/** Tolerancia para que neto + desperdicio + subproducto cuadre con el bruto (kg). */
export const TOLERANCIA_PESOS_KG = 0.001;

export interface PesosPrueba {
  pesoBruto: number;
  pesoNeto: number;
  pesoDesperdicio: number;
  pesoSubproducto: number;
}

export interface DatosPrueba extends PesosPrueba {
  precioKg: number;
}

export interface CalculoPrueba {
  rendimiento: number | null;
  factorCorreccion: number | null;
  costoKgFinal: number | null;
  netoEquivalente: number | null;
  desperdicioEquivalente: number | null;
  subproductoEquivalente: number | null;
}

export interface LineaCosteo {
  cantidadKg: number;
  costoKgFinal: number;
  factorCorreccion: number;
}

export interface DatosFicha {
  lineas: LineaCosteo[];
  tamanoPorcionKg: number;
  multiplicadorPvp: number;
}

export interface CalculoFicha {
  lineas: { subtotal: number; gramajeBrutoComprar: number }[];
  costoReceta: number;
  pesoTotal: number;
  numPorciones: number | null;
  costoPorcion: number | null;
  pvp: number | null;
  costoKgElaboracion: number | null;
}

/**
 * Único lugar del backend con las fórmulas de costeo (CLAUDE.md §4).
 * Funciones puras: sin BD y sin redondeo (redondear solo al mostrar).
 */
@Injectable()
export class CosteoService {
  calcularPrueba(p: DatosPrueba): CalculoPrueba {
    const { precioKg, pesoBruto, pesoNeto, pesoDesperdicio, pesoSubproducto } =
      p;
    const brutoValido = pesoBruto > 0;
    const netoValido = pesoNeto > 0;

    return {
      rendimiento: brutoValido ? (pesoNeto / pesoBruto) * 100 : null,
      factorCorreccion: netoValido ? pesoBruto / pesoNeto : null,
      costoKgFinal: netoValido
        ? (precioKg * pesoBruto - pesoSubproducto * precioKg) / pesoNeto
        : null,
      netoEquivalente: brutoValido ? pesoNeto / pesoBruto : null,
      desperdicioEquivalente: brutoValido ? pesoDesperdicio / pesoBruto : null,
      subproductoEquivalente: brutoValido ? pesoSubproducto / pesoBruto : null,
    };
  }

  validarPesos(p: PesosPrueba): string[] {
    const errores: string[] = [];
    if (!(p.pesoBruto > 0)) errores.push('El peso bruto debe ser mayor que 0');
    if (!(p.pesoNeto > 0)) errores.push('El peso neto debe ser mayor que 0');
    if (!(p.pesoDesperdicio >= 0)) {
      errores.push('El peso de desperdicio no puede ser negativo');
    }
    if (!(p.pesoSubproducto >= 0)) {
      errores.push('El peso de subproducto no puede ser negativo');
    }

    const suma = p.pesoNeto + p.pesoDesperdicio + p.pesoSubproducto;
    if (!(Math.abs(suma - p.pesoBruto) <= TOLERANCIA_PESOS_KG)) {
      errores.push(
        `Neto + desperdicio + subproducto (${redondear(suma, 4)}) debe ser igual al peso bruto (${redondear(p.pesoBruto, 4)})`,
      );
    }
    return errores;
  }

  calcularFicha(f: DatosFicha): CalculoFicha {
    const lineas = f.lineas.map((l) => ({
      subtotal: l.cantidadKg * l.costoKgFinal,
      gramajeBrutoComprar: l.cantidadKg * l.factorCorreccion,
    }));

    const costoReceta = lineas.reduce((s, l) => s + l.subtotal, 0);
    const pesoTotal = f.lineas.reduce((s, l) => s + l.cantidadKg, 0);

    const hayPeso = pesoTotal > 0;
    const hayPorcion = f.tamanoPorcionKg > 0;

    const numPorciones =
      hayPeso && hayPorcion ? pesoTotal / f.tamanoPorcionKg : null;
    const costoPorcion =
      numPorciones !== null ? costoReceta / numPorciones : null;
    const pvp = costoPorcion !== null ? costoPorcion * f.multiplicadorPvp : null;

    return {
      lineas,
      costoReceta,
      pesoTotal,
      numPorciones,
      costoPorcion,
      pvp,
      costoKgElaboracion: hayPeso ? costoReceta / pesoTotal : null,
    };
  }

  /** Atajo para mostrar: ver redondear.util.ts */
  redondear(valor: number | null, decimales: number): number | null {
    return redondear(valor, decimales);
  }
}
