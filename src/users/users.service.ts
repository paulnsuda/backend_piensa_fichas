import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { Rol } from './enums/rol.enum';
import { FiltroUsuariosDto } from './dto/filtro-usuarios.dto';
import { Curso } from '../cursos/entities/curso.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private usersRepository: Repository<User>,
    @InjectRepository(Curso) private cursosRepository: Repository<Curso>,
  ) {}

  findById(id: number) {
    return this.usersRepository.findOne({ where: { id } });
  }

  findByIdConCurso(id: number) {
    return this.usersRepository.findOne({
      where: { id },
      relations: { curso: true },
    });
  }

  findByGoogleId(googleId: string) {
    return this.usersRepository.findOne({
      where: { googleId },
      relations: { curso: true },
    });
  }

  findByEmail(email: string) {
    return this.usersRepository.findOne({
      where: { email },
      relations: { curso: true },
    });
  }

  save(user: User) {
    return this.usersRepository.save(user);
  }

  create(data: Partial<User>) {
    return this.usersRepository.create(data);
  }

  findAll(filtro: FiltroUsuariosDto) {
    const qb = this.usersRepository
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.curso', 'c')
      .orderBy('u.nombre', 'ASC');

    if (filtro.rol) {
      qb.andWhere('u.rol = :rol', { rol: filtro.rol });
    }

    const q = filtro.q?.trim();
    if (q) {
      qb.andWhere(
        new Brackets((w) => {
          w.where('u.nombre ILIKE :q', { q: `%${q}%` }).orWhere(
            'u.email ILIKE :q',
            { q: `%${q}%` },
          );
        }),
      );
    }

    return qb.getMany();
  }

  async updateRol(id: number, rol: Rol, currentUserId: number) {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (user.id === currentUserId && user.rol === Rol.ADMIN && rol !== Rol.ADMIN) {
      throw new BadRequestException('No puedes quitarte tu propio rol de administrador');
    }

    user.rol = rol;
    // Solo los estudiantes pertenecen a un curso
    if (rol !== Rol.ESTUDIANTE) {
      user.cursoId = null;
    }
    await this.usersRepository.save(user);
    return this.findByIdConCurso(id);
  }

  async updateCurso(id: number, cursoId: number | null) {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    if (user.rol !== Rol.ESTUDIANTE) {
      throw new BadRequestException('Solo los estudiantes pueden pertenecer a un curso');
    }

    if (cursoId !== null) {
      const curso = await this.cursosRepository.findOne({
        where: { id: cursoId },
      });
      if (!curso) {
        throw new NotFoundException('Curso no encontrado');
      }
      if (!curso.activo) {
        throw new BadRequestException('El curso está inactivo');
      }
    }

    await this.usersRepository.update({ id }, { cursoId });
    return this.findByIdConCurso(id);
  }
}
