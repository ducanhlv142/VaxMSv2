import { Module } from '@nestjs/common';
import { AdminUsersController } from './admin-users.controller.js';
import { UsersService } from './users.service.js';

@Module({ controllers: [AdminUsersController], providers: [UsersService] })
export class UsersModule {}
