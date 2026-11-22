import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Proveedor } from './entities/proveedore.entity';
import { CreateProveedorDto } from './dto/create-proveedore.dto';
import { UpdateProveedorDto } from './dto/update-proveedore.dto';

@Injectable()
export class ProveedoresService {
  constructor(
    @InjectRepository(Proveedor)
    private proveedorRepo: Repository<Proveedor>,
  ) {}

  create(dto: CreateProveedorDto) {
    const nuevo = this.proveedorRepo.create(dto);
    return this.proveedorRepo.save(nuevo);
  }

  findAll() {
    return this.proveedorRepo.find();
  }

  async update(id: number, dto: UpdateProveedorDto) {
    const proveedor = await this.proveedorRepo.findOneBy({ id });
    if (!proveedor) {
      throw new NotFoundException(`Proveedor con ID ${id} no encontrado`);
    }

    this.proveedorRepo.merge(proveedor, dto);
    return this.proveedorRepo.save(proveedor);
  }

  async remove(id: number) {
    const proveedor = await this.proveedorRepo.findOneBy({ id });
    if (!proveedor) {
      throw new NotFoundException(`Proveedor con ID ${id} no encontrado`);
    }

    await this.proveedorRepo.softDelete(id);
    return { message: 'Proveedor eliminado correctamente' };
  }
}
