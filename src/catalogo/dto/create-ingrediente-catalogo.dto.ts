import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { GrupoIngrediente } from '../../common/enums/grupo-ingrediente.enum';
import { UnidadMedida } from '../../common/enums/unidad-medida.enum';
import { limpiarTexto } from '../../common/utils/normalizar-texto.util';

export class CreateIngredienteCatalogoDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? limpiarTexto(value) : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(150)
  nombre: string;

  @IsEnum(GrupoIngrediente, {
    message: `grupo debe ser uno de: ${Object.values(GrupoIngrediente).join(', ')}`,
  })
  grupo: GrupoIngrediente;

  @IsEnum(UnidadMedida, { message: 'unidad debe ser kg o L' })
  unidad: UnidadMedida;
}
