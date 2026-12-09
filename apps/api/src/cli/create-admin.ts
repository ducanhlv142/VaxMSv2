// Creates the first admin account: node dist/cli/create-admin.js <email> "<full name>"
// The admin sets a password from the link mailed to them (printed in the log without SMTP).
import { NestFactory } from '@nestjs/core';
import { PasswordResetService } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';
import { normalizeEmail } from '../common/utils/email.js';
import { User } from '../entities/index.js';

const [rawEmail, fullName] = process.argv.slice(2);
if (!rawEmail || !fullName) {
  console.error('Usage: create-admin <email> "<full name>"');
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['error', 'warn', 'log'],
});
await app.init();
const users = app.get(DataSource).getRepository(User);
const email = normalizeEmail(rawEmail);
const existing = await users.findOneBy({ email });
if (existing) {
  await users.update(
    { id: existing.id },
    { role: 'admin', status: 'active', emailVerified: true },
  );
  console.log(`${email} is now an admin.`);
} else {
  await users.save(
    users.create({
      email,
      fullName,
      role: 'admin',
      status: 'active',
      emailVerified: true,
      passwordHash: null,
    }),
  );
  console.log(`Created admin ${email}.`);
}
app.get(PasswordResetService).request(email);
console.log('A link to set the password has been sent.');
await app.close();
