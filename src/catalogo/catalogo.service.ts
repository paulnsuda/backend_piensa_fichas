import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  Not,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { IngredienteCatalogo } from './entities/ingrediente-catalogo.entity';
import { CreateIngredienteCatalogoDto } from './dto/create-ingrediente-catalogo.dto';
import { UpdateIngredienteCatalogoDto } from './dto/update-ingrediente-catalogo.dto';
import { QueryCatalogoDto } from './dto/query-catalogo.dto';
import {
  CatalogoExcelParser,
  ErrorFilaExcel,
  ResultadoParseoCatalogo,
} from './catalogo-excel.parser';
import { UsuarioActual } from '../cursos/cursos.service';
import { Rol } from '../users/enums/rol.enum';
import {
  limpiarTexto,
  normalizarTexto,
} from '../common/utils/normalizar-texto.util';
import { GrupoIngrediente } from '../common/enums/grupo-ingrediente.enum';
import { UnidadMedida } from '../common/enums/unidad-medida.enum';

export type ModoImportacion = 'previsualizar' | 'confirmar';
export const MODOS_IMPORTACION: ModoImportacion[] = [
  'previsualizar',
  'confirmar',
];

export interface ResultadoImportacion {
  modo: ModoImportacion;
  totalFilasLeidas: number;
  nuevos: {
    fila: number;
    nombre: string;
    grupo: GrupoIngrediente;
    unidad: UnidadMedida;
  }[];
  actualizados: { fila: number; nombre: string; cambios: string[] }[];
  sinCambios: number;
  errores: ErrorFilaExcel[];
  avisos: string[];
}

export const AVISO_SIN_COLUMNA_UNIDAD =
  'El archivo no tiene la columna UNIDAD DE MEDIDA: los ingredientes nuevos se crearán en kg. ' +
  'Revisa los líquidos (leche, aceite, vino, etc.) y cámbialos a L desde el catálogo.';

// Código de PostgreSQL para violación de UNIQUE
const PG_UNIQUE_VIOLATION = '23505';

@Injectable()
export class CatalogoService {
  constructor(
    @InjectRepository(IngredienteCatalogo)
    private readonly repo: Repository<IngredienteCatalogo>,
    private readonly dataSource: DataSource,
    private readonly parser: CatalogoExcelParser,
  ) {}

  // ---------------------------------------------------------------
  // CONSULTA (cualquier rol autenticado)
  // ---------------------------------------------------------------

  findAll(query: QueryCatalogoDto, user: UsuarioActual) {
    const qb = this.repo.createQueryBuilder('i');

    // incluirInactivos solo se respeta para profesores
    const verInactivos =
      query.incluirInactivos === true && user.rol === Rol.PROFESOR;
    if (!verInactivos) {
      qb.andWhere('i.activo = true');
    }

    if (query.grupo) {
      qb.andWhere('i.grupo = :grupo', { grupo: query.grupo });
    }

    const buscar = normalizarTexto(query.buscar);
    if (buscar) {
      const patron = `%${buscar.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      qb.andWhere(`i.nombreNormalizado ILIKE :patron ESCAPE '\\'`, { patron });
    }

    return qb.orderBy('i.grupo', 'ASC').addOrderBy('i.nombre', 'ASC').getMany();
  }

  // ---------------------------------------------------------------
  // PROFESOR
  // ---------------------------------------------------------------

  async create(dto: CreateIngredienteCatalogoDto) {
    const nombre = limpiarTexto(dto.nombre);
    const nombreNormalizado = normalizarTexto(nombre);
    await this.validarNombreLibre(nombreNormalizado);

    return this.guardar(
      this.repo.create({
        nombre,
        nombreNormalizado,
        grupo: dto.grupo,
        unidad: dto.unidad,
        activo: true,
      }),
    );
  }

  async update(id: number, dto: UpdateIngredienteCatalogoDto) {
    const ingrediente = await this.findOneOrFail(id);

    if (dto.nombre !== undefined) {
      const nombre = limpiarTexto(dto.nombre);
      const nombreNormalizado = normalizarTexto(nombre);
      await this.validarNombreLibre(nombreNormalizado, id);
      ingrediente.nombre = nombre;
      ingrediente.nombreNormalizado = nombreNormalizado;
    }
    if (dto.grupo !== undefined) ingrediente.grupo = dto.grupo;
    if (dto.unidad !== undefined) ingrediente.unidad = dto.unidad;

    return this.guardar(ingrediente);
  }

  async setActivo(id: number, activo: boolean) {
    const ingrediente = await this.findOneOrFail(id);
    ingrediente.activo = activo;
    return this.repo.save(ingrediente);
  }

  // ---------------------------------------------------------------
  // IMPORTACIÓN DESDE EXCEL
  // ---------------------------------------------------------------

  async importar(
    buffer: Buffer,
    modo: ModoImportacion,
  ): Promise<ResultadoImportacion> {
    const parseo = await this.parser.parse(buffer);

    if (modo === 'previsualizar') {
      return this.clasificar(this.repo.manager, parseo, modo, false);
    }

    try {
      return await this.dataSource.transaction((manager) =>
        this.clasificar(manager, parseo, modo, true),
      );
    } catch (err) {
      if (this.esDuplicado(err)) {
        throw new ConflictException(
          'Otro usuario modificó el catálogo durante la importación; vuelve a intentarlo',
        );
      }
      throw err;
    }
  }

  /**
   * Compara las filas válidas con la BD por nombreNormalizado.
   * Si `escribir` es true, inserta los nuevos y actualiza los cambiados
   * usando el manager recibido (la transacción).
   * Si el archivo no trae la columna de unidad (fila.unidad === null),
   * los nuevos se crean en kg y los existentes conservan su unidad.
   */
  private async clasificar(
    manager: EntityManager,
    { filas, errores, tieneColumnaUnidad }: ResultadoParseoCatalogo,
    modo: ModoImportacion,
    escribir: boolean,
  ): Promise<ResultadoImportacion> {
    const repo = manager.getRepository(IngredienteCatalogo);

    const claves = filas.map((f) => normalizarTexto(f.nombre));
    const existentes = claves.length
      ? await repo.find({ where: { nombreNormalizado: In(claves) } })
      : [];
    const porClave = new Map(existentes.map((e) => [e.nombreNormalizado, e]));

    const nuevos: ResultadoImportacion['nuevos'] = [];
    const actualizados: ResultadoImportacion['actualizados'] = [];
    const aInsertar: IngredienteCatalogo[] = [];
    const aActualizar: IngredienteCatalogo[] = [];
    let sinCambios = 0;

    filas.forEach((f, i) => {
      const existente = porClave.get(claves[i]);

      if (!existente) {
        const unidad = f.unidad ?? UnidadMedida.KG;
        nuevos.push({ fila: f.fila, nombre: f.nombre, grupo: f.grupo, unidad });
        aInsertar.push(
          repo.create({
            nombre: f.nombre,
            nombreNormalizado: claves[i],
            grupo: f.grupo,
            unidad,
            activo: true,
          }),
        );
        return;
      }

      const cambios: string[] = [];
      if (existente.grupo !== f.grupo) {
        cambios.push(`grupo: ${existente.grupo} → ${f.grupo}`);
        existente.grupo = f.grupo;
      }
      if (f.unidad !== null && existente.unidad !== f.unidad) {
        cambios.push(`unidad: ${existente.unidad} → ${f.unidad}`);
        existente.unidad = f.unidad;
      }
      if (!existente.activo) {
        cambios.push('reactivado');
        existente.activo = true;
      }

      if (cambios.length === 0) {
        sinCambios++;
      } else {
        // El nombre guardado no se cambia
        actualizados.push({ fila: f.fila, nombre: existente.nombre, cambios });
        aActualizar.push(existente);
      }
    });

    if (escribir) {
      if (aInsertar.length) await repo.save(aInsertar, { chunk: 200 });
      if (aActualizar.length) await repo.save(aActualizar, { chunk: 200 });
    }

    return {
      modo,
      totalFilasLeidas: filas.length + errores.length,
      nuevos,
      actualizados,
      sinCambios,
      errores: [...errores].sort((a, b) => a.fila - b.fila),
      avisos: tieneColumnaUnidad ? [] : [AVISO_SIN_COLUMNA_UNIDAD],
    };
  }

  // ---------------------------------------------------------------
  // HELPERS
  // ---------------------------------------------------------------

  private async findOneOrFail(id: number) {
    const ingrediente = await this.repo.findOne({ where: { id } });
    if (!ingrediente) {
      throw new NotFoundException('Ingrediente no encontrado');
    }
    return ingrediente;
  }

  private async validarNombreLibre(nombreNormalizado: string, exceptoId?: number) {
    if (!nombreNormalizado) {
      throw new BadRequestException('El nombre es obligatorio');
    }
    const existente = await this.repo.findOne({
      where: {
        nombreNormalizado,
        ...(exceptoId !== undefined ? { id: Not(exceptoId) } : {}),
      },
    });
    if (existente) {
      throw new ConflictException(
        `Ya existe un ingrediente con ese nombre: ${existente.nombre}`,
      );
    }
  }

  // Cubre la carrera entre validarNombreLibre y el INSERT/UPDATE
  private async guardar(ingrediente: IngredienteCatalogo) {
    try {
      return await this.repo.save(ingrediente);
    } catch (err) {
      if (this.esDuplicado(err)) {
        throw new ConflictException('Ya existe un ingrediente con ese nombre');
      }
      throw err;
    }
  }

  private esDuplicado(err: unknown): boolean {
    return (
      err instanceof QueryFailedError &&
      (err as QueryFailedError & { code?: string }).code === PG_UNIQUE_VIOLATION
    );
  }
}
