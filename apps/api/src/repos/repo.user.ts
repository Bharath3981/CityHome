import { db } from "./repo.client.js";

export const findByEmail = (email: string) => db.app_user.findUnique({ where: { email } });
export const findById = (id: string) => db.app_user.findUnique({ where: { id } });
export const create = (data: { email: string; name: string; password_hash: string }) => db.app_user.create({ data });
