import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { EmailAlreadyExistsError, UnauthorizedError } from '../domain/errors';
import { UserRepository } from '../repositories/contracts';

export type AuthConfig = {
  jwtSecret: string;
  jwtExpiresIn: string;
};

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly config: AuthConfig,
  ) {}

  /**
   * Registers a new standard USER account after ensuring email uniqueness and hashing the password.
   * Role is intentionally fixed by the persistence layer to prevent self-assignment of ADMIN privileges.
   */
  async register(input: { name: string; email: string; password: string }) {
    const email = input.email.trim().toLowerCase();
    if (await this.users.findByEmail(email)) {
      throw new EmailAlreadyExistsError();
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await this.users.create({
      name: input.name.trim(),
      email,
      passwordHash,
    });

    return this.issue(user);
  }

  /**
   * Verifies email and password credentials against the stored bcrypt hash and issues a signed JWT.
   */
  async login(input: { email: string; password: string }) {
    const email = input.email.trim().toLowerCase();
    const user = await this.users.findByEmail(email);

    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new UnauthorizedError('Email or password is incorrect.');
    }

    return this.issue(user);
  }

  private issue(user: { id: string; name: string; email: string; role: string }) {
    const token = jwt.sign(
      { sub: user.id, role: user.role },
      this.config.jwtSecret,
      { expiresIn: this.config.jwtExpiresIn as jwt.SignOptions['expiresIn'] },
    );

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }
}
