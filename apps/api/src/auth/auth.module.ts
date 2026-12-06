import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtGuard } from './guards';

@Global()
@Module({
  imports: [JwtModule.register({ secret: process.env.JWT_SECRET ?? 'change-me' })],
  controllers: [AuthController],
  providers: [AuthService, JwtGuard],
  exports: [JwtModule, AuthService, JwtGuard],
})
export class AuthModule {}
