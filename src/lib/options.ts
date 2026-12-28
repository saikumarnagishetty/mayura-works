import "server-only";
import { userClient } from "./supabase/server";
import type { Id } from "./types";

export type Option = readonly [value: string, label: string];

/** Founders and team members, for "who is doing this" lists. */
export async function people(): Promise<Option[]> {
  const { data } = await (await userClient()).from("profiles").select("id,full_name,email").neq("role", "client").order("full_name");
  return (data ?? []).map((p) => [p.id as Id, p.full_name || p.email]);
}
export async function clientOptions(): Promise<Option[]> {
  const { data } = await (await userClient()).from("clients").select("id,name,business_name").order("name");
  return (data ?? []).map((c) => [c.id as Id, c.business_name ? `${c.business_name} (${c.name})` : c.name]);
}
export async function projectOptions(clientId?: string): Promise<(readonly [string, string, string])[]> {
  let q = (await userClient()).from("projects").select("id,name,client_id").order("created_at", { ascending: false });
  if (clientId) q = q.eq("client_id", clientId);
  const { data } = await q;
  return (data ?? []).map((p) => [p.id as Id, p.name as string, p.client_id as Id]);
}
export const nameIn = (list: readonly (readonly [string, string, ...string[]])[], id: string | null) => list.find(([v]) => v === id)?.[1] ?? "";
