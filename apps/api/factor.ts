import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { TOTP, Secret } from "otpauth";

export type Factor = { salt: string; iv: string; tag: string; box: string };
async function derive(password: string, salt: string) {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
    salt: Buffer.from(salt, "base64"),
    hashLength: 32,
    raw: true,
  });
}
export async function sealFactor(
  owner: string,
  password: string,
  secret: string,
): Promise<Factor> {
  const salt = randomBytes(16).toString("base64"),
    iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    await derive(password, salt),
    iv,
  );
  cipher.setAAD(Buffer.from(owner));
  const box = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return {
    salt,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    box: box.toString("base64"),
  };
}
export async function readFactor(owner: string, password: string, f: Factor) {
  const cipher = createDecipheriv(
    "aes-256-gcm",
    await derive(password, f.salt),
    Buffer.from(f.iv, "base64"),
  );
  cipher.setAAD(Buffer.from(owner));
  cipher.setAuthTag(Buffer.from(f.tag, "base64"));
  return Buffer.concat([
    cipher.update(Buffer.from(f.box, "base64")),
    cipher.final(),
  ]).toString("utf8");
}
export const newSecret = () => new Secret({ size: 20 }).base32;
export function validStep(
  secret: string,
  token: string,
  timestamp = Date.now(),
) {
  const offset = new TOTP({
    secret,
    period: 30,
    digits: 6,
    algorithm: "SHA1",
  }).validate({ token, timestamp, window: 1 });
  return offset === null ? null : Math.floor(timestamp / 30000) + offset;
}
