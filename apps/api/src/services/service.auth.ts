import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type { LoginBody, RegisterBody, UserDto } from "../dtos/dto.auth.js";
import { AppError, UnauthorizedError } from "../errors/error.app.js";
import * as sessionRepo from "../repos/repo.session.js";
import * as userRepo from "../repos/repo.user.js";
import { hashToken, newRefreshToken, REFRESH_SECONDS, signAccess } from "./service.token.js";

const ROUNDS = process.env.NODE_ENV === "test" ? 4 : 12;
// Compared when the email is unknown, so that both failures take about the same time.
const DUMMY_HASH = bcrypt.hashSync("no-such-user", ROUNDS);

export interface Login {
  user: UserDto;
  accessToken: string;
  refreshToken: string;
}

const toDto = (u: { id: string; name: string; email: string; role: string }): UserDto => ({ id: u.id, name: u.name, email: u.email, role: u.role });

async function startSession(user: UserDto, familyId: string = randomUUID(), expiresAt?: Date): Promise<Login> {
  const refreshToken = newRefreshToken();
  await sessionRepo.create({
    token_hash: hashToken(refreshToken),
    family_id: familyId,
    user_id: user.id,
    expires_at: expiresAt ?? new Date(Date.now() + REFRESH_SECONDS * 1000),
  });
  return { user, accessToken: signAccess(user.id), refreshToken };
}

export async function register(body: RegisterBody): Promise<Login> {
  const taken = new AppError(409, "EMAIL_TAKEN", "An account with this email already exists.");
  if (await userRepo.findByEmail(body.email)) throw taken;
  try {
    const user = await userRepo.create({ email: body.email, name: body.name, password_hash: await bcrypt.hash(body.password, ROUNDS) });
    return startSession(toDto(user));
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") throw taken; // two sign-ups at the same moment
    throw error;
  }
}

export async function login(body: LoginBody): Promise<Login> {
  const user = await userRepo.findByEmail(body.email);
  const right = await bcrypt.compare(body.password, user?.password_hash ?? DUMMY_HASH);
  // one message for both: which emails have accounts is not told
  if (!user?.password_hash || !right) throw new UnauthorizedError("BAD_CREDENTIALS", "The email or password is not right.");
  return startSession(toDto(user));
}

// A refresh token works once. A second use means a copy exists, so every token of that login is cancelled.
export async function refresh(token: string): Promise<Login> {
  const gone = new UnauthorizedError("NOT_LOGGED_IN", "Please log in again.");
  const hash = hashToken(token);
  const session = await sessionRepo.find(hash);
  if (!session) throw gone;
  if (!(await sessionRepo.consume(hash, new Date()))) {
    if (session.used_at) await sessionRepo.revokeFamily(session.family_id);
    throw gone;
  }
  const user = await userRepo.findById(session.user_id);
  if (!user) throw gone;
  return startSession(toDto(user), session.family_id, session.expires_at); // using it never extends the login
}

export async function logout(token: string | undefined): Promise<void> {
  const session = token ? await sessionRepo.find(hashToken(token)) : null;
  if (session) await sessionRepo.revokeFamily(session.family_id);
}

export async function me(userId: string): Promise<UserDto> {
  const user = await userRepo.findById(userId);
  if (!user) throw new UnauthorizedError("NOT_LOGGED_IN", "Please log in.");
  return toDto(user);
}
