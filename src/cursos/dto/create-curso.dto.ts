import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateCursoDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombre: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  paralelo: string;

  @IsString()
  @Matches(/^\d{4}-\d{1,2}$/, {
    message: 'El período debe tener el formato AAAA-N (ej. 2026-2)',
  })
  periodo: string;

  @IsInt()
  @IsPositive()
  profesorId: number;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
