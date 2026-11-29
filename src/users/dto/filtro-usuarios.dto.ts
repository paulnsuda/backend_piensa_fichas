import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { Rol } from '../enums/rol.enum';

export class FiltroUsuariosDto {
  @IsOptional()
  @IsEnum(Rol, { message: 'Rol inválido' })
  rol?: Rol;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
