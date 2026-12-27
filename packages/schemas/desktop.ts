import { z } from "zod";
import { item } from "./index.ts";
import { navigation } from "./collections.ts";
const id = z.uuid();
export const identity = z
  .string()
  .trim()
  .normalize("NFC")
  .min(1)
  .max(254)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u);
const version = z.strictObject({
  id,
  tip: id,
  past: z.array(id),
  value: item.nullable(),
});
const workspace = z.strictObject({
  name: identity,
  rows: z
    .array(version)
    .refine((rows) => new Set(rows.map((r) => r.tip)).size === rows.length)
    .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length),
  layout: navigation.nullable(),
  preferences: z.partialRecord(
    z.enum([
      "theme",
      "density",
      "size",
      "accent",
      "lockMinutes",
      "layout",
      "interval",
    ]),
    z.string().max(180),
  ),
});
// The first offline release stored the profile label under "email".
export const dataSchema = z.preprocess((value) => {
  if (!value || typeof value !== "object" || !("email" in value)) return value;
  const { email, ...rest } = value;
  return { ...rest, name: email };
}, workspace);
export type Data = z.infer<typeof dataSchema>;
export type Version = z.infer<typeof version>;
