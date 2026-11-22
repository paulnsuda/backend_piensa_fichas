import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';

// Módulos
import { AuthModule } from './auth/auth.module';
import { IngredientesModule } from './ingredientes/ingredientes.module';
import { ComprasModule } from './compras/compras.module';
import { ProveedoresModule } from './proveedores/proveedores.module';
import { RecetasModule } from './recetas/recetas.module';

// Entidades necesarias para el Dashboard
import { Receta } from './recetas/entities/receta.entity';
import { Ingrediente } from './ingredientes/entities/ingrediente.entity';
import { Compra } from './compras/entities/compra.entity';

// Controladores y Servicios Base
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST,
      port: process.env.DB_PORT ? +process.env.DB_PORT : 5432,
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE,
      autoLoadEntities: true,
      synchronize: process.env.NODE_ENV !== 'production',
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    }),
    // 👇 IMPORTANTE: Esto permite usar los repositorios en AppService
    TypeOrmModule.forFeature([Receta, Ingrediente, Compra]), 

    AuthModule,
    IngredientesModule,
    ComprasModule,
    ProveedoresModule,
    RecetasModule,
  ],
  controllers: [AppController], // 👈 Asegúrate de que esté aquí
  providers: [
    AppService, // 👈 Asegúrate de que esté aquí
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}