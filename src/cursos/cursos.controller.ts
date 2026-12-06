import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { CursosService } from './cursos.service';
import { CreateCursoDto } from './dto/create-curso.dto';
import { UpdateCursoDto } from './dto/update-curso.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { Rol } from '../users/enums/rol.enum';

@Controller('cursos')
export class CursosController {
  constructor(private readonly cursosService: CursosService) {}

  // --- Estudiante ---
  @Get('disponibles')
  @Roles(Rol.ESTUDIANTE)
  findDisponibles() {
    return this.cursosService.findDisponibles();
  }

  @Post(':id/inscribirme')
  @Roles(Rol.ESTUDIANTE)
  @HttpCode(200)
  inscribirme(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.cursosService.inscribir(id, req.user);
  }

  // --- Profesor ---
  @Get('mios')
  @Roles(Rol.PROFESOR)
  findMios(@Req() req: any) {
    return this.cursosService.findMios(req.user.id);
  }

  @Get(':id/estudiantes')
  @Roles(Rol.PROFESOR, Rol.ADMIN)
  findEstudiantes(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.cursosService.findEstudiantes(id, req.user);
  }

  // --- Admin ---
  @Get()
  @Roles(Rol.ADMIN)
  findAll() {
    return this.cursosService.findAll();
  }

  @Post()
  @Roles(Rol.ADMIN)
  create(@Body() dto: CreateCursoDto) {
    return this.cursosService.create(dto);
  }

  @Patch(':id')
  @Roles(Rol.ADMIN)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCursoDto) {
    return this.cursosService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.ADMIN)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.cursosService.remove(id);
  }
}
