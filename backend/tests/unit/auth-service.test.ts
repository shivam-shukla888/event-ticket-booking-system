import { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { EmailAlreadyExistsError, UnauthorizedError } from '../../src/domain/errors';
import { UserRecord, UserRepository } from '../../src/repositories/contracts';
import { AuthService } from '../../src/services/auth-service';

class InMemoryUserRepository implements UserRepository {
  private readonly items = new Map<string, UserRecord>();
  private seq = 1;

  async findByEmail(email: string): Promise<UserRecord | null> {
    for (const user of this.items.values()) {
      if (user.email === email) return user;
    }
    return null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.items.get(id) ?? null;
  }

  async create(data: Pick<UserRecord, 'name' | 'email' | 'passwordHash'>): Promise<UserRecord> {
    const record: UserRecord = {
      id: `user-${this.seq++}`,
      name: data.name,
      email: data.email,
      passwordHash: data.passwordHash,
      role: Role.USER,
    };
    this.items.set(record.id, record);
    return record;
  }
}

describe('AuthService', () => {
  const jwtSecret = 'unit-test-secret-that-is-at-least-32-chars';

  function setup() {
    const repo = new InMemoryUserRepository();
    const service = new AuthService(repo, { jwtSecret, jwtExpiresIn: '1d' });
    return { repo, service };
  }

  it('hashes a new user password, assigns USER role, and issues a valid JWT', async () => {
    const { repo, service } = setup();

    const result = await service.register({
      name: 'Alice',
      email: 'Alice@Example.com',
      password: 'password123',
    });

    expect(result.user).toEqual({
      id: 'user-1',
      name: 'Alice',
      email: 'alice@example.com',
      role: Role.USER,
    });
    expect(result.user).not.toHaveProperty('passwordHash');

    const stored = await repo.findByEmail('alice@example.com');
    expect(stored?.passwordHash).toBeDefined();
    expect(stored?.passwordHash).not.toBe('password123');
    expect(stored?.passwordHash.startsWith('$2')).toBe(true);

    const decoded = jwt.verify(result.token, jwtSecret) as jwt.JwtPayload;
    expect(decoded.sub).toBe('user-1');
    expect(decoded.role).toBe(Role.USER);
  });

  it('rejects registration with an existing email regardless of casing', async () => {
    const { service } = setup();
    await service.register({ name: 'Alice', email: 'alice@example.com', password: 'password123' });

    await expect(
      service.register({ name: 'Alice 2', email: 'ALICE@example.com', password: 'password123' }),
    ).rejects.toBeInstanceOf(EmailAlreadyExistsError);
  });

  it('rejects unknown email credentials on login', async () => {
    const { service } = setup();

    await expect(
      service.login({ email: 'missing@example.com', password: 'password123' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('rejects an incorrect password on login', async () => {
    const { service } = setup();
    await service.register({ name: 'Alice', email: 'alice@example.com', password: 'password123' });

    await expect(
      service.login({ email: 'alice@example.com', password: 'wrong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('issues a signed token for valid credentials', async () => {
    const { service } = setup();
    await service.register({ name: 'Alice', email: 'alice@example.com', password: 'password123' });

    const result = await service.login({ email: 'alice@example.com', password: 'password123' });

    expect(result.user.email).toBe('alice@example.com');
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(jwt.verify(result.token, jwtSecret)).toMatchObject({ sub: 'user-1', role: Role.USER });
  });
});
