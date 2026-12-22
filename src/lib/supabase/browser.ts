import { createBrowserClient } from "@supabase/ssr";
import { supabaseKey, supabaseUrl } from "../env";

export const supabaseBrowser = () => createBrowserClient(supabaseUrl(), supabaseKey());
