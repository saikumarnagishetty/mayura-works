import type { Metadata } from "next";
import { SignIn } from "@/components/dash/SignIn";

export const metadata: Metadata = { title: "Founder login" };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <SignIn side="/admin" next={typeof next === "string" ? next : undefined} />;
}
