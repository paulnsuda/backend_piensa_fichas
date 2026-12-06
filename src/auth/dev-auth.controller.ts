import {
  Body,
  Controller,
  HttpCode,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { DevLoginDto } from './dto/dev-login.dto';
import { Public } from './decorators/public.decorator';
import { isDevLoginEnabled } from './dev-login.util';

// SOLO desarrollo local: AuthModule.register() lo monta únicamente si está habilitado.
@Controller('auth')
export class DevAuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('dev-login')
  @HttpCode(200)
  devLogin(@Body() dto: DevLoginDto) {
    if (!isDevLoginEnabled()) {
      throw new NotFoundException();
    }
    return this.authService.devLogin(dto);
  }
}
