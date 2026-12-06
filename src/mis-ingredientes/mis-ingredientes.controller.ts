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
  Query,
  Req,
} from '@nestjs/common';
import { MisIngredientesService } from './mis-ingredientes.service';
import { CreatePruebaDto } from './dto/create-prueba.dto';
import { UpdatePruebaDto } from './dto/update-prueba.dto';
import { QueryMisIngredientesDto } from './dto/query-mis-ingredientes.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { Rol } from '../users/enums/rol.enum';

// Todo el controlador es del estudiante y siempre filtra por req.user
@Controller('mis-ingredientes')
@Roles(Rol.ESTUDIANTE)
export class MisIngredientesController {
  constructor(private readonly service: MisIngredientesService) {}

  @Get()
  findAll(@Query() query: QueryMisIngredientesDto, @Req() req: any) {
    return this.service.findAll(req.user, query);
  }

  // Debe ir ANTES de ':id'
  @Get('proveedores')
  findProveedores(@Req() req: any) {
    return this.service.findProveedores(req.user);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.findOne(id, req.user);
  }

  @Post()
  create(@Body() dto: CreatePruebaDto, @Req() req: any) {
    return this.service.create(dto, req.user);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePruebaDto,
    @Req() req: any,
  ) {
    return this.service.update(id, dto, req.user);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.remove(id, req.user);
  }
}
