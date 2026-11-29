import { Rol } from '../../users/enums/rol.enum';

/**
 * Indica si el usuario autenticado tiene privilegios de profesor (o admin).
 */
export function esProfesor(user: { rol?: string } | null | undefined): boolean {
  return user?.rol === Rol.PROFESOR || user?.rol === Rol.ADMIN;
}
