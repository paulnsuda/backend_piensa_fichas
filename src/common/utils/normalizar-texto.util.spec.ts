import { limpiarTexto, normalizarTexto } from './normalizar-texto.util';

describe('normalizarTexto', () => {
  it('recorta, colapsa espacios, pasa a minúsculas y quita tildes', () => {
    expect(normalizarTexto('  Azúcar  Morena ')).toBe('azucar morena');
  });

  it('quita la tilde de la ñ pero conserva la n', () => {
    expect(normalizarTexto('PIÑA')).toBe('pina');
  });

  it('acepta null/undefined', () => {
    expect(normalizarTexto(null)).toBe('');
    expect(normalizarTexto(undefined)).toBe('');
  });
});

describe('limpiarTexto', () => {
  it('conserva mayúsculas y tildes', () => {
    expect(limpiarTexto('  Azúcar \t Morena ')).toBe('Azúcar Morena');
  });
});
