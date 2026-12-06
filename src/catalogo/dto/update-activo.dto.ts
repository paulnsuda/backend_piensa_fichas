import { IsBoolean } from 'class-validator';

export class UpdateActivoDto {
  @IsBoolean()
  activo: boolean;
}
