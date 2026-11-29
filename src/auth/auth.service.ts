import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client, TokenPayload } from 'google-auth-library';
import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { Rol } from '../users/enums/rol.enum';

@Injectable()
export class AuthService {
  private readonly googleClient = new OAuth2Client();
  private readonly googleClientId: string;
  private readonly allowedDomain?: string;
  private readonly adminEmails: Set<string>;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    this.googleClientId = config.getOrThrow<string>('GOOGLE_CLIENT_ID');
    this.allowedDomain =
      config.get<string>('ALLOWED_DOMAIN')?.trim() || undefined;
    this.adminEmails = new Set(
      (config.get<string>('ADMIN_EMAILS') ?? '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    );
  }

  async loginWithGoogle(credential: string) {
    const payload = await this.verifyGoogleToken(credential);

    if (!payload.sub || !payload.email || !payload.email_verified) {
      throw new UnauthorizedException('El correo de Google no está verificado');
    }

    if (this.allowedDomain && payload.hd !== this.allowedDomain) {
      throw new ForbiddenException(
        'Solo puedes ingresar con tu cuenta institucional',
      );
    }

    const email = payload.email.toLowerCase();
    const nombre = payload.name?.trim() || email;
    const fotoUrl = payload.picture ?? null;

    let user = await this.usersService.findByGoogleId(payload.sub);
    if (user) {
      user.nombre = nombre;
      user.fotoUrl = fotoUrl;
    } else {
      user = this.usersService.create({
        googleId: payload.sub,
        email,
        nombre,
        fotoUrl,
        rol: Rol.ESTUDIANTE,
      });
    }

    if (this.adminEmails.has(email)) {
      user.rol = Rol.ADMIN;
    }

    user = await this.usersService.save(user);

    return {
      access_token: this.jwtService.sign({
        sub: user.id,
        email: user.email,
        rol: user.rol,
        nombre: user.nombre,
      }),
      user: this.toResponse(user),
    };
  }

  async me(userId: number) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    return this.toResponse(user);
  }

  private async verifyGoogleToken(credential: string): Promise<TokenPayload> {
    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: credential,
        audience: this.googleClientId,
      });
      payload = ticket.getPayload();
    } catch {
      payload = undefined;
    }
    if (!payload) {
      throw new UnauthorizedException('Credencial de Google inválida');
    }
    return payload;
  }

  private toResponse(user: User) {
    return {
      id: user.id,
      email: user.email,
      nombre: user.nombre,
      fotoUrl: user.fotoUrl,
      rol: user.rol,
      createdAt: user.createdAt,
    };
  }
}
