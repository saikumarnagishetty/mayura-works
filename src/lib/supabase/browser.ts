"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabaseAnonKey, supabaseUrl } from "@/lib/env";

let client: ReturnType<typeof createBrowserClient> | null = null;

/** Used for direct file uploads, so large files do not pass through the web server. */
export const browserClient = () => (client ??= createBrowserClient(supabaseUrl, supabaseAnonKey));
