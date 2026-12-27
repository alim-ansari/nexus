import Dexie, { type Table } from "dexie";

// Dedicated origin and database for the local-only installed web edition.
export const installedWeb =
  typeof document !== "undefined" &&
  document
    .querySelector('meta[name="nexus-platform"]')
    ?.getAttribute("content") === "web";
const db = new Dexie("nexus-offline-v1");
db.version(1).stores({ files: "" });
const files: Table<string, string> = db.table("files");

export async function browserCommand(
  method: string,
  args: Record<string, unknown>,
) {
  const value = (field: string) => {
    const item = args[field];
    if (typeof item !== "string") throw Error("Invalid storage request.");
    return item;
  };
  switch (method) {
    case "profile":
      return (await files.get("profile")) ?? null;
    case "create_profile":
      await db.transaction("rw", files, async () => {
        await files.add(value("header"), "profile");
        await files.add(value("archive"), "vault");
        await files.add("1", "generation");
      });
      if (navigator.storage?.persist)
        void navigator.storage.persist().catch(() => false);
      return;
    case "load_profile":
      return db.transaction("r", files, async () => [
        Number(await files.get("generation")),
        await files.get("vault"),
      ]);
    case "save_profile":
      return db.transaction("rw", files, async () => {
        const generation = Number(await files.get("generation"));
        if (generation !== args.generation)
          throw Error(
            "Another window changed the workspace. Lock and reopen it.",
          );
        await files.put(value("archive"), "vault");
        await files.put(String(generation + 1), "generation");
      });
    case "rewrap_profile":
      return db.transaction("rw", files, async () => {
        if ((await files.get("profile")) !== args.expected)
          throw Error("Reopen your workspace before changing the password.");
        await files.put(value("header"), "profile");
      });
    case "backup_folder":
      return "browser storage. Export a copy before clearing site data.";
    case "snapshot": {
      const reason = value("reason"),
        prefix = "NEXUS-" + reason + "-";
      const name = prefix + Date.now() + ".nexus";
      await db.transaction("rw", files, async () => {
        await files.add(value("data"), name);
        if (["daily", "weekly"].includes(reason)) {
          const old = await files
            .where(":id")
            .startsWith(prefix)
            .reverse()
            .offset(14)
            .primaryKeys();
          await files.bulkDelete(old);
        }
      });
      return name;
    }
    case "snapshots":
      return files.where(":id").startsWith("NEXUS-").reverse().primaryKeys();
    case "snapshot_read": {
      const name = value("name");
      if (!/^NEXUS-[a-z]+-\d+\.nexus$/.test(name))
        throw Error("Invalid backup name.");
      return files.get(name);
    }
    default:
      throw Error("Unavailable on this device.");
  }
}
