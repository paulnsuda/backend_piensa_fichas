import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { esProfesor } from '../common/utils/roles.util';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Receta } from './entities/receta.entity';
import { Ingrediente } from '../ingredientes/entities/ingrediente.entity';
import { CreateRecetaDto } from './dto/create-receta.dto';
import { UpdateRecetaDto } from './dto/update-receta.dto';

/** Item mínimo necesario para calcular costos de una receta. */
interface ItemCosto {
  cantidad_usada: number | string;
  costo_historico?: number | string | null;
  ingrediente: { id: number };
}

interface ResultadoCostos {
  costoReceta: number;
  precioVenta: number;
}

const redondear2 = (valor: number) =>
  Math.round((valor + Number.EPSILON) * 100) / 100;

@Injectable()
export class RecetasService {
  constructor(
    @InjectRepository(Receta)
    private readonly recetaRepository: Repository<Receta>,

    @InjectRepository(Ingrediente)
    private readonly ingredienteRepository: Repository<Ingrediente>,
  ) {}

  // =================================================================
  // CÁLCULO DE COSTOS (siempre en el servidor)
  // =================================================================
  /**
   * costo = Σ (cantidad_usada * precio), donde precio es costo_historico
   * si viene > 0; si no, ingrediente.precio_real cargado de la BD.
   * precio_venta = (costo / num_porciones) / (rentabilidad / 100).
   * Ambos redondeados a 2 decimales.
   */
  private async calcularCostos(
    items: ItemCosto[] = [],
    numPorciones: number,
    rentabilidad: number,
  ): Promise<ResultadoCostos> {
    // Ingredientes que necesitan el precio real desde la BD
    const idsSinHistorico = [
      ...new Set(
        items
          .filter((item) => !(Number(item.costo_historico) > 0))
          .map((item) => item.ingrediente?.id),
      ),
    ];

    if (idsSinHistorico.some((id) => id === undefined || id === null)) {
      throw new BadRequestException('Cada ingrediente de la receta debe tener un id');
    }

    const preciosReales = new Map<number, number>();
    if (idsSinHistorico.length > 0) {
      const ingredientes = await this.ingredienteRepository.find({
        where: { id: In(idsSinHistorico) },
        select: { id: true, precio_real: true },
        withDeleted: true, // recetas antiguas pueden usar ingredientes eliminados
      });
      ingredientes.forEach((ing) => preciosReales.set(ing.id, Number(ing.precio_real) || 0));

      const faltantes = idsSinHistorico.filter((id) => !preciosReales.has(id));
      if (faltantes.length > 0) {
        throw new BadRequestException(
          `Ingredientes no encontrados: ${faltantes.join(', ')}`,
        );
      }
    }

    const costo = items.reduce((acc, item) => {
      const historico = Number(item.costo_historico);
      const precio = historico > 0 ? historico : preciosReales.get(item.ingrediente.id)!;
      return acc + (Number(item.cantidad_usada) || 0) * precio;
    }, 0);

    const porciones = Number(numPorciones) > 0 ? Number(numPorciones) : 1;
    const rent = Number(rentabilidad);
    const costoPorPorcion = costo / porciones;
    const precioVenta = rent > 0 ? costoPorPorcion / (rent / 100) : costoPorPorcion;

    return {
      costoReceta: redondear2(costo),
      precioVenta: redondear2(precioVenta),
    };
  }

  // =================================================================
  // 1. CREAR RECETA
  // =================================================================
  async create(dto: CreateRecetaDto, user: any) {
    // costo_receta y precio_venta del cliente se ignoran
    const numPorciones = dto.num_porciones !== undefined ? Number(dto.num_porciones) : 1;
    const rentabilidad = dto.rentabilidad !== undefined ? Number(dto.rentabilidad) : 30;

    const { costoReceta, precioVenta } = await this.calcularCostos(
      dto.recetasIngredientes,
      numPorciones,
      rentabilidad,
    );

    const nueva = this.recetaRepository.create({
      nombreReceta: dto.nombre_receta,
      tipoPlato: dto.tipo_plato,
      procedimiento: dto.procedimiento,

      numPorciones,
      tamanoPorcion: Number(dto.tamano_porcion ?? 0),
      rentabilidad,
      costoReceta,
      precioVenta,

      recetasIngredientes: dto.recetasIngredientes,

      // Asignación de dueño
      usuario: user,
    });

    return await this.recetaRepository.save(nueva);
  }

  // =================================================================
  // 2. LISTAR RECETAS
  // =================================================================
  async findAll(user: any) {
    const relations = ['usuario'];
    const order: any = { id: 'DESC' };

    if (esProfesor(user)) {
      return this.recetaRepository.find({ order, relations });
    }

    return this.recetaRepository.find({
      where: { usuario: { id: user.id } },
      order,
      relations
    });
  }

  // =================================================================
  // 3. OBTENER UNA
  // =================================================================
  async findOne(id: number, user: any) {
    const receta = await this.recetaRepository.findOne({
      where: { id },
      relations: [
        'recetasIngredientes',
        'recetasIngredientes.ingrediente',
        'usuario'
      ],
    });

    if (!receta) throw new NotFoundException(`Receta no encontrada`);

    const esProf = esProfesor(user);
    const esDuenio = receta.usuario && receta.usuario.id === user.id;

    if (!esProf && !esDuenio) {
        throw new ForbiddenException('No tienes permiso para ver esta receta');
    }

    return receta;
  }

  // =================================================================
  // 4. ACTUALIZAR
  // =================================================================
  async update(id: number, dto: UpdateRecetaDto, user: any) {
    const recetaOriginal = await this.recetaRepository.findOne({
      where: { id },
      relations: ['usuario', 'recetasIngredientes', 'recetasIngredientes.ingrediente'],
    });

    if (!recetaOriginal) throw new NotFoundException(`Receta no encontrada`);

    const esProf = esProfesor(user);
    const esDuenio = recetaOriginal.usuario && recetaOriginal.usuario.id === user.id;

    if (!esProf && !esDuenio) {
        throw new ForbiddenException('No tienes permiso para editar esta receta');
    }

    // Preparar actualización (costo_receta y precio_venta del cliente se ignoran)
    const datosActualizados: any = {};
    if (dto.nombre_receta) datosActualizados.nombreReceta = dto.nombre_receta;
    if (dto.tipo_plato) datosActualizados.tipoPlato = dto.tipo_plato;
    if (dto.procedimiento) datosActualizados.procedimiento = dto.procedimiento;

    if (dto.num_porciones !== undefined) datosActualizados.numPorciones = Number(dto.num_porciones);
    if (dto.tamano_porcion !== undefined) datosActualizados.tamanoPorcion = Number(dto.tamano_porcion);
    if (dto.rentabilidad !== undefined) datosActualizados.rentabilidad = Number(dto.rentabilidad);

    if (dto.recetasIngredientes) datosActualizados.recetasIngredientes = dto.recetasIngredientes;

    // Recalcular con los valores finales (nuevos o los ya guardados)
    const { costoReceta, precioVenta } = await this.calcularCostos(
      dto.recetasIngredientes ?? recetaOriginal.recetasIngredientes,
      datosActualizados.numPorciones ?? recetaOriginal.numPorciones,
      datosActualizados.rentabilidad ?? recetaOriginal.rentabilidad,
    );
    datosActualizados.costoReceta = costoReceta;
    datosActualizados.precioVenta = precioVenta;

    const receta = await this.recetaRepository.preload({
      id,
      ...datosActualizados,
    });

    if (!receta) throw new NotFoundException(`Error al actualizar`);

    return this.recetaRepository.save(receta);
  }

  // =================================================================
  // 5. ELIMINAR
  // =================================================================
  async remove(id: number, user: any) {
    const receta = await this.findOne(id, user);
    return this.recetaRepository.softRemove(receta);
  }

  // =================================================================
  // 6. CONVERTIR EN INGREDIENTE
  // =================================================================
  async convertirEnIngrediente(id: number, user: any) {
    const receta = await this.findOne(id, user);

    let pesoTotalPreparacion = 0;
    receta.recetasIngredientes.forEach((item) => {
      pesoTotalPreparacion += Number(item.cantidad_usada);
    });
    if (pesoTotalPreparacion <= 0) pesoTotalPreparacion = 1;

    const { costoReceta: costoTotal } = await this.calcularCostos(
      receta.recetasIngredientes,
      receta.numPorciones,
      receta.rentabilidad,
    );

    const precioPorKilo = costoTotal / pesoTotalPreparacion;

    const nuevoIngrediente = this.ingredienteRepository.create({
      nombre_ingrediente: `${receta.nombreReceta} (Prep)`,
      unidad_medida: 'kg',
      grupo: 'PREPARACIONES',
      precioKg: precioPorKilo,
      peso_bruto: 1,
      peso_neto: 1,
      rendimiento: 100,
      peso_unitario: 1,
      precio_real: precioPorKilo,
      es_preparacion: true,
      usuario: user
    });

    return await this.ingredienteRepository.save(nuevoIngrediente);
  }
}
