import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Rol } from '../enums/rol.enum';
import { Curso } from '../../cursos/entities/curso.entity';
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

  // Solo estudiantes: el curso al que pertenecen
  @Column({ type: 'int', nullable: true })
  cursoId: number | null;

  @ManyToOne(() => Curso, (curso) => curso.estudiantes, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'cursoId' })
  curso: Curso | null;

  // --- RELACIONES (temporales: recetas e ingredientes se reemplazan en fases siguientes) ---
  @OneToMany(() => Receta, (receta) => receta.usuario)
  recetas: Receta[];

  @OneToMany(() => Ingrediente, (ingrediente) => ingrediente.usuario)
  ingredientes: Ingrediente[];
}
