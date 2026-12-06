import { CatalogoService, AVISO_SIN_COLUMNA_UNIDAD } from './catalogo.service';
import {
  CatalogoExcelParser,
  ResultadoParseoCatalogo,
} from './catalogo-excel.parser';
import { IngredienteCatalogo } from './entities/ingrediente-catalogo.entity';
import { GrupoIngrediente } from '../common/enums/grupo-ingrediente.enum';
import { UnidadMedida } from '../common/enums/unidad-medida.enum';

function existente(datos: Partial<IngredienteCatalogo>): IngredienteCatalogo {
  return {
    id: 1,
    activo: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...datos,
  } as IngredienteCatalogo;
}

describe('CatalogoService.importar (clasificación)', () => {
  let enBD: IngredienteCatalogo[];
  let repoTx: { find: jest.Mock; create: jest.Mock; save: jest.Mock };
  let parser: { parse: jest.Mock };
  let service: CatalogoService;

  beforeEach(() => {
    enBD = [];
    repoTx = {
      find: jest.fn(async () => enBD),
      create: jest.fn((d: Partial<IngredienteCatalogo>) => ({ ...d })),
      save: jest.fn(async (x: unknown) => x),
    };
    const manager = { getRepository: () => repoTx };
    const repo = { manager };
    const dataSource = {
      transaction: jest.fn((cb: (m: typeof manager) => unknown) => cb(manager)),
    };
    parser = { parse: jest.fn() };

    service = new CatalogoService(
      repo as never,
      dataSource as never,
      parser as unknown as CatalogoExcelParser,
    );
  });

  const parseo = (r: ResultadoParseoCatalogo) =>
    parser.parse.mockResolvedValue(r);

  describe('archivo sin columna UNIDAD DE MEDIDA', () => {
    it('crea los nuevos en kg y agrega el aviso', async () => {
      parseo({
        tieneColumnaUnidad: false,
        filas: [
          { fila: 3, nombre: 'Lomo fino', grupo: GrupoIngrediente.CARNICOS, unidad: null },
          { fila: 6, nombre: 'Leche entera', grupo: GrupoIngrediente.LACTEOS, unidad: null },
        ],
        errores: [],
      });

      const res = await service.importar(Buffer.from(''), 'confirmar');

      expect(res.nuevos).toEqual([
        { fila: 3, nombre: 'Lomo fino', grupo: GrupoIngrediente.CARNICOS, unidad: UnidadMedida.KG },
        { fila: 6, nombre: 'Leche entera', grupo: GrupoIngrediente.LACTEOS, unidad: UnidadMedida.KG },
      ]);
      expect(res.avisos).toEqual([AVISO_SIN_COLUMNA_UNIDAD]);
      // Lo que se guarda en la BD también va en kg
      const insertados = repoTx.save.mock.calls[0][0] as IngredienteCatalogo[];
      expect(insertados.map((i) => i.unidad)).toEqual([
        UnidadMedida.KG,
        UnidadMedida.KG,
      ]);
    });

    it('un existente en L conserva su unidad y cuenta como sinCambios', async () => {
      enBD = [
        existente({
          nombre: 'Leche entera',
          nombreNormalizado: 'leche entera',
          grupo: GrupoIngrediente.LACTEOS,
          unidad: UnidadMedida.L,
        }),
      ];
      parseo({
        tieneColumnaUnidad: false,
        filas: [
          { fila: 6, nombre: 'LECHE ENTERA', grupo: GrupoIngrediente.LACTEOS, unidad: null },
        ],
        errores: [],
      });

      const res = await service.importar(Buffer.from(''), 'confirmar');

      expect(res.sinCambios).toBe(1);
      expect(res.nuevos).toEqual([]);
      expect(res.actualizados).toEqual([]);
      expect(enBD[0].unidad).toBe(UnidadMedida.L);
      expect(repoTx.save).not.toHaveBeenCalled();
      expect(res.avisos).toEqual([AVISO_SIN_COLUMNA_UNIDAD]);
    });

    it('un existente inactivo en L se reactiva sin tocar la unidad', async () => {
      enBD = [
        existente({
          nombre: 'Aceite de oliva',
          nombreNormalizado: 'aceite de oliva',
          grupo: GrupoIngrediente.ABARROTES,
          unidad: UnidadMedida.L,
          activo: false,
        }),
      ];
      parseo({
        tieneColumnaUnidad: false,
        filas: [
          { fila: 9, nombre: 'Aceite de oliva', grupo: GrupoIngrediente.ABARROTES, unidad: null },
        ],
        errores: [],
      });

      const res = await service.importar(Buffer.from(''), 'previsualizar');

      expect(res.actualizados).toEqual([
        { fila: 9, nombre: 'Aceite de oliva', cambios: ['reactivado'] },
      ]);
      expect(enBD[0].unidad).toBe(UnidadMedida.L);
      // previsualizar no escribe
      expect(repoTx.save).not.toHaveBeenCalled();
    });
  });

  describe('archivo con columna UNIDAD DE MEDIDA (formato actual)', () => {
    it('sigue comparando y cambiando la unidad, sin avisos', async () => {
      enBD = [
        existente({
          nombre: 'Vino tinto',
          nombreNormalizado: 'vino tinto',
          grupo: GrupoIngrediente.ABARROTES,
          unidad: UnidadMedida.KG,
        }),
      ];
      parseo({
        tieneColumnaUnidad: true,
        filas: [
          { fila: 4, nombre: 'Vino tinto', grupo: GrupoIngrediente.ABARROTES, unidad: UnidadMedida.L },
        ],
        errores: [{ fila: 5, motivo: 'Unidad no válida: gramos (solo kg o L)' }],
      });

      const res = await service.importar(Buffer.from(''), 'previsualizar');

      expect(res).toEqual({
        modo: 'previsualizar',
        totalFilasLeidas: 2,
        nuevos: [],
        actualizados: [
          { fila: 4, nombre: 'Vino tinto', cambios: ['unidad: kg → L'] },
        ],
        sinCambios: 0,
        errores: [{ fila: 5, motivo: 'Unidad no válida: gramos (solo kg o L)' }],
        avisos: [],
      });
    });
  });
});
