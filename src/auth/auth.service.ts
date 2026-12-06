import {
  BadRequestException,
  ConflictException,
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
import { DevLoginDto } from './dto/dev-login.dto';

@Injectable()
export class AuthService {
  private readonly googleClient = new OAuth2Client();
  private readonly googleClientId: string;
  private readonly allowedDomain: string;
  private readonly adminEmails: Set<string>;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    this.googleClientId = config.getOrThrow<string>('GOOGLE_CLIENT_ID');
    this.allowedDomain = config.getOrThrow<string>('ALLOWED_DOMAIN').trim();
    if (!this.allowedDomain) {
      throw new Error(
        'ALLOWED_DOMAIN es obligatorio y no puede estar vacío (ej: sudamericano.edu.ec)',
      );
    }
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

    if (payload.hd !== this.allowedDomain) {
      throw new ForbiddenException(
        'Solo puedes ingresar con tu cuenta institucional',
      );
    }

    const email = payload.email.toLowerCase();
    const nombre = payload.name?.trim() || email;
    const fotoUrl = payload.picture ?? null;

    let user = await this.usersService.findByGoogleId(payload.sub);
    if (!user) {
      user = await this.usersService.findByEmail(email);
      if (user) {
        if (!user.googleId.startsWith('dev:')) {
          throw new ConflictException(
            'Este correo ya está vinculado a otra cuenta de Google',
          );
        }
        // Cuenta creada por dev-login: se vincula a Google conservando rol y curso
        user.googleId = payload.sub;
      }
    }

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
      // Solo los estudiantes pertenecen a un curso
      user.cursoId = null;
      user.curso = null;
    }

    user = await this.usersService.save(user);

    return this.buildLoginResponse(user);
  }

  // SOLO desarrollo local (ver DevAuthController)
  async devLogin(dto: DevLoginDto) {
    const email = dto.email.toLowerCase();

    if (!email.endsWith(`@${this.allowedDomain.toLowerCase()}`)) {
      throw new BadRequestException(
        `El correo debe terminar en @${this.allowedDomain}`,
      );
    }

    let user = await this.usersService.findByEmail(email);
    if (!user) {
      user = this.usersService.create({
        googleId: `dev:${email}`,
        email,
        nombre: dto.nombre?.trim() || email.split('@')[0],
        fotoUrl: null,
        rol: Rol.ESTUDIANTE,
      });
    }

    // El rol explícito manda; si no viene, se respeta ADMIN_EMAILS
    if (dto.rol) {
      user.rol = dto.rol;
    } else if (this.adminEmails.has(email)) {
      user.rol = Rol.ADMIN;
    }
    // Solo los estudiantes pertenecen a un curso
    if (user.rol !== Rol.ESTUDIANTE) {
      user.cursoId = null;
      user.curso = null;
    }

    return this.buildLoginResponse(await this.usersService.save(user));
  }

  async me(userId: number) {
    const user = await this.usersService.findByIdConCurso(userId);
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    return this.toResponse(user);
  }

  private buildLoginResponse(user: User) {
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
      curso: user.curso
        ? {
            id: user.curso.id,
            nombre: user.curso.nombre,
            paralelo: user.curso.paralelo,
            periodo: user.curso.periodo,
          }
        : null,
    };
  }
}
