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

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private usersRepository: Repository<User>,
  ) {}

  findById(id: number) {
    return this.usersRepository.findOne({ where: { id } });
  }

  findByGoogleId(googleId: string) {
    return this.usersRepository.findOne({ where: { googleId } });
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
    return this.usersRepository.save(user);
  }
}
