import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { DevAuthController } from './dev-auth.controller';
import { isDevLoginEnabled } from './dev-login.util';
import { JwtStrategy } from './jwt/jwt.strategy';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    UsersModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        secret: cfg.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '8h' },
      }),
    }),
  ],
  providers: [AuthService, JwtStrategy],
})
export class AuthModule {
  // Se llama desde AppModule DESPUÉS de ConfigModule.forRoot(), que carga .env.
  // Si la condición estuviera en @Module(), se evaluaría antes de leer .env.
  static register(): DynamicModule {
    return {
      module: AuthModule,
      controllers: [
        AuthController,
        ...(isDevLoginEnabled() ? [DevAuthController] : []),
      ],
    };
  }
}
