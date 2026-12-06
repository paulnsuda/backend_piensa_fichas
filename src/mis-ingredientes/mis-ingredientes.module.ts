import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PruebaRendimiento } from './entities/prueba-rendimiento.entity';
import { IngredienteCatalogo } from '../catalogo/entities/ingrediente-catalogo.entity';
import { CosteoModule } from '../costeo/costeo.module';
import { MisIngredientesService } from './mis-ingredientes.service';
import { MisIngredientesController } from './mis-ingredientes.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([PruebaRendimiento, IngredienteCatalogo]),
    CosteoModule,
  ],
  controllers: [MisIngredientesController],
  providers: [MisIngredientesService],
  exports: [MisIngredientesService],
})
export class MisIngredientesModule {}
