import { db } from "./repo.client.js";

export const create = (data: { token_hash: string; family_id: string; user_id: string; expires_at: Date }) => db.auth_session.create({ data });

export const find = (tokenHash: string) => db.auth_session.findUnique({ where: { token_hash: tokenHash } });

// Marks a token used, only if it is still good. Two requests with the same token: one gets true.
export async function consume(tokenHash: string, now: Date): Promise<boolean> {
  const result = await db.auth_session.updateMany({
    where: { token_hash: tokenHash, used_at: null, revoked_at: null, expires_at: { gt: now } },
    data: { used_at: now },
  });
  return result.count === 1;
}

export const revokeFamily = (familyId: string) =>
  db.auth_session.updateMany({ where: { family_id: familyId, revoked_at: null }, data: { revoked_at: new Date() } });
