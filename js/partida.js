
import { supabase } from "./supabase.js";

// =====================================
// COMPROBAR SESIÓN
// =====================================

const roomId = sessionStorage.getItem("room_id");
const playerId = sessionStorage.getItem("player_id");
const playerToken = sessionStorage.getItem("player_token");
const roomCode = sessionStorage.getItem("room_code");

if (!roomId || !playerId || !playerToken || !roomCode) {

    window.location.href = "../index.html";

} else {

    document.getElementById("game-room-code").textContent =
        `Sala: ${roomCode}`;

}

console.log("Pantalla de partida iniciada");
