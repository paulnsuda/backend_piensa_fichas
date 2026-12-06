import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { GrupoIngrediente } from '../../common/enums/grupo-ingrediente.enum';
import { UnidadMedida } from '../../common/enums/unidad-medida.enum';

@Entity('ingredientes_catalogo')
export class IngredienteCatalogo {
  @PrimaryGeneratedColumn()
  id: number;

  // Tal como se escribió (con trim y espacios colapsados)
  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  // normalizarTexto(nombre): para evitar duplicados y buscar
  @Column({ type: 'varchar', length: 150, unique: true })
  nombreNormalizado: string;

  @Column({ type: 'enum', enum: GrupoIngrediente })
  grupo: GrupoIngrediente;

  @Column({ type: 'enum', enum: UnidadMedida })
  unidad: UnidadMedida;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
