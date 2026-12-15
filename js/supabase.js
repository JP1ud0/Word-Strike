
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Credenciales del proyecto
const SUPABASE_URL = "https://ncmjhrvnmlcouuigvqjn.supabase.co";
const SUPABASE_KEY = "sb_publishable_3R1DqoIQSEJ_paF5dCcPNw_trC9ulHn";

// Crear cliente
export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);
