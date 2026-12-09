import { Policy } from '@nestjs/authorization';
import type { User } from '../../entities/index.js';

/** Role checks for routes: `@Can(AccessPolicy, 'admin')`. Record ownership is checked in services. */
@Policy()
export class AccessPolicy {
  admin(user: User | null): boolean {
    return user?.role === 'admin';
  }

  /** Front desk and warehouse staff, and admins. */
  staff(user: User | null): boolean {
    return user?.role === 'admin' || user?.role === 'staff';
  }

  /** Anyone who works at the center: staff, doctors, admins. */
  clinic(user: User | null): boolean {
    return (
      user?.role === 'admin' ||
      user?.role === 'staff' ||
      user?.role === 'doctor'
    );
  }
}
