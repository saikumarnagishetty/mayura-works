/*
 * Logins, sessions and one-time links. Only scrambled copies are stored: a copy of the
 * database does not contain a password, a usable session or a usable link.
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Driver } from "./client.ts";

export type LinkType = "invite" | "recovery";
export type Viewer = { id: string; email: string; full_name: string; phone: string; role: "founder" | "team" | "client" };

export const SESSION_DAYS = 30;
const later = (hours: number) => new Date(Date.now() + hours * 36e5).toISOString();
const now = () => new Date().toISOString();
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(32).toString("base64url");

const hashPassword = (p: string) => { const salt = randomBytes(16); return `${salt.toString("hex")}:${scryptSync(p, salt, 32).toString("hex")}`; };
const nobody = `${"00".repeat(16)}:${"00".repeat(32)}`;
function matches(p: string, stored: string | null | undefined) {
  // an unknown address takes as long as a wrong password, so neither gives the other away
  const [salt, hash] = (stored || nobody).split(":");
  return timingSafeEqual(scryptSync(p, Buffer.from(salt, "hex"), 32), Buffer.from(hash, "hex")) && Boolean(stored);
}

async function openSession(db: Driver, userId: string) {
  const token = secret();
  await db.batch([
    { sql: "delete from sessions where expires_at < ?", params: [now()] },
    { sql: "insert into sessions (token_hash, user_id, expires_at) values (?, ?, ?)", params: [sha(token), userId, later(SESSION_DAYS * 24)] },
  ]);
  return token;
}

/** A session token, or null when the email and password do not match. */
export async function signIn(db: Driver, email: string, password: string) {
  const [row] = await db.all({ sql: "select p.id, l.password_hash from profiles p join logins l on l.user_id = p.id where p.email = ?", params: [email.toLowerCase()] });
  if (!matches(password, row?.password_hash as string | undefined)) return null;
  return openSession(db, row.id as string);
}

export async function viewerOf(db: Driver, token: string): Promise<Viewer | null> {
  const [row] = await db.all({ sql: "select p.id, p.email, p.full_name, p.phone, p.role from sessions s join profiles p on p.id = s.user_id where s.token_hash = ? and s.expires_at > ?", params: [sha(token), now()] });
  return (row as Viewer | undefined) ?? null;
}

export async function signOut(db: Driver, token: string) {
  await db.all({ sql: "delete from sessions where token_hash = ?", params: [sha(token)] });
}

/**
 * A private link that works once, for a day. With a name, someone new gets a login first:
 * always as a client with access to nothing. Without one, an unknown address gives null.
 */
export async function makeLink(db: Driver, email: string, name?: string) {
  const address = email.toLowerCase(), token = secret();
  const find = async () => (await db.all({ sql: "select p.id, l.password_hash from profiles p left join logins l on l.user_id = p.id where p.email = ?", params: [address] }))[0];
  let row = await find();
  if (!row) {
    if (name === undefined) return null;
    const id = crypto.randomUUID();
    await db.batch([
      { sql: "insert into profiles (id, email, full_name) values (?, ?, ?)", params: [id, address, name.slice(0, 120)] },
      { sql: "insert into logins (user_id) values (?)", params: [id] },
    ]);
    row = await find();
  }
  const type: LinkType = row.password_hash ? "recovery" : "invite";
  await db.batch([
    { sql: "delete from login_links where user_id = ? or expires_at < ?", params: [row.id as string, now()] },
    { sql: "insert into login_links (token_hash, user_id, type, expires_at) values (?, ?, ?, ?)", params: [sha(token), row.id as string, type, later(24)] },
  ]);
  return { user: row.id as string, type, path: `/auth/confirm?token_hash=${token}&type=${type}` };
}

/** Uses up a link and signs its owner in. */
export async function openLink(db: Driver, token: string) {
  const [row] = await db.all({ sql: "delete from login_links where token_hash = ? returning user_id, expires_at", params: [sha(token)] });
  return row && (row.expires_at as string) > now() ? openSession(db, row.user_id as string) : null;
}

/** Saves a new password and signs every other device out. */
export async function setPassword(db: Driver, userId: string, password: string, keep: string) {
  await db.batch([
    { sql: "insert into logins (user_id, password_hash) values (?, ?) on conflict (user_id) do update set password_hash = excluded.password_hash", params: [userId, hashPassword(password)] },
    { sql: "delete from sessions where user_id = ? and token_hash <> ?", params: [userId, sha(keep)] },
    { sql: "delete from login_links where user_id = ?", params: [userId] },
  ]);
}
