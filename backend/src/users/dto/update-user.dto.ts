import { IsOptional, IsString, Length } from 'class-validator';

// Only the name can be changed. Email and role are not editable here.
export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @Length(2, 60)
  name?: string;
}
