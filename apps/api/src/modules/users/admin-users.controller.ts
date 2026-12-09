import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { uuidParam } from '../../common/schemas/pagination.js';
import type { User } from '../../entities/index.js';
import { AccessPolicy } from '../auth/access.policy.js';
import {
  createUserSchema,
  listUsersSchema,
  updateUserSchema,
  type CreateUserDto,
  type ListUsersQuery,
  type UpdateUserDto,
} from './users.schemas.js';
import { UsersService } from './users.service.js';

@Controller('admin/users')
export class AdminUsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Can(AccessPolicy, 'admin')
  @Get()
  list(@Query({ schema: listUsersSchema }) q: ListUsersQuery) {
    return this.users.list(q);
  }

  @Can(AccessPolicy, 'admin')
  @Post()
  create(
    @CurrentUser() actor: User,
    @Body({ schema: createUserSchema }) dto: CreateUserDto,
  ) {
    return this.users.create(actor.id, dto);
  }

  @Can(AccessPolicy, 'admin')
  @Patch(':id')
  update(
    @CurrentUser() actor: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateUserSchema }) dto: UpdateUserDto,
  ) {
    return this.users.update(actor.id, id, dto);
  }
}
