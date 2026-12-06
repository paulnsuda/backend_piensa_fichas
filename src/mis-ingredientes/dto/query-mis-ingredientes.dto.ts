import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { GrupoIngrediente } from '../../common/enums/grupo-ingrediente.enum';

export class QueryMisIngredientesDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  buscar?: string;

  @IsOptional()
  @IsEnum(GrupoIngrediente, {
    message: `grupo debe ser uno de: ${Object.values(GrupoIngrediente).join(', ')}`,
  })
  grupo?: GrupoIngrediente;

  // Llega como texto en la query: "true"/"1" → true; "false"/"0" → false
  @IsOptional()
  @Transform(({ obj, key }) => {
    const raw: unknown = obj[key];
    if (typeof raw === 'boolean') return raw;
    const v = String(raw).trim().toLowerCase();
    if (v === 'true' || v === '1') return true;
    if (v === 'false' || v === '0' || v === '') return false;
    return raw;
  })
  @IsBoolean({ message: 'soloRecientes debe ser true o false' })
  soloRecientes?: boolean;
}
