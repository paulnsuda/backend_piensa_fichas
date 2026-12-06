import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { limpiarTexto } from '../../common/utils/normalizar-texto.util';

// numeric(12,4): hasta 99 999 999.9999
const MAX_NUMERIC = 99_999_999;
const CUATRO_DECIMALES = { maxDecimalPlaces: 4 };
const limpiar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? limpiarTexto(value) : value;

export class CreatePruebaDto {
  @IsInt()
  @IsPositive()
  ingredienteId: number;

  @Transform(limpiar)
  @IsString()
  @IsNotEmpty({ message: 'La presentación de compra es obligatoria' })
  @MaxLength(100)
  presentacionCompra: string;

  @Transform(limpiar)
  @IsString()
  @IsNotEmpty({ message: 'El proveedor es obligatorio' })
  @MaxLength(100)
  proveedor: string;

  @IsNumber(CUATRO_DECIMALES)
  @Min(0)
  @Max(MAX_NUMERIC)
  precioKg: number;

  @IsOptional()
  @IsNumber(CUATRO_DECIMALES)
  @IsPositive()
  @Max(MAX_NUMERIC)
  pesoBruto?: number;

  @IsNumber(CUATRO_DECIMALES)
  @IsPositive()
  @Max(MAX_NUMERIC)
  pesoNeto: number;

  @IsOptional()
  @IsNumber(CUATRO_DECIMALES)
  @Min(0)
  @Max(MAX_NUMERIC)
  pesoDesperdicio?: number;

  @IsOptional()
  @IsNumber(CUATRO_DECIMALES)
  @Min(0)
  @Max(MAX_NUMERIC)
  pesoSubproducto?: number;

  // Texto vacío → null
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsString()
  @MaxLength(500)
  observaciones?: string | null;
}
