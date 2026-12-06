import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  CatalogoService,
  ModoImportacion,
  MODOS_IMPORTACION,
} from './catalogo.service';
import { CreateIngredienteCatalogoDto } from './dto/create-ingrediente-catalogo.dto';
import { UpdateIngredienteCatalogoDto } from './dto/update-ingrediente-catalogo.dto';
import { UpdateActivoDto } from './dto/update-activo.dto';
import { QueryCatalogoDto } from './dto/query-catalogo.dto';
import { ArchivoDemasiadoGrandeFilter } from './archivo-demasiado-grande.filter';
import { Roles } from '../auth/decorators/roles.decorator';
import { Rol } from '../users/enums/rol.enum';

const MAX_BYTES_EXCEL = 2 * 1024 * 1024; // 2 MB
// Algunos navegadores en Windows sin Office envían el .xlsx como
// octet-stream o sin mimetype; el parser rechaza con 400 lo que no sea un Excel válido.
const MIMES_XLSX_ACEPTADOS = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
  '',
];

@Controller('catalogo')
export class CatalogoController {
  constructor(private readonly catalogoService: CatalogoService) {}

  // --- Cualquier rol autenticado ---
  @Get()
  findAll(@Query() query: QueryCatalogoDto, @Req() req: any) {
    return this.catalogoService.findAll(query, req.user);
  }

  // --- Profesor ---
  @Post()
  @Roles(Rol.PROFESOR)
  create(@Body() dto: CreateIngredienteCatalogoDto) {
    return this.catalogoService.create(dto);
  }

  @Post('importar')
  @Roles(Rol.PROFESOR)
  @HttpCode(200)
  @UseFilters(ArchivoDemasiadoGrandeFilter)
  @UseInterceptors(
    FileInterceptor('archivo', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_BYTES_EXCEL, files: 1 },
      fileFilter: (_req, file, cb) => {
        const esXlsx =
          file.originalname.toLowerCase().endsWith('.xlsx') &&
          MIMES_XLSX_ACEPTADOS.includes(file.mimetype ?? '');
        if (!esXlsx) {
          return cb(
            new BadRequestException(
              'Solo se aceptan archivos de Excel con extensión .xlsx',
            ),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  importar(
    @Query('modo') modo: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
  ) {
    if (!MODOS_IMPORTACION.includes(modo as ModoImportacion)) {
      throw new BadRequestException(
        'El parámetro modo es obligatorio y debe ser "previsualizar" o "confirmar"',
      );
    }
    if (!archivo) {
      throw new BadRequestException(
        'Adjunta un archivo .xlsx en el campo "archivo"',
      );
    }
    return this.catalogoService.importar(
      archivo.buffer,
      modo as ModoImportacion,
    );
  }

  @Patch(':id')
  @Roles(Rol.PROFESOR)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateIngredienteCatalogoDto,
  ) {
    return this.catalogoService.update(id, dto);
  }

  @Patch(':id/activo')
  @Roles(Rol.PROFESOR)
  setActivo(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateActivoDto,
  ) {
    return this.catalogoService.setActivo(id, dto.activo);
  }
}
