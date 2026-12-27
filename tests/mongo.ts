import { randomUUID } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server-core";
export const mongo = () =>
  MongoMemoryServer.create({ binary: { version: "8.0.40" } });

export const authenticatedMongo = (password: string) =>
  MongoMemoryServer.create({
    binary: { version: "8.0.40" },
    auth: {
      enable: true,
      customRootPwd: randomUUID(),
      extraUsers: [
        {
          database: "nexus",
          createUser: "nexus",
          pwd: password,
          roles: [{ role: "readWrite", db: "nexus" }],
        },
      ],
    },
  });
