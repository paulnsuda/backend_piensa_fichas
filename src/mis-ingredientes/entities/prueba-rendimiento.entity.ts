import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { IngredienteCatalogo } from '../../catalogo/entities/ingrediente-catalogo.entity';
import { numericTransformer } from '../../common/utils/numeric.transformer';

const NUMERIC_12_4 = {
  type: 'numeric',
  precision: 12,
  scale: 4,
  transformer: numericTransformer,
} as const;

/** "Mis ingredientes": prueba de rendimiento de un estudiante sobre un ingrediente del catálogo. */
@Entity('pruebas_rendimiento')
@Index('idx_prueba_estudiante_ingrediente', ['estudianteId', 'ingredienteId'])
export class PruebaRendimiento {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'estudiante_id', type: 'int' })
  estudianteId: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'estudiante_id' })
  estudiante: User;

  @Column({ name: 'ingrediente_id', type: 'int' })
  ingredienteId: number;

  @ManyToOne(() => IngredienteCatalogo, {
    nullable: false,
    onDelete: 'RESTRICT',
    eager: false,
  })
  @JoinColumn({ name: 'ingrediente_id' })
  ingrediente: IngredienteCatalogo;

  @Column({ type: 'varchar', length: 100 })
  presentacionCompra: string;

  @Column({ type: 'varchar', length: 100 })
  proveedor: string;

  @Column(NUMERIC_12_4)
  precioKg: number;

  @Column({ ...NUMERIC_12_4, default: 1 })
  pesoBruto: number;

  @Column(NUMERIC_12_4)
  pesoNeto: number;

  @Column({ ...NUMERIC_12_4, default: 0 })
  pesoDesperdicio: number;

  @Column({ ...NUMERIC_12_4, default: 0 })
  pesoSubproducto: number;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
