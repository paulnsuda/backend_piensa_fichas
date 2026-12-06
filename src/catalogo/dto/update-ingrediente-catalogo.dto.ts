import { PartialType } from '@nestjs/mapped-types';
import { CreateIngredienteCatalogoDto } from './create-ingrediente-catalogo.dto';

export class UpdateIngredienteCatalogoDto extends PartialType(
  CreateIngredienteCatalogoDto,
) {}
