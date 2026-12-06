import { BadRequestException } from '@nestjs/common';
import { CellValue, Workbook } from 'exceljs';
import { CatalogoExcelParser } from './catalogo-excel.parser';
import { GrupoIngrediente } from '../common/enums/grupo-ingrediente.enum';
import { UnidadMedida } from '../common/enums/unidad-medida.enum';

/** Crea un .xlsx en memoria. `filas[0]` es la fila 1 de Excel. */
async function crearExcel(
  filas: CellValue[][],
  opciones: { hoja?: string; hojaPrevia?: string } = {},
): Promise<Buffer> {
  const wb = new Workbook();
  if (opciones.hojaPrevia) {
    wb.addWorksheet(opciones.hojaPrevia).addRow(['Portada, no se importa']);
  }
  const ws = wb.addWorksheet(opciones.hoja ?? 'BASE DE DATOS');
  filas.forEach((valores, i) => {
    const row = ws.getRow(i + 1);
    valores.forEach((v, j) => {
      if (v !== null && v !== undefined) row.getCell(j + 1).value = v;
    });
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const ENCABEZADO = ['GRUPO', 'INGREDIENTE FINAL', 'UNIDAD DE MEDIDA', 'PRECIO', 'PROVEEDOR'];

describe('CatalogoExcelParser', () => {
  const parser = new CatalogoExcelParser();

  describe('archivo con el formato de la profesora', () => {
    let resultado: Awaited<ReturnType<CatalogoExcelParser['parse']>>;

    beforeAll(async () => {
      const buffer = await crearExcel(
        [
          /* 1 */ ['FICHAS TÉCNICAS - BASE DE DATOS'],
          /* 2 */ [],
          /* 3 */ ENCABEZADO,
          /* 4 */ ['CÁRNICOS'],
          /* 5 */ [null, '  Pechuga   de pollo ', 'KG', 3.5, 'Supermaxi'],
          /* 6 */ ['PESCADOS/MARISCOS'],
          /* 7 */ [null, 'Camarón', 'kg'],
          /* 8 */ ['Lácteos', 'Leche entera', 'Litros'],
          /* 9 */ [
            null,
            { formula: '"Queso "&"fresco"', result: 'Queso fresco' },
            'kg',
          ],
          /* 10 */ [
            null,
            { richText: [{ text: 'Langos' }, { text: 'tino' }] },
            'Lt',
          ],
          /* 11 */ ['* KG = kilogramos, L = litros'],
          /* 12 */ [],
          /* 13 */ ['ABARROTES'],
          /* 14 */ [null, 'Azúcar', 'kg'],
          /* 15 */ [null, 'AZUCAR', 'kg'],
          /* 16 */ [null, 'Sal', 'gramos'],
          /* 17 */ ['Verduras', 'Zanahoria', 'kg'],
        ],
        { hojaPrevia: 'Portada' },
      );
      resultado = await parser.parse(buffer);
    });

    it('usa la hoja "BASE DE DATOS" aunque no sea la primera', () => {
      expect(resultado.filas.length).toBeGreaterThan(0);
    });

    it('aplica el encabezado de grupo y normaliza la unidad "KG"', () => {
      expect(resultado.filas).toContainEqual({
        fila: 5,
        nombre: 'Pechuga de pollo',
        grupo: GrupoIngrediente.CARNICOS,
        unidad: UnidadMedida.KG,
      });
    });

    it('reconoce "PESCADOS/MARISCOS" como encabezado de grupo', () => {
      expect(resultado.filas).toContainEqual({
        fila: 7,
        nombre: 'Camarón',
        grupo: GrupoIngrediente.PESCADOS_MARISCOS,
        unidad: UnidadMedida.KG,
      });
    });

    it('el grupo de la fila manda sobre el grupo actual, sin cambiarlo', () => {
      expect(resultado.filas).toContainEqual({
        fila: 8,
        nombre: 'Leche entera',
        grupo: GrupoIngrediente.LACTEOS,
        unidad: UnidadMedida.L,
      });
      // La fila 9 sigue bajo PESCADOS/MARISCOS
      expect(resultado.filas.find((f) => f.fila === 9)?.grupo).toBe(
        GrupoIngrediente.PESCADOS_MARISCOS,
      );
    });

    it('lee el resultado de una celda con fórmula', () => {
      expect(resultado.filas.find((f) => f.fila === 9)?.nombre).toBe(
        'Queso fresco',
      );
    });

    it('lee texto enriquecido (richText)', () => {
      expect(resultado.filas.find((f) => f.fila === 10)).toMatchObject({
        nombre: 'Langostino',
        unidad: UnidadMedida.L,
      });
    });

    it('salta la fila de leyenda "*" y las filas vacías', () => {
      const filasTocadas = [
        ...resultado.filas.map((f) => f.fila),
        ...resultado.errores.map((e) => e.fila),
      ];
      expect(filasTocadas).not.toContain(11);
      expect(filasTocadas).not.toContain(12);
      expect(filasTocadas).not.toContain(13);
    });

    it('detecta duplicados en el archivo ignorando tildes y mayúsculas', () => {
      expect(resultado.filas.find((f) => f.fila === 14)?.nombre).toBe('Azúcar');
      expect(resultado.errores).toContainEqual({
        fila: 15,
        motivo: 'Duplicado en el archivo (ver fila 14)',
      });
    });

    it('reporta una unidad inválida', () => {
      expect(resultado.errores).toContainEqual({
        fila: 16,
        motivo: 'Unidad no válida: gramos (solo kg o L)',
      });
    });

    it('reporta un grupo no reconocido', () => {
      expect(resultado.errores).toContainEqual({
        fila: 17,
        motivo: 'Grupo no reconocido: Verduras',
      });
    });

    it('cuenta exactamente las filas válidas y con error', () => {
      expect(resultado.filas.map((f) => f.fila)).toEqual([5, 7, 8, 9, 10, 14]);
      expect(resultado.errores.map((e) => e.fila)).toEqual([15, 16, 17]);
    });
  });

  it('reporta "Ingrediente sin grupo" si no hay grupo en la fila ni encabezado previo', async () => {
    const buffer = await crearExcel([ENCABEZADO, [null, 'Harina', 'kg']]);
    const { filas, errores } = await parser.parse(buffer);
    expect(filas).toEqual([]);
    expect(errores).toEqual([{ fila: 2, motivo: 'Ingrediente sin grupo' }]);
  });

  it('usa la primera hoja si no existe "BASE DE DATOS"', async () => {
    const buffer = await crearExcel(
      [ENCABEZADO, ['Frutas', 'Mora', 'kilos']],
      { hoja: 'Hoja1' },
    );
    const { filas } = await parser.parse(buffer);
    expect(filas).toEqual([
      { fila: 2, nombre: 'Mora', grupo: GrupoIngrediente.FRUTAS, unidad: UnidadMedida.KG },
    ]);
  });

  it('rechaza el archivo si falta una columna obligatoria (GRUPO)', async () => {
    const buffer = await crearExcel([
      ['CATEGORIA', 'INGREDIENTE FINAL', 'UNIDAD DE MEDIDA'],
      ['Frutas', 'Mora', 'kg'],
    ]);
    await expect(parser.parse(buffer)).rejects.toThrow(
      new BadRequestException('Formato no reconocido: falta la columna GRUPO'),
    );
  });

  it('informa que la columna de unidad está presente', async () => {
    const buffer = await crearExcel([ENCABEZADO, ['Frutas', 'Mora', 'kg']]);
    expect((await parser.parse(buffer)).tieneColumnaUnidad).toBe(true);
  });

  describe('formato nuevo, sin columna UNIDAD DE MEDIDA', () => {
    let resultado: Awaited<ReturnType<CatalogoExcelParser['parse']>>;

    beforeAll(async () => {
      const buffer = await crearExcel([
        /* 1 */ ['GRUPO', 'INGREDIENTE FINAL', 'PRECIO', 'PROVEEDOR'],
        /* 2 */ ['Carnes'],
        /* 3 */ [null, 'Lomo fino', 12.5],
        /* 4 */ ['carne', 'Costilla de cerdo'],
        /* 5 */ ['LÁCTEOS'],
        /* 6 */ [null, 'Leche entera', 1.1],
      ]);
      resultado = await parser.parse(buffer);
    });

    it('no la exige y lo informa con tieneColumnaUnidad = false', () => {
      expect(resultado.tieneColumnaUnidad).toBe(false);
      expect(resultado.errores).toEqual([]);
    });

    it('deja la unidad en null para que el servicio decida', () => {
      expect(resultado.filas.map((f) => f.unidad)).toEqual([null, null, null]);
    });

    it('mapea "Carnes" y "carne" a cárnicos', () => {
      expect(resultado.filas).toEqual([
        { fila: 3, nombre: 'Lomo fino', grupo: GrupoIngrediente.CARNICOS, unidad: null },
        { fila: 4, nombre: 'Costilla de cerdo', grupo: GrupoIngrediente.CARNICOS, unidad: null },
        { fila: 6, nombre: 'Leche entera', grupo: GrupoIngrediente.LACTEOS, unidad: null },
      ]);
    });
  });

  it('rechaza el archivo si no encuentra la fila de encabezados', async () => {
    const buffer = await crearExcel([['GRUPO', 'NOMBRE', 'UNIDAD DE MEDIDA']]);
    await expect(parser.parse(buffer)).rejects.toThrow(
      'Formato no reconocido: falta la columna INGREDIENTE FINAL',
    );
  });

  it('rechaza un archivo que no es .xlsx', async () => {
    await expect(parser.parse(Buffer.from('no soy un excel'))).rejects.toThrow(
      BadRequestException,
    );
  });
});
