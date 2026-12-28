import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { hasSupabase } from "./env";
import { userClient } from "./supabase/server";

export type Role = "founder" | "team" | "client";
export type Viewer = { id: string; email: string; full_name: string; phone: string; role: Role };

/** The signed-in person, checked with the auth server (never trusted from the cookie alone). */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  if (!hasSupabase) return null;
  const db = await userClient();
  const { data } = await db.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await db.from("profiles").select("id,email,full_name,phone,role").eq("id", data.user.id).maybeSingle();
  return profile as Viewer | null;
});

/**
 * Every dashboard page and every action calls one of these. They decide what is shown;
 * Row Level Security separately decides what the database will hand over.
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
