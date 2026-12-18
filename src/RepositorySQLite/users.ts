import { database } from "@/Database/connection";
export function activeUser(username: string) {
  return database()
    .prepare(
      "SELECT id,passwordHash FROM Users WHERE username=? AND isActive=1 AND deletedAt IS NULL",
    )
    .get(username) as { id: number; passwordHash: string } | undefined;
}
