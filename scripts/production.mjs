import { randomBytes } from "node:crypto";
import {
  mkdirSync,
  writeFileSync,
  chmodSync,
  readFileSync,
  statSync,
} from "node:fs";
import { isIPv4 } from "node:net";
import { fileURLToPath } from "node:url";

const directory = fileURLToPath(
  new URL("../.local/production", import.meta.url),
);
const [command, domain, bind = "127.0.0.1"] = process.argv.slice(2);
const token = () => randomBytes(32).toString("hex");
const write = (name, text) =>
  writeFileSync(directory + "/" + name, text + "\n", {
    flag: "wx",
    mode: 0o600,
  });
if (command === "init") {
  if (
    !domain ||
    domain.length > 253 ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain) ||
    !isIPv4(bind)
  )
    throw Error("Supply a lower-case DNS name and optional IPv4 bind address.");
  mkdirSync(fileURLToPath(new URL("../.local", import.meta.url)), {
    recursive: true,
    mode: 0o700,
  });
  mkdirSync(directory, { mode: 0o700 });
  const app = token();
  write("mongo_root", token());
  write("mongo_app", app);
  write("mongo_tools", 'password: "' + app + '"');
  write("invitation", token());
  // File bind mounts preserve mode across host and container UIDs.
  for (const name of ["mongo_root", "mongo_app", "mongo_tools", "invitation"])
    chmodSync(directory + "/" + name, 0o444);
  write(
    "settings",
    "NEXUS_DOMAIN=" +
      domain +
      "\nNEXUS_BIND=" +
      bind +
      "\nINVITATION_FILE=/run/secrets/invitation",
  );
  console.log(
    "Created .local/production. Protect this directory and back it up separately.",
  );
} else if (command === "close") {
  const path = directory + "/settings";
  const settings = readFileSync(path, "utf8");
  writeFileSync(
    path,
    settings.replace(/^INVITATION_FILE=.*$/m, "INVITATION_FILE="),
  );
  console.log("Recreate the API service to disable enrollment.");
} else if (command !== "check") throw Error("Use init, check or close.");
if (statSync(directory).mode & 0o077)
  throw Error("Owner-only directory required.");
for (const name of ["mongo_app", "mongo_root", "invitation"])
  if (
    !/^[a-f0-9]{64}$/.test(readFileSync(directory + "/" + name, "utf8").trim())
  )
    throw Error("Invalid secret file");
if (
  readFileSync(directory + "/mongo_tools", "utf8").trim() !==
  'password: "' + readFileSync(directory + "/mongo_app", "utf8").trim() + '"'
)
  throw Error("Mismatched tools secret");
