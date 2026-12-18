import { transaction } from "@/Database/connection";
export function activeUser(username: string) {
  return transaction(
    async (db) =>
      (await db.get(
        "SELECT id,passwordHash FROM Users WHERE username=? AND isActive=1 AND deletedAt IS NULL",
        username,
      )) as { id: number; passwordHash: string } | undefined,
    false,
  );
}
