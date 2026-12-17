import { connection } from "next/server";
import TaskApp from "@/components/TaskApp";
import Readme from "@/components/Readme";
export default async function Page() {
  // Cada respuesta debe usar el nonce de su solicitud.
  await connection();
  return (
    <TaskApp>
      <Readme />
    </TaskApp>
  );
}
