// Executed by mongosh only when the MongoDB volume is empty.
const password = require("fs")
  .readFileSync("/run/secrets/mongo_app", "utf8")
  .trim();
if (!/^[0-9a-f]{64}$/.test(password)) throw Error("Missing database secret");
db.getSiblingDB("nexus").createUser({
  user: "nexus",
  pwd: password,
  roles: [{ role: "readWrite", db: "nexus" }],
});
