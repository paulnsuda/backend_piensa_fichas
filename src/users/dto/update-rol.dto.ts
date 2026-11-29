import { IsEnum } from 'class-validator';
import { Rol } from '../enums/rol.enum';

export class UpdateRolDto {
  @IsEnum(Rol, { message: 'Rol inválido' })
  rol: Rol;
}
