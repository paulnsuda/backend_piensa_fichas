import { ValidationPipe, BadRequestException } from '@nestjs/common';
import { UpdatePruebaDto } from './update-prueba.dto';

// Misma configuración que el ValidationPipe global de main.ts
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

const validar = (body: Record<string, unknown>) =>
  pipe.transform(body, { type: 'body', metatype: UpdatePruebaDto });

describe('UpdatePruebaDto (PATCH /mis-ingredientes/:id)', () => {
  it.each([
    'presentacionCompra',
    'proveedor',
    'precioKg',
    'pesoBruto',
    'pesoNeto',
    'pesoDesperdicio',
    'pesoSubproducto',
  ])('%s: null → 400', async (campo) => {
    await expect(validar({ [campo]: null })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('observaciones acepta null', async () => {
    await expect(validar({ observaciones: null })).resolves.toEqual({
      observaciones: null,
    });
  });

  it('observaciones vacía se convierte en null', async () => {
    await expect(validar({ observaciones: '   ' })).resolves.toEqual({
      observaciones: null,
    });
  });

  it('los campos omitidos siguen siendo opcionales', async () => {
    await expect(validar({})).resolves.toEqual({});
    await expect(
      validar({ precioKg: 6.5, proveedor: '  Mercado   Mayorista ' }),
    ).resolves.toEqual({ precioKg: 6.5, proveedor: 'Mercado Mayorista' });
  });

  it('sigue validando los valores enviados', async () => {
    await expect(validar({ pesoNeto: 0 })).rejects.toThrow(BadRequestException);
    await expect(validar({ precioKg: 1.23456 })).rejects.toThrow(
      BadRequestException,
    );
    await expect(validar({ proveedor: '   ' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('no permite cambiar el ingrediente', async () => {
    await expect(validar({ ingredienteId: 3 })).rejects.toThrow(
      BadRequestException,
    );
  });
});
