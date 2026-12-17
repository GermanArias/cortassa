import { connection } from "next/server";
import TaskApp from "@/components/TaskApp";
export default async function Page() {
  // Cada respuesta debe usar el nonce de su solicitud.
  await connection();
  return <TaskApp />;
}
