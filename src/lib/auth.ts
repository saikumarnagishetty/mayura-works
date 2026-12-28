import "server-only";
import { redirect } from "next/navigation";
import { currentViewer } from "./db";
import type { Viewer } from "./db/logins";
import { hasDatabase } from "./env";

export type { Viewer };

/** The signed-in person, checked against the database (never trusted from the cookie alone). */
export const getViewer = async (): Promise<Viewer | null> => (hasDatabase ? currentViewer() : null);

/**
 * Every dashboard page and every action calls one of these. They decide what is shown;
 * lib/db/rules.ts separately decides what the database will hand over.
 */
export async function requireStaff() {
  const v = await getViewer();
  if (!v) redirect("/admin/login");
  if (v.role === "client") redirect("/client");
  return v;
}

export async function requireFounder() {
  const v = await requireStaff();
  if (v.role !== "founder") redirect("/admin");
  return v;
}

export async function requireClient() {
  const v = await getViewer();
  if (!v) redirect("/client/login");
  if (v.role !== "client") redirect("/admin");
  return v;
}
