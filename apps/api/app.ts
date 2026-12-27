import Fastify, { type FastifyRequest, type FastifyReply } from "fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { Server } from "socket.io";
import mongoose, { Schema } from "mongoose";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import {
  newSecret,
  validStep,
  sealFactor,
  readFactor,
  type Factor,
} from "./factor.ts";
import argon2 from "argon2";
import {
  registration,
  signIn,
  factorUpdate,
  verifyAccount,
  revokeSession,
  vaultUpdate,
  profileUpdate,
  passwordChange,
  op,
  query,
  type Operation,
  type Vault,
} from "../../packages/schemas/index.ts";

const Users = mongoose.model(
  "User",
  new Schema<{
    email: string;
    hash: string;
    vault: Vault;
    factor?: Factor;
    lastStep?: number;
    enrollment?: string;
  }>({
    email: { type: String, unique: true },
    hash: String,
    vault: Schema.Types.Mixed,
    factor: Schema.Types.Mixed,
    lastStep: Number,
    enrollment: { type: String, unique: true, sparse: true },
  }),
);
Users.schema.index({ "vault.id": 1 }, { unique: true });
const Sessions = mongoose.model(
  "Session",
  new Schema({
    browser: String,
    digest: { type: String, unique: true, required: true },
    owner: { type: String, required: true, index: true },
    expires: { type: Date, required: true, expires: 0 },
  }),
);
const log = new Schema({
  owner: String,
  cursor: Number,
  data: Schema.Types.Mixed,
});
log.index({ owner: 1, cursor: 1 }, { unique: true });
log.index({ owner: 1, "data.operation": 1 }, { unique: true });
log.index({ owner: 1, "data.id": 1, "data.revision": -1 }, { unique: true });
export const Changes = mongoose.model("Change", log);
const duplicate = (e: unknown) =>
  e instanceof mongoose.mongo.MongoServerError && e.code === 11000;
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const lifetime = 7 * 86400;
const hash = (password: string) =>
  argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

async function append(owner: string, data: Operation) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const replay = await Changes.findOne({
      owner,
      "data.operation": data.operation,
    }).lean();
    if (replay)
      return JSON.stringify(op.parse(replay.data)) === JSON.stringify(data)
        ? replay.cursor
        : null;
    const latest = await Changes.findOne({ owner, "data.id": data.id })
      .sort({ "data.revision": -1 })
      .lean();
    if ((latest?.data.revision ?? 0) + 1 !== data.revision) {
      if (latest?.data.operation === data.operation) continue;
      return null;
    }
    const cursor =
      ((await Changes.findOne({ owner }).sort({ cursor: -1 }).lean())?.cursor ??
        0) + 1;
    try {
      await Changes.create({ owner, cursor, data });
      return cursor;
    } catch (e) {
      if (!duplicate(e)) throw e;
    }
  }
  throw Error("Write contention");
}
export async function createApp(
  uri: string,
  origin: string,
  options: {
    invitation?: string;
    mongoPassword?: string;
  } = {},
) {
  if (new URL(origin).origin !== origin)
    throw Error("Expected a canonical origin");
  if (
    options.invitation !== undefined &&
    !/^[a-f0-9]{64}$/.test(options.invitation)
  )
    throw Error("Invalid enrollment configuration");
  const secure = origin.startsWith("https://");
  if (!secure && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
    throw Error("HTTPS required");
  await mongoose.connect(uri, {
    ...(options.mongoPassword
      ? { user: "nexus", pass: options.mongoPassword, authSource: "nexus" }
      : {}),
    serverSelectionTimeoutMS: 5000,
    writeConcern: { w: "majority", j: true },
  });
  await Promise.all([Users.init(), Sessions.init(), Changes.init()]);
  const app = Fastify({
    bodyLimit: 450000,
    requestTimeout: 30000,
    maxRequestsPerSocket: 1000,
  });
  await app.register(cookie);
  await app.register(helmet);
  await app.register(rateLimit, { global: false });
  const limited = {
    config: { rateLimit: { max: 12, timeWindow: "1 minute" } },
  };
  const name = secure ? "__Host-nexus" : "nexus";
  const io = new Server(app.server, {
    serveClient: false,
    transports: ["websocket"],
    allowRequest: (req, cb) => cb(null, req.headers.origin === origin),
  });
  async function session(token?: string) {
    return token
      ? Sessions.findOne({
          digest: digest(token),
          expires: { $gt: new Date() },
        }).lean()
      : null;
  }
  io.use(async (socket, next) => {
    try {
      const s = await session(
        app.parseCookie(socket.request.headers.cookie ?? "")[name],
      );
      if (!s) return next(Error("Unauthorized"));
      socket.data.owner = s.owner;
      socket.data.digest = s.digest;
      const expiry = setTimeout(
        () => socket.disconnect(true),
        s.expires.getTime() - Date.now(),
      );
      socket.on("disconnect", () => clearTimeout(expiry));
      next();
    } catch {
      next(Error("Unavailable"));
    }
  });
  io.on("connection", (socket) => {
    socket.join([socket.data.owner, socket.data.digest]);
  });
  app.addHook("onClose", async () => {
    io.close();
    await mongoose.disconnect();
  });
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    if (
      (req.method !== "GET" || req.headers.origin) &&
      req.headers.origin !== origin
    )
      return reply.code(403).send();
  });
  app.setErrorHandler((e: Error & { statusCode?: number }, _, reply) => {
    const status =
      e.name === "ZodError" ? 400 : duplicate(e) ? 409 : (e.statusCode ?? 500);
    reply.code(status).send({
      error: status >= 500 ? "Service unavailable" : "Request rejected",
    });
  });
  async function issue(
    reply: FastifyReply,
    user: { email: string; vault: Vault; __v: number },
  ) {
    const token = randomBytes(32).toString("hex");
    await Sessions.create({
      browser:
        /Firefox|Edg|Chrome|Safari/.exec(
          reply.request.headers["user-agent"] ?? "",
        )?.[0] ?? "Browser",
      digest: digest(token),
      owner: user.vault.id,
      expires: new Date(Date.now() + lifetime * 1000),
    });
    // A concurrent credential change may have revoked sessions during authentication.
    if (!(await Users.exists({ "vault.id": user.vault.id, __v: user.__v }))) {
      await Sessions.deleteOne({ owner: user.vault.id, digest: digest(token) });
      throw Object.assign(Error("Account changed"), { statusCode: 409 });
    }
    reply.setCookie(name, token, {
      secure,
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: lifetime,
    });
    return { email: user.email, vault: user.vault };
  }
  async function requireOwner(req: FastifyRequest) {
    const s = await session(req.cookies[name]);
    if (!s) throw Object.assign(Error("Sign in"), { statusCode: 401 });
    const expected = (req.query as { owner?: string }).owner;
    if (expected !== undefined && s.owner !== expected)
      throw Object.assign(Error("Account changed"), { statusCode: 403 });
    return s.owner;
  }
  app.get("/api/health", async (_, r) => {
    const connected =
      mongoose.connection.readyState === 1 &&
      (await mongoose.connection.db
        ?.command({ ping: 1 }, { timeoutMS: 2000 })
        .then(
          () => true,
          () => false,
        )) === true;
    return r.code(connected ? 200 : 503).send({ connected });
  });
  app.post("/api/register", limited, async (req, r) => {
    const { email, password, vault, invitation } = registration.parse(req.body);
    if (secure || options.invitation) {
      if (
        !options.invitation ||
        !invitation ||
        !timingSafeEqual(
          Buffer.from(digest(invitation)),
          Buffer.from(digest(options.invitation)),
        ) ||
        (await Users.exists({}))
      )
        return r.code(403).send();
    }
    const user = await Users.create({
      email,
      ...(options.invitation ? { enrollment: "owner" } : {}),
      hash: await hash(password),
      vault,
    });
    return issue(r, user);
  });
  async function checkedUser(owner: string, password: string, code?: string) {
    const user = await Users.findOne({ "vault.id": owner });
    if (!user || !(await argon2.verify(user.hash, password))) return null;
    if (user.factor) {
      if (!code) return null;
      const step = validStep(
        await readFactor(owner, password, user.factor),
        code,
      );
      if (step === null) return null;
      const accepted = await Users.updateOne(
        {
          _id: user._id,
          hash: user.hash,
          "factor.iv": user.factor.iv,
          lastStep: { $lt: step },
        },
        { $set: { lastStep: step } },
      );
      if (accepted.modifiedCount !== 1) return null;
    }
    return user;
  }
  async function resetSessions(owner: string) {
    await Sessions.deleteMany({ owner });
    io.in(owner).disconnectSockets();
  }
  app.get("/api/sessions", async (req) => {
    const owner = await requireOwner(req);
    const [user, active] = await Promise.all([
      Users.findOne({ "vault.id": owner }).lean(),
      Sessions.find({ owner, expires: { $gt: new Date() } })
        .sort({ expires: -1 })
        .lean(),
    ]);
    return {
      factor: !!user?.factor,
      sessions: active.map((s) => ({
        id: String(s._id),
        current: s.digest === digest(req.cookies[name]!),
        expires: s.expires.toISOString(),
        browser: s.browser ?? "Browser",
      })),
    };
  });
  app.post("/api/revoke", async (req, r) => {
    const owner = await requireOwner(req);
    const { id } = revokeSession.parse(req.body);
    if (id === "all") {
      await resetSessions(owner);
      r.clearCookie(name, { path: "/", secure });
    } else {
      const removed = await Sessions.findOneAndDelete({ _id: id, owner });
      if (!removed) return r.code(404).send();
      io.in(removed.digest).disconnectSockets();
    }
    return r.code(204).send();
  });
  app.post("/api/factor-secret", limited, async (req) => {
    await requireOwner(req);
    return { secret: newSecret() };
  });
  app.post("/api/factor", limited, async (req, r) => {
    const owner = await requireOwner(req);
    const { password, code, secret } = factorUpdate.parse(req.body);
    const user = await checkedUser(owner, password, code);
    if (!user || !!secret === !!user.factor) return r.code(403).send();
    const step = secret ? validStep(secret, code) : null;
    if (secret && step === null) return r.code(403).send();
    const updated = await Users.updateOne(
      {
        _id: user.id,
        __v: user.__v,
        hash: user.hash,
        factor: { $exists: !secret },
      },
      secret
        ? {
            $inc: { __v: 1 },
            $set: {
              factor: await sealFactor(owner, password, secret),
              lastStep: step,
            },
          }
        : { $inc: { __v: 1 }, $unset: { factor: 1, lastStep: 1 } },
    );
    if (!updated.modifiedCount) return r.code(409).send();
    await resetSessions(owner);
    return issue(r, {
      email: user.email,
      vault: user.vault,
      __v: user.__v + 1,
    });
  });
  app.post("/api/vault", limited, async (req, r) => {
    const owner = await requireOwner(req);
    const { password, code, vault, previous } = vaultUpdate.parse(req.body);
    const user = await checkedUser(owner, password, code);
    if (
      !user ||
      vault.id !== owner ||
      user.vault.recovery.ciphertext !== vault.recovery.ciphertext ||
      user.vault.recovery.nonce !== vault.recovery.nonce
    )
      return r.code(403).send();
    const updated = await Users.updateOne(
      { _id: user.id, __v: user.__v, hash: user.hash, "vault.salt": previous },
      { $inc: { __v: 1 }, $set: { vault } },
    );
    if (!updated.modifiedCount) return r.code(409).send();
    await resetSessions(owner);
    return issue(r, { email: user.email, vault, __v: user.__v + 1 });
  });
  app.post("/api/profile", limited, async (req, r) => {
    const owner = await requireOwner(req);
    const { password, code, email } = profileUpdate.parse(req.body);
    const user = await checkedUser(owner, password, code);
    if (!user) return r.code(403).send();
    const updated = await Users.updateOne(
      { _id: user.id, __v: user.__v, hash: user.hash, email: user.email },
      { $inc: { __v: 1 }, $set: { email } },
    );
    if (!updated.modifiedCount) return r.code(409).send();
    await resetSessions(owner);
    return issue(r, { email, vault: user.vault, __v: user.__v + 1 });
  });
  app.post("/api/delete-account", limited, async (req, r) => {
    const owner = await requireOwner(req);
    const { password, code } = verifyAccount.parse(req.body);
    const user = await checkedUser(owner, password, code);
    if (!user) return r.code(403).send();
    const deleted = await Users.deleteOne({
      _id: user.id,
      __v: user.__v,
      hash: user.hash,
    });
    if (!deleted.deletedCount) return r.code(409).send();
    await resetSessions(owner);
    await Changes.deleteMany({ owner });
    return r.clearCookie(name, { path: "/", secure }).code(204).send();
  });
  app.post("/api/login", limited, async (req, r) => {
    const { email, password, code } = signIn.parse(req.body);
    const candidate = await Users.findOne({ email }).lean();
    const user =
      candidate && (await checkedUser(candidate.vault.id, password, code));
    if (!user || user.email !== email) return r.code(401).send();
    return issue(r, user);
  });
  app.post("/api/logout", async (req, r) => {
    const id = digest(req.cookies[name] ?? "");
    await Sessions.deleteOne({ digest: id });
    io.in(id).disconnectSockets();
    r.clearCookie(name, { path: "/", secure }).code(204).send();
  });
  app.post("/api/password", limited, async (req, r) => {
    const owner = await requireOwner(req);
    const { current, next, code } = passwordChange.parse(req.body);
    const user = await checkedUser(owner, current, code);
    if (!user) return r.code(403).send();
    const result = await Users.updateOne(
      { _id: user._id, __v: user.__v, hash: user.hash },
      {
        $inc: { __v: 1 },
        hash: await hash(next),
        ...(user.factor
          ? {
              factor: await sealFactor(
                owner,
                next,
                await readFactor(owner, current, user.factor),
              ),
            }
          : {}),
      },
    );
    if (!result.modifiedCount) return r.code(409).send();
    await Sessions.deleteMany({ owner });
    io.in(owner).disconnectSockets();
    return issue(r, {
      email: user.email,
      vault: user.vault,
      __v: user.__v + 1,
    });
  });
  app.get("/api/:owner/changes", async (req, r) => {
    const owner = await requireOwner(req);
    if (owner !== (req.params as { owner: string }).owner)
      return r.code(403).send();
    const { after } = query.parse(req.query);
    const rows = await Changes.find({ owner, cursor: { $gt: after } })
      .sort({ cursor: 1 })
      .limit(25)
      .lean();
    return rows.map(({ data, cursor }) => ({ ...data, cursor }));
  });
  app.post("/api/:owner/changes", async (req, r) => {
    const owner = await requireOwner(req);
    if (owner !== (req.params as { owner: string }).owner)
      return r.code(403).send();
    const cursor = await append(owner, op.parse(req.body));
    if (!cursor) return r.code(409).send();
    io.to(owner).emit("changed");
    return { cursor };
  });
  return app;
}
