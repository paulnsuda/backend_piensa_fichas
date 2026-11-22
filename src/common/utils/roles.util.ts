import { Rol } from '../../users/enums/rol.enum';

/**
 * Indica si el usuario autenticado tiene privilegios de profesor.
 * Se mantiene 'admin' por compatibilidad con usuarios antiguos.
 */
export function esProfesor(user: { rol?: string } | null | undefined): boolean {
  return user?.rol === Rol.PROFESOR || user?.rol === 'admin';
}
