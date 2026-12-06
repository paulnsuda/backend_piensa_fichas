import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MisIngredientesService } from './mis-ingredientes.service';
import { PruebaRendimiento } from './entities/prueba-rendimiento.entity';
import { CreatePruebaDto } from './dto/create-prueba.dto';
import { CosteoService } from '../costeo/costeo.service';
import { IngredienteCatalogo } from '../catalogo/entities/ingrediente-catalogo.entity';
import { GrupoIngrediente } from '../common/enums/grupo-ingrediente.enum';
import { UnidadMedida } from '../common/enums/unidad-medida.enum';
import { Rol } from '../users/enums/rol.enum';
import { UsuarioActual } from '../cursos/cursos.service';

const ESTUDIANTE: UsuarioActual = { id: 7, rol: Rol.ESTUDIANTE, cursoId: 1 };

const LOMO: IngredienteCatalogo = {
  id: 10,
  nombre: 'Lomo de cerdo',
  nombreNormalizado: 'lomo de cerdo',
  grupo: GrupoIngrediente.CARNICOS,
  unidad: UnidadMedida.KG,
  activo: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function prueba(datos: Partial<PruebaRendimiento>): PruebaRendimiento {
  return {
    id: 1,
    estudianteId: ESTUDIANTE.id,
    ingredienteId: LOMO.id,
    ingrediente: LOMO,
    presentacionCompra: 'Bandeja 1 kg',
    proveedor: 'Supermaxi',
    precioKg: 6,
    pesoBruto: 0.6,
    pesoNeto: 0.5,
    pesoDesperdicio: 0.1,
    pesoSubproducto: 0,
    observaciones: null,
    createdAt: new Date('2026-11-01T10:00:00Z'),
    updatedAt: new Date('2026-11-01T10:00:00Z'),
    ...datos,
  } as PruebaRendimiento;
}

const dtoLomo: CreatePruebaDto = {
  ingredienteId: LOMO.id,
  presentacionCompra: 'Bandeja 1 kg',
  proveedor: 'Supermaxi',
  precioKg: 6,
  pesoBruto: 0.6,
  pesoNeto: 0.5,
  pesoDesperdicio: 0.1,
  pesoSubproducto: 0,
};

describe('MisIngredientesService', () => {
  let pruebasRepo: {
    createQueryBuilder: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    delete: jest.Mock;
  };
  let catalogoRepo: { findOne: jest.Mock };
  let resultadoQuery: PruebaRendimiento[];
  let service: MisIngredientesService;

  beforeEach(() => {
    resultadoQuery = [];
    const qb = {
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => resultadoQuery),
    };
    pruebasRepo = {
      createQueryBuilder: jest.fn(() => qb),
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((d: Partial<PruebaRendimiento>) => ({ ...d })),
      save: jest.fn(async (p: Partial<PruebaRendimiento>) => ({
        ...p,
        id: p.id ?? 99,
      })),
      delete: jest.fn(),
    };
    catalogoRepo = { findOne: jest.fn() };

    service = new MisIngredientesService(
      pruebasRepo as never,
      catalogoRepo as never,
      new CosteoService(),
    );
  });

  describe('create', () => {
    it('ingrediente inactivo o inexistente → 400', async () => {
      // findOne filtra por { activo: true }, así que un inactivo no se encuentra
      catalogoRepo.findOne.mockResolvedValue(null);

      await expect(service.create(dtoLomo, ESTUDIANTE)).rejects.toThrow(
        new BadRequestException('El ingrediente no está disponible en el catálogo'),
      );
      expect(catalogoRepo.findOne).toHaveBeenCalledWith({
        where: { id: LOMO.id, activo: true },
      });
      expect(pruebasRepo.save).not.toHaveBeenCalled();
    });

    it('pesos que no cuadran → 400 con el mensaje', async () => {
      catalogoRepo.findOne.mockResolvedValue(LOMO);

      const error = await service
        .create(
          { ...dtoLomo, pesoBruto: 1, pesoNeto: 0.75, pesoDesperdicio: 0.925 },
          ESTUDIANTE,
        )
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toMatchObject({
        message: [
          'Neto + desperdicio + subproducto (1.675) debe ser igual al peso bruto (1)',
        ],
      });
      expect(pruebasRepo.save).not.toHaveBeenCalled();
    });

    it('guarda con el estudiante autenticado, aplica defaults y devuelve los calculados', async () => {
      catalogoRepo.findOne.mockResolvedValue(LOMO);
      pruebasRepo.findOne.mockResolvedValue({ id: 99 }); // es la más reciente

      const r = await service.create(
        {
          ...dtoLomo,
          pesoBruto: undefined,
          pesoNeto: 0.8,
          pesoDesperdicio: 0.2,
          pesoSubproducto: undefined,
        },
        ESTUDIANTE,
      );

      expect(pruebasRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          estudianteId: ESTUDIANTE.id,
          pesoBruto: 1,
          pesoSubproducto: 0,
          observaciones: null,
        }),
      );
      expect(r).toMatchObject({ id: 99, estudianteId: 7, enUso: true });
      expect(r.costoKgFinal).toBeCloseTo(7.5, 6);
      expect(r.factorCorreccion).toBeCloseTo(1.25, 6);
      expect(r).not.toHaveProperty('estudiante');
    });
  });

  describe('prueba de otro estudiante', () => {
    beforeEach(() => {
      // La búsqueda filtra por { id, estudianteId }: la de otro no aparece
      pruebasRepo.findOne.mockResolvedValue(null);
    });

    it('findOne → 404', async () => {
      await expect(service.findOne(5, ESTUDIANTE)).rejects.toThrow(
        new NotFoundException('Prueba no encontrada'),
      );
      expect(pruebasRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 5, estudianteId: ESTUDIANTE.id } }),
      );
    });

    it('update → 404', async () => {
      await expect(
        service.update(5, { precioKg: 9 }, ESTUDIANTE),
      ).rejects.toThrow(NotFoundException);
      expect(pruebasRepo.save).not.toHaveBeenCalled();
    });

    it('remove → 404', async () => {
      await expect(service.remove(5, ESTUDIANTE)).rejects.toThrow(
        NotFoundException,
      );
      expect(pruebasRepo.delete).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('combina con los valores actuales y vuelve a validar los pesos', async () => {
      pruebasRepo.findOne.mockResolvedValueOnce(prueba({ id: 3 }));

      // Solo cambia el neto: 0.4 + 0.1 + 0 ≠ 0.6
      await expect(
        service.update(3, { pesoNeto: 0.4 }, ESTUDIANTE),
      ).rejects.toThrow(BadRequestException);
      expect(pruebasRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('findAll: enUso', () => {
    const vieja = prueba({
      id: 1,
      precioKg: 5,
      createdAt: new Date('2026-10-01T10:00:00Z'),
    });
    const nueva = prueba({
      id: 2,
      precioKg: 6,
      createdAt: new Date('2026-11-15T10:00:00Z'),
    });

    it('solo la más reciente del mismo ingrediente está en uso', async () => {
      resultadoQuery = [nueva, vieja];

      const r = await service.findAll(ESTUDIANTE, {});

      expect(r.map((p) => [p.id, p.enUso])).toEqual([
        [2, true],
        [1, false],
      ]);
    });

    it('con la misma fecha desempata por id', async () => {
      const mismaFecha = new Date('2026-11-15T10:00:00Z');
      resultadoQuery = [
        prueba({ id: 4, createdAt: mismaFecha }),
        prueba({ id: 9, createdAt: mismaFecha }),
      ];

      const r = await service.findAll(ESTUDIANTE, {});

      expect(r.find((p) => p.id === 9)?.enUso).toBe(true);
      expect(r.find((p) => p.id === 4)?.enUso).toBe(false);
    });

    it('soloRecientes=true deja solo las que están en uso', async () => {
      resultadoQuery = [nueva, vieja];

      const r = await service.findAll(ESTUDIANTE, { soloRecientes: true });

      expect(r.map((p) => p.id)).toEqual([2]);
    });
  });

  describe('findProveedores', () => {
    it('distintos sin distinguir mayúsculas, con la forma más reciente, en orden alfabético', async () => {
      // Ya vienen ordenadas por createdAt DESC
      pruebasRepo.find.mockResolvedValue([
        { proveedor: 'SUPERMAXI' },
        { proveedor: 'Mercado Mayorista' },
        { proveedor: 'supermaxi' },
        { proveedor: 'Agro Andina' },
      ]);

      await expect(service.findProveedores(ESTUDIANTE)).resolves.toEqual([
        'Agro Andina',
        'Mercado Mayorista',
        'SUPERMAXI',
      ]);
      expect(pruebasRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { estudianteId: ESTUDIANTE.id } }),
      );
    });
  });
});
