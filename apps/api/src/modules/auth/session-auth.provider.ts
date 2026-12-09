import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { User } from '../../entities/index.js';

/**
 * Authenticates browsers by their session cookie and loads the user on every
 * request, so a locked account or a role change takes effect at once.
 */
@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(AuthenticationRegistry) registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected async validate(session: SessionRecord): Promise<User | null> {
    return this.db
      .getRepository(User)
      .findOneBy({ id: session.userId, status: 'active' });
  }
}
