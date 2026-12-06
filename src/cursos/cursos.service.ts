import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Curso } from './entities/curso.entity';
import { User } from '../users/entities/user.entity';
import { Rol } from '../users/enums/rol.enum';
import { CreateCursoDto } from './dto/create-curso.dto';
import { UpdateCursoDto } from './dto/update-curso.dto';

export interface UsuarioActual {
  id: number;
  rol: Rol;
  cursoId: number | null;
}

@Injectable()
export class CursosService {
  constructor(
    @InjectRepository(Curso) private readonly cursosRepo: Repository<Curso>,
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
  ) {}

  // ---------------------------------------------------------------
  // ADMIN
  // ---------------------------------------------------------------

  async findAll() {
    const cursos = await this.cursosRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.profesor', 'p')
      .loadRelationCountAndMap('c.totalEstudiantes', 'c.estudiantes')
      .orderBy('c.periodo', 'DESC')
      .addOrderBy('c.nombre', 'ASC')
      .addOrderBy('c.paralelo', 'ASC')
      .getMany();
    return cursos.map((c) => this.toResponse(c));
  }

  async create(dto: CreateCursoDto) {
    await this.validarProfesor(dto.profesorId);
    const curso = await this.cursosRepo.save(this.cursosRepo.create(dto));
    return this.findOneResponse(curso.id);
  }

  async update(id: number, dto: UpdateCursoDto) {
    const curso = await this.cursosRepo.findOne({ where: { id } });
    if (!curso) throw new NotFoundException('Curso no encontrado');

    if (dto.profesorId !== undefined) {
      await this.validarProfesor(dto.profesorId);
    }

    Object.assign(curso, dto);
    await this.cursosRepo.save(curso);
    return this.findOneResponse(id);
  }

  async remove(id: number) {
    const curso = await this.cursosRepo.findOne({ where: { id } });
    if (!curso) throw new NotFoundException('Curso no encontrado');

    const totalEstudiantes = await this.usersRepo.count({
      where: { cursoId: id },
    });

    if (totalEstudiantes > 0) {
      curso.activo = false;
      await this.cursosRepo.save(curso);
      return {
        eliminado: false,
        desactivado: true,
        mensaje: 'El curso tiene estudiantes inscritos; se marcó como inactivo',
      };
    }

    await this.cursosRepo.remove(curso);
    return { eliminado: true, desactivado: false, mensaje: 'Curso eliminado' };
  }

  // ---------------------------------------------------------------
  // ESTUDIANTE
  // ---------------------------------------------------------------

  async findDisponibles() {
    const cursos = await this.cursosRepo.find({
      where: { activo: true },
      relations: { profesor: true },
      order: { periodo: 'DESC', nombre: 'ASC', paralelo: 'ASC' },
    });
    return cursos.map((c) => ({
      id: c.id,
      nombre: c.nombre,
      paralelo: c.paralelo,
      periodo: c.periodo,
      profesor: { nombre: c.profesor?.nombre ?? null },
    }));
  }

  async inscribir(cursoId: number, user: UsuarioActual) {
    if (user.cursoId) {
      throw new ConflictException(
        'Ya estás inscrito en un curso; solo el administrador puede cambiarlo',
      );
    }

    const curso = await this.cursosRepo.findOne({
      where: { id: cursoId, activo: true },
    });
    if (!curso) {
      throw new NotFoundException('Curso no encontrado o inactivo');
    }

    // Actualización condicional: evita doble inscripción en peticiones simultáneas
    const result = await this.usersRepo.update(
      { id: user.id, cursoId: IsNull() },
      { cursoId },
    );
    if (!result.affected) {
      throw new ConflictException(
        'Ya estás inscrito en un curso; solo el administrador puede cambiarlo',
      );
    }

    return {
      id: curso.id,
      nombre: curso.nombre,
      paralelo: curso.paralelo,
      periodo: curso.periodo,
    };
  }

  // ---------------------------------------------------------------
  // PROFESOR
  // ---------------------------------------------------------------

  async findMios(profesorId: number) {
    const cursos = await this.cursosRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.profesor', 'p')
      .loadRelationCountAndMap('c.totalEstudiantes', 'c.estudiantes')
      .where('c.profesorId = :profesorId', { profesorId })
      .orderBy('c.periodo', 'DESC')
      .addOrderBy('c.nombre', 'ASC')
      .addOrderBy('c.paralelo', 'ASC')
      .getMany();
    return cursos.map((c) => this.toResponse(c));
  }

  async findEstudiantes(cursoId: number, user: UsuarioActual) {
    const curso = await this.cursosRepo.findOne({ where: { id: cursoId } });
    if (!curso) throw new NotFoundException('Curso no encontrado');

    if (user.rol !== Rol.ADMIN && curso.profesorId !== user.id) {
      throw new ForbiddenException('No tienes acceso a este curso');
    }

    const estudiantes = await this.usersRepo.find({
      where: { cursoId },
      order: { nombre: 'ASC' },
    });
    return estudiantes.map((e) => ({
      id: e.id,
      nombre: e.nombre,
      email: e.email,
      fotoUrl: e.fotoUrl,
    }));
  }

  // ---------------------------------------------------------------
  // HELPERS
  // ---------------------------------------------------------------

  private async validarProfesor(profesorId: number) {
    const profesor = await this.usersRepo.findOne({
      where: { id: profesorId },
    });
    if (!profesor || profesor.rol !== Rol.PROFESOR) {
      throw new BadRequestException(
        'El profesor asignado debe ser un usuario con rol profesor',
      );
    }
  }

  private async findOneResponse(id: number) {
    const curso = await this.cursosRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.profesor', 'p')
      .loadRelationCountAndMap('c.totalEstudiantes', 'c.estudiantes')
      .where('c.id = :id', { id })
      .getOneOrFail();
    return this.toResponse(curso);
  }

  private toResponse(c: Curso & { totalEstudiantes?: number }) {
    return {
      id: c.id,
      nombre: c.nombre,
      paralelo: c.paralelo,
      periodo: c.periodo,
      activo: c.activo,
      profesor: c.profesor
        ? { id: c.profesor.id, nombre: c.profesor.nombre, email: c.profesor.email }
        : null,
      totalEstudiantes: c.totalEstudiantes ?? 0,
    };
  }
}
