import next from "next";
import { createServer } from "node:http";
const app = next({ dev: false });
await app.prepare();
const server = createServer(app.getRequestHandler());
server.listen(0, "127.0.0.1", () => process.send(server.address().port));
process.once("message", () => {
  server.close(async () => {
    await app.close();
    process.exit(0);
  });
  server.closeAllConnections();
});
