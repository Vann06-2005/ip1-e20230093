import { IsEmail, IsString, Length, MinLength } from 'class-validator';

// No role field: every new account is a MEMBER. A role sent in the
// body is removed by the ValidationPipe (whitelist).
export class RegisterDto {
  @IsString()
  @Length(2, 60)
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}
