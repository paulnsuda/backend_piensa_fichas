import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Req,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { Rol } from './enums/rol.enum';
import { FiltroUsuariosDto } from './dto/filtro-usuarios.dto';
import { UpdateRolDto } from './dto/update-rol.dto';
import { UpdateCursoUsuarioDto } from './dto/update-curso-usuario.dto';

@Controller('usuarios')
@Roles(Rol.ADMIN)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll(@Query() filtro: FiltroUsuariosDto) {
    return this.usersService.findAll(filtro);
  }

  @Patch(':id/rol')
  updateRol(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRolDto,
    @Req() req: any,
  ) {
    return this.usersService.updateRol(id, dto.rol, req.user.id);
  }

  @Patch(':id/curso')
  updateCurso(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCursoUsuarioDto,
  ) {
    return this.usersService.updateCurso(id, dto.cursoId);
  }
}
