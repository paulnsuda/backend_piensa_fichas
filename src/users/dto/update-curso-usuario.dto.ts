import { IsInt, IsPositive, ValidateIf } from 'class-validator';

export class UpdateCursoUsuarioDto {
  // null = quitar el curso al estudiante
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @IsPositive()
  cursoId: number | null;
}
