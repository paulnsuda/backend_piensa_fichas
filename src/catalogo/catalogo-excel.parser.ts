import { BadRequestException, Injectable } from '@nestjs/common';
import { Cell, CellValue, Workbook, Worksheet } from 'exceljs';
import { GrupoIngrediente } from '../common/enums/grupo-ingrediente.enum';
import { UnidadMedida } from '../common/enums/unidad-medida.enum';
import {
  limpiarTexto,
  normalizarTexto,
} from '../common/utils/normalizar-texto.util';

export interface FilaCatalogoExcel {
  fila: number;
  nombre: string;
  grupo: GrupoIngrediente;
  // null cuando el archivo no tiene la columna UNIDAD DE MEDIDA
  unidad: UnidadMedida | null;
}

export interface ErrorFilaExcel {
  fila: number;
  motivo: string;
}

export interface ResultadoParseoCatalogo {
  filas: FilaCatalogoExcel[];
  errores: ErrorFilaExcel[];
  tieneColumnaUnidad: boolean;
}

const NOMBRE_HOJA = 'base de datos';
const MAX_FILAS_ENCABEZADO = 10;
const MAX_LARGO_NOMBRE = 150;

// Nombre normalizado de la columna → etiqueta para el mensaje de error
const COLUMNAS = {
  grupo: 'GRUPO',
  'ingrediente final': 'INGREDIENTE FINAL',
  'unidad de medida': 'UNIDAD DE MEDIDA',
} as const;

const COLUMNAS_OBLIGATORIAS: (keyof typeof COLUMNAS)[] = [
  'grupo',
  'ingrediente final',
];

const GRUPOS: Record<string, GrupoIngrediente> = {
  carnicos: GrupoIngrediente.CARNICOS,
  carnico: GrupoIngrediente.CARNICOS,
  carnes: GrupoIngrediente.CARNICOS,
  carne: GrupoIngrediente.CARNICOS,
  lacteos: GrupoIngrediente.LACTEOS,
  lacteo: GrupoIngrediente.LACTEOS,
  'pescados/mariscos': GrupoIngrediente.PESCADOS_MARISCOS,
  'pescados y mariscos': GrupoIngrediente.PESCADOS_MARISCOS,
  pescados: GrupoIngrediente.PESCADOS_MARISCOS,
  mariscos: GrupoIngrediente.PESCADOS_MARISCOS,
  frutas: GrupoIngrediente.FRUTAS,
  fruta: GrupoIngrediente.FRUTAS,
  hortalizas: GrupoIngrediente.HORTALIZAS,
  hortaliza: GrupoIngrediente.HORTALIZAS,
  abarrotes: GrupoIngrediente.ABARROTES,
  otros: GrupoIngrediente.OTROS,
};

const UNIDADES: Record<string, UnidadMedida> = {
  kg: UnidadMedida.KG,
  kilo: UnidadMedida.KG,
  kilos: UnidadMedida.KG,
  kilogramo: UnidadMedida.KG,
  kilogramos: UnidadMedida.KG,
  l: UnidadMedida.L,
  lt: UnidadMedida.L,
  lts: UnidadMedida.L,
  litro: UnidadMedida.L,
  litros: UnidadMedida.L,
};

/**
 * Lee el Excel "Base de Datos" de la profesora y devuelve las filas de
 * ingredientes válidas y los errores por fila. No toca la base de datos.
 */
@Injectable()
export class CatalogoExcelParser {
  async parse(buffer: Buffer): Promise<ResultadoParseoCatalogo> {
    const workbook = new Workbook();
    try {
      // Los tipos de exceljs declaran su propio Buffer; en runtime es el de Node
      await workbook.xlsx.load(buffer as never);
    } catch {
      throw new BadRequestException(
        'No se pudo leer el archivo: no es un Excel (.xlsx) válido',
      );
    }

    const hoja = this.elegirHoja(workbook);
    if (!hoja) {
      throw new BadRequestException('El archivo no tiene hojas');
    }

    const { filaEncabezado, columnas } = this.ubicarEncabezados(hoja);
    return this.recorrerFilas(hoja, filaEncabezado, columnas);
  }

  // -------------------------------------------------------------------

  private elegirHoja(workbook: Workbook): Worksheet | undefined {
    return (
      workbook.worksheets.find(
        (ws) => normalizarTexto(ws.name) === NOMBRE_HOJA,
      ) ?? workbook.worksheets[0]
    );
  }

  private ubicarEncabezados(hoja: Worksheet) {
    const limite = Math.min(hoja.rowCount, MAX_FILAS_ENCABEZADO);

    for (let r = 1; r <= limite; r++) {
      const row = hoja.getRow(r);
      const encontrados = new Map<string, number>();
      row.eachCell({ includeEmpty: false }, (cell, col) => {
        const texto = normalizarTexto(this.leerCelda(cell));
        if (texto in COLUMNAS && !encontrados.has(texto)) {
          encontrados.set(texto, col);
        }
      });

      if (!encontrados.has('ingrediente final')) continue;

      for (const clave of COLUMNAS_OBLIGATORIAS) {
        if (!encontrados.has(clave)) {
          throw new BadRequestException(
            `Formato no reconocido: falta la columna ${COLUMNAS[clave]}`,
          );
        }
      }
      return {
        filaEncabezado: r,
        columnas: {
          grupo: encontrados.get('grupo')!,
          ingrediente: encontrados.get('ingrediente final')!,
          // Opcional: el formato nuevo de la profesora no la trae
          unidad: encontrados.get('unidad de medida') ?? null,
        },
      };
    }

    throw new BadRequestException(
      `Formato no reconocido: falta la columna ${COLUMNAS['ingrediente final']}`,
    );
  }

  private recorrerFilas(
    hoja: Worksheet,
    filaEncabezado: number,
    columnas: { grupo: number; ingrediente: number; unidad: number | null },
  ): ResultadoParseoCatalogo {
    const tieneColumnaUnidad = columnas.unidad !== null;
    const filas: FilaCatalogoExcel[] = [];
    const errores: ErrorFilaExcel[] = [];
    // nombre normalizado → primera fila donde apareció
    const vistos = new Map<string, number>();
    let grupoActual = '';

    for (let r = filaEncabezado + 1; r <= hoja.rowCount; r++) {
      const row = hoja.getRow(r);
      const grupoTxt = this.leerCelda(row.getCell(columnas.grupo));
      const nombre = this.leerCelda(row.getCell(columnas.ingrediente));
      const unidadTxt =
        columnas.unidad !== null
          ? this.leerCelda(row.getCell(columnas.unidad))
          : '';

      // a) fila vacía (en las columnas que importan)
      if (!grupoTxt && !nombre && !unidadTxt) continue;

      // b) leyenda
      if (grupoTxt.startsWith('*')) continue;

      // c) encabezado de grupo
      if (!nombre) {
        if (grupoTxt) grupoActual = grupoTxt;
        continue;
      }

      // d) ingrediente
      const motivos: string[] = [];

      if (nombre.length > MAX_LARGO_NOMBRE) {
        motivos.push(
          `Nombre demasiado largo (máx. ${MAX_LARGO_NOMBRE} caracteres)`,
        );
      }

      const grupoFila = grupoTxt || grupoActual;
      const grupo = this.mapearGrupo(grupoFila);
      if (!grupoFila) {
        motivos.push('Ingrediente sin grupo');
      } else if (!grupo) {
        motivos.push(`Grupo no reconocido: ${grupoFila}`);
      }

      // Sin columna de unidad: el servicio decide (kg para nuevos, conserva la de los existentes)
      const unidad = tieneColumnaUnidad ? this.mapearUnidad(unidadTxt) : null;
      if (tieneColumnaUnidad && !unidad) {
        motivos.push(
          `Unidad no válida: ${unidadTxt || '(vacía)'} (solo kg o L)`,
        );
      }

      const clave = normalizarTexto(nombre);
      const filaPrevia = vistos.get(clave);
      if (filaPrevia !== undefined) {
        motivos.push(`Duplicado en el archivo (ver fila ${filaPrevia})`);
      } else {
        vistos.set(clave, r);
      }

      if (motivos.length > 0 || !grupo) {
        errores.push({ fila: r, motivo: motivos.join('; ') });
      } else {
        filas.push({ fila: r, nombre, grupo, unidad });
      }
    }

    return { filas, errores, tieneColumnaUnidad };
  }

  private mapearGrupo(texto: string): GrupoIngrediente | null {
    const clave = normalizarTexto(texto).replace(/\s*\/\s*/g, '/');
    return GRUPOS[clave] ?? null;
  }

  private mapearUnidad(texto: string): UnidadMedida | null {
    const clave = normalizarTexto(texto).replace(/\./g, '');
    return UNIDADES[clave] ?? null;
  }

  /**
   * Convierte cualquier tipo de celda de exceljs en texto limpio.
   * En celdas combinadas horizontalmente, solo la celda principal tiene valor
   * (así un encabezado de grupo combinado no "aparece" en INGREDIENTE).
   */
  private leerCelda(cell: Cell): string {
    if (cell.isMerged && cell.master.col !== cell.col) {
      return '';
    }
    return limpiarTexto(this.valorATexto(cell.value));
  }

  private valorATexto(value: CellValue | undefined): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'object') {
      if ('richText' in value && Array.isArray(value.richText)) {
        return value.richText.map((t) => t.text ?? '').join('');
      }
      if ('formula' in value || 'sharedFormula' in value) {
        return this.valorATexto(
          (value as { result?: CellValue }).result ?? null,
        );
      }
      if ('text' in value) {
        return this.valorATexto((value as { text: CellValue }).text);
      }
      // { error: '#N/A' } y cualquier otro objeto → vacío
    }
    return '';
  }
}
