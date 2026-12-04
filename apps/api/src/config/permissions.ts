// What each role may do. Code checks a permission, never a role name, so a role can change without touching routes.
export const PERMISSIONS = ["orders:read", "orders:fulfil", "orders:cancel", "returns:decide", "reviews:moderate", "catalog:write", "audit:read"] as const;
export type Permission = (typeof PERMISSIONS)[number];

const STAFF: readonly Permission[] = ["orders:read", "orders:fulfil", "reviews:moderate"];
const ROLES: Record<string, readonly Permission[]> = { CUSTOMER: [], STAFF, MANAGER: PERMISSIONS, ADMIN: PERMISSIONS };

export const permissionsOf = (role: string): readonly Permission[] => ROLES[role] ?? [];
