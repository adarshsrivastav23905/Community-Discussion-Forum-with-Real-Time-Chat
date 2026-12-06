import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto } from './dto';
import { JwtGuard } from './guards';

@Controller('auth')
export class AuthController {
  constructor(private authSvc: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authSvc.register(dto);
  }

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authSvc.login(dto);
  }

  @Get('me')
  @UseGuards(JwtGuard)
  me(@Req() req) {
    return this.authSvc.me(req.user.sub);
  }

  @Post('refresh')
  @UseGuards(JwtGuard)
  refresh(@Req() req) {
    return this.authSvc.refresh(req.user.sub);
  }
}
