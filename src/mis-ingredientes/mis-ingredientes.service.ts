import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PruebaRendimiento } from './entities/prueba-rendimiento.entity';
import { CreatePruebaDto } from './dto/create-prueba.dto';
import { UpdatePruebaDto } from './dto/update-prueba.dto';
import { QueryMisIngredientesDto } from './dto/query-mis-ingredientes.dto';
import { IngredienteCatalogo } from '../catalogo/entities/ingrediente-catalogo.entity';
import { CosteoService } from '../costeo/costeo.service';
import { UsuarioActual } from '../cursos/cursos.service';
import { normalizarTexto } from '../common/utils/normalizar-texto.util';

/** ¿`a` es más reciente que `b`? createdAt y, si empatan, id. */
function esMasReciente(a: PruebaRendimiento, b: PruebaRendimiento) {
  const ta = new Date(a.createdAt).getTime();
  const tb = new Date(b.createdAt).getTime();
  return ta !== tb ? ta > tb : a.id > b.id;
}

@Injectable()
export class MisIngredientesService {
  constructor(
    @InjectRepository(PruebaRendimiento)
    private readonly pruebasRepo: Repository<PruebaRendimiento>,
    @InjectRepository(IngredienteCatalogo)
    private readonly catalogoRepo: Repository<IngredienteCatalogo>,
    private readonly costeo: CosteoService,
  ) {}

  // ---------------------------------------------------------------
  // CONSULTAS
  // ---------------------------------------------------------------

  async findAll(user: UsuarioActual, query: QueryMisIngredientesDto) {
    const qb = this.pruebasRepo
      .createQueryBuilder('p')
      .innerJoinAndSelect('p.ingrediente', 'i')
      .where('p.estudianteId = :estudianteId', { estudianteId: user.id });

    if (query.grupo) {
      qb.andWhere('i.grupo = :grupo', { grupo: query.grupo });
    }

    const buscar = normalizarTexto(query.buscar);
    if (buscar) {
      const patron = `%${buscar.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      qb.andWhere(`i.nombreNormalizado ILIKE :patron ESCAPE '\\'`, { patron });
    }

    const pruebas = await qb
      .orderBy('i.nombre', 'ASC')
      .addOrderBy('p.createdAt', 'DESC')
      .addOrderBy('p.id', 'DESC')
      .getMany();

    // Los filtros son por ingrediente, así que todas las pruebas de cada
    // ingrediente filtrado están aquí y la más reciente se calcula bien.
    const enUsoPorIngrediente = new Map<number, PruebaRendimiento>();
    for (const p of pruebas) {
      const actual = enUsoPorIngrediente.get(p.ingredienteId);
      if (!actual || esMasReciente(p, actual)) {
        enUsoPorIngrediente.set(p.ingredienteId, p);
      }
    }

    return pruebas
      .map((p) =>
        this.toResponse(p, enUsoPorIngrediente.get(p.ingredienteId) === p),
      )
      .filter((r) => !query.soloRecientes || r.enUso);
  }

  async findProveedores(user: UsuarioActual): Promise<string[]> {
    const pruebas = await this.pruebasRepo.find({
      where: { estudianteId: user.id },
      select: { id: true, proveedor: true, createdAt: true },
      order: { createdAt: 'DESC', id: 'DESC' },
    });

    // Sin distinguir mayúsculas ni tildes; gana la forma escrita más reciente
    const porClave = new Map<string, string>();
    for (const p of pruebas) {
      const clave = normalizarTexto(p.proveedor);
      if (clave && !porClave.has(clave)) porClave.set(clave, p.proveedor);
    }

    return [...porClave.values()].sort((a, b) =>
      a.localeCompare(b, 'es', { sensitivity: 'base' }),
    );
  }

  async findOne(id: number, user: UsuarioActual) {
    const prueba = await this.findPropiaOrFail(id, user);
    return this.toResponse(prueba, await this.estaEnUso(prueba));
  }

  // ---------------------------------------------------------------
  // ESCRITURA
  // ---------------------------------------------------------------

  async create(dto: CreatePruebaDto, user: UsuarioActual) {
    const ingrediente = await this.catalogoRepo.findOne({
      where: { id: dto.ingredienteId, activo: true },
    });
    if (!ingrediente) {
      throw new BadRequestException(
        'El ingrediente no está disponible en el catálogo',
      );
    }

    const prueba = this.pruebasRepo.create({
      estudianteId: user.id,
      ingredienteId: ingrediente.id,
      presentacionCompra: dto.presentacionCompra,
      proveedor: dto.proveedor,
      precioKg: dto.precioKg,
      pesoBruto: dto.pesoBruto ?? 1,
      pesoNeto: dto.pesoNeto,
      pesoDesperdicio: dto.pesoDesperdicio ?? 0,
      pesoSubproducto: dto.pesoSubproducto ?? 0,
      observaciones: dto.observaciones ?? null,
    });
    this.validarPesos(prueba);

    const guardada = await this.pruebasRepo.save(prueba);
    guardada.ingrediente = ingrediente;
    return this.toResponse(guardada, await this.estaEnUso(guardada));
  }

  async update(id: number, dto: UpdatePruebaDto, user: UsuarioActual) {
    const prueba = await this.findPropiaOrFail(id, user);

    const campos = [
      'presentacionCompra',
      'proveedor',
      'precioKg',
      'pesoBruto',
      'pesoNeto',
      'pesoDesperdicio',
      'pesoSubproducto',
      'observaciones',
    ] as const;
    for (const campo of campos) {
      if (dto[campo] !== undefined) {
        (prueba as unknown as Record<string, unknown>)[campo] = dto[campo];
      }
    }
    this.validarPesos(prueba);

    const guardada = await this.pruebasRepo.save(prueba);
    return this.toResponse(guardada, await this.estaEnUso(guardada));
  }

  async remove(id: number, user: UsuarioActual): Promise<void> {
    const prueba = await this.findPropiaOrFail(id, user);
    // TODO: Fase 8: impedir borrar si la prueba está usada en una ficha
    await this.pruebasRepo.delete({ id: prueba.id, estudianteId: user.id });
  }

  // ---------------------------------------------------------------
  // HELPERS
  // ---------------------------------------------------------------

  /** 404 tanto si no existe como si es de otro estudiante (no se revela cuál). */
  private async findPropiaOrFail(id: number, user: UsuarioActual) {
    const prueba = await this.pruebasRepo.findOne({
      where: { id, estudianteId: user.id },
      relations: { ingrediente: true },
    });
    if (!prueba) throw new NotFoundException('Prueba no encontrada');
    return prueba;
  }

  private validarPesos(p: PruebaRendimiento) {
    const errores = this.costeo.validarPesos(p);
    if (errores.length > 0) throw new BadRequestException(errores);
  }

  private async estaEnUso(prueba: PruebaRendimiento) {
    const masReciente = await this.pruebasRepo.findOne({
      where: {
        estudianteId: prueba.estudianteId,
        ingredienteId: prueba.ingredienteId,
      },
      select: { id: true },
      order: { createdAt: 'DESC', id: 'DESC' },
    });
    return masReciente?.id === prueba.id;
  }

  private toResponse(p: PruebaRendimiento, enUso: boolean) {
    const i = p.ingrediente;
    return {
      id: p.id,
      estudianteId: p.estudianteId,
      ingrediente: i
        ? {
            id: i.id,
            nombre: i.nombre,
            grupo: i.grupo,
            unidad: i.unidad,
            activo: i.activo,
          }
        : null,
      presentacionCompra: p.presentacionCompra,
      proveedor: p.proveedor,
      precioKg: p.precioKg,
      pesoBruto: p.pesoBruto,
      pesoNeto: p.pesoNeto,
      pesoDesperdicio: p.pesoDesperdicio,
      pesoSubproducto: p.pesoSubproducto,
      observaciones: p.observaciones,
      ...this.costeo.calcularPrueba(p),
      enUso,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }
}
