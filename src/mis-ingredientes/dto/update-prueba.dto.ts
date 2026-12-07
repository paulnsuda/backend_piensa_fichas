import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { limpiarTexto } from '../../common/utils/normalizar-texto.util';

/*
 * Se declara explícito (no con PartialType de CreatePruebaDto) porque PartialType
 * y los @IsOptional() heredados dejan pasar null, y un null en estos campos
 * terminaría en un error 500 de la BD. Mantener en sincronía con CreatePruebaDto.
 * El ingrediente de una prueba no se cambia: se registra una prueba nueva.
 */

/** Opcional, pero si viene (incluido null) se valida. */
const SiSeEnvia = () => ValidateIf((_obj, value) => value !== undefined);

// numeric(12,4): hasta 99 999 999.9999
const MAX_NUMERIC = 99_999_999;
const CUATRO_DECIMALES = { maxDecimalPlaces: 4 };
const limpiar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? limpiarTexto(value) : value;

export class UpdatePruebaDto {
  @SiSeEnvia()
  @Transform(limpiar)
  @IsString()
  @IsNotEmpty({ message: 'La presentación de compra es obligatoria' })
  @MaxLength(100)
  presentacionCompra?: string;

  @SiSeEnvia()
  @Transform(limpiar)
  @IsString()
  @IsNotEmpty({ message: 'El proveedor es obligatorio' })
  @MaxLength(100)
  proveedor?: string;

  @SiSeEnvia()
  @IsNumber(CUATRO_DECIMALES)
  @Min(0)
  @Max(MAX_NUMERIC)
  precioKg?: number;

  @SiSeEnvia()
  @IsNumber(CUATRO_DECIMALES)
  @IsPositive()
  @Max(MAX_NUMERIC)
  pesoBruto?: number;

  @SiSeEnvia()
  @IsNumber(CUATRO_DECIMALES)
  @IsPositive()
  @Max(MAX_NUMERIC)
  pesoNeto?: number;

  @SiSeEnvia()
  @IsNumber(CUATRO_DECIMALES)
  @Min(0)
  @Max(MAX_NUMERIC)
  pesoDesperdicio?: number;

  @SiSeEnvia()
  @IsNumber(CUATRO_DECIMALES)
  @Min(0)
  @Max(MAX_NUMERIC)
  pesoSubproducto?: number;

  // Único campo que acepta null (o texto vacío) para borrarlo
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsString()
  @MaxLength(500)
  observaciones?: string | null;
}
