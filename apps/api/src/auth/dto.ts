import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail() email: string;
  @Matches(/^[a-zA-Z0-9_]{3,20}$/, { message: 'username must be 3-20 letters, numbers or underscores' }) username: string;
  @IsString() @MinLength(8) @MaxLength(100) password: string;
  @IsOptional() @IsString() @MaxLength(60) name?: string;
}

export class LoginDto {
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MinLength(3) username?: string;
  @IsString() @MinLength(8) password: string;
}
