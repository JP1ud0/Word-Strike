
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Credenciales del proyecto
const SUPABASE_URL = "https://ncmjhrvnmlcouuigvqjn.supabase.co";
const SUPABASE_KEY = "sb_publishable_3R1DqoIQSEJ_paF5dCcPNw_trC9ulHn";

// Crear cliente
export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// =====================================
// AVISAR AL ABANDONAR LA SALA
// =====================================

export function notifyLeaveRoom(roomId, playerId, playerToken) {
    return fetch(`${SUPABASE_URL}/rest/v1/rpc/leave_room`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "apikey": SUPABASE_KEY,
            "Authorization": `Bearer ${SUPABASE_KEY}`
        },
        body: JSON.stringify({
            p_room_id: roomId,
            p_player_id: playerId,
            p_token: playerToken
        }),
        keepalive: true
    });
}