import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IngredienteCatalogo } from './entities/ingrediente-catalogo.entity';
import { CatalogoService } from './catalogo.service';
import { CatalogoController } from './catalogo.controller';
import { CatalogoExcelParser } from './catalogo-excel.parser';

@Module({
  imports: [TypeOrmModule.forFeature([IngredienteCatalogo])],
  controllers: [CatalogoController],
  providers: [CatalogoService, CatalogoExcelParser],
  exports: [CatalogoService],
})
export class CatalogoModule {}
