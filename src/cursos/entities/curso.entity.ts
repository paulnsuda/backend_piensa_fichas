import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('cursos')
export class Curso {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'varchar', length: 20 })
  paralelo: string;

  // Ej. "2026-2"
  @Column({ type: 'varchar', length: 20 })
  periodo: string;

  @Column({ type: 'int' })
  profesorId: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'profesorId' })
  profesor: User;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @OneToMany(() => User, (user) => user.curso)
  estudiantes: User[];
}
