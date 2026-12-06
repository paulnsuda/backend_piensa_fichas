import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreatePruebaDto } from './create-prueba.dto';

// El ingrediente de una prueba no se cambia: se registra una prueba nueva
export class UpdatePruebaDto extends PartialType(
  OmitType(CreatePruebaDto, ['ingredienteId'] as const),
) {}
