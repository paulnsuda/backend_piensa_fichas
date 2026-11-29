import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  CreateDateColumn,
} from 'typeorm';
import { Rol } from '../enums/rol.enum';
import { Receta } from '../../recetas/entities/receta.entity';
import { Ingrediente } from '../../ingredientes/entities/ingrediente.entity';

@Entity()
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  email: string;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'varchar', nullable: true })
  fotoUrl: string | null;

  @Column({ type: 'varchar', unique: true })
  googleId: string;

  @Column({
    type: 'enum',
    enum: Rol,
    default: Rol.ESTUDIANTE,
  })
  rol: Rol;

  @CreateDateColumn()
  createdAt: Date;

  // --- RELACIONES (temporales: recetas e ingredientes se reemplazan en fases siguientes) ---
  @OneToMany(() => Receta, (receta) => receta.usuario)
  recetas: Receta[];

  @OneToMany(() => Ingrediente, (ingrediente) => ingrediente.usuario)
  ingredientes: Ingrediente[];
}
