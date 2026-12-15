
import { supabase } from "./supabase.js";

// =====================================
// ELEMENTOS HTML
// =====================================

const roomCode = document.getElementById("room-code");
const copyButton = document.getElementById("copy-code-btn");

const playersList = document.getElementById("players-list");
const playerCount = document.getElementById("player-count");
const roomStatus = document.getElementById("room-status");

const errorMessage = document.getElementById("error-message");
const roomMessage = document.getElementById("room-message");


// =====================================
// DATOS DE LA SESIÓN
// =====================================

const roomId = sessionStorage.getItem("room_id");
const playerId = sessionStorage.getItem("player_id");
const playerToken = sessionStorage.getItem("player_token");
const savedRoomCode = sessionStorage.getItem("room_code");


// =====================================
// COMPROBAR SESIÓN
// =====================================

if (!roomId || !playerId || !playerToken || !savedRoomCode) {

    window.location.href = "../index.html";

} else {

    roomCode.textContent = savedRoomCode;

}


// =====================================
// CONSULTAR ESTADO DE LA SALA
// =====================================

async function getRoomState() {

    const { data, error } = await supabase.rpc(
        "get_room_state",
        {
            p_room_id: roomId,
            p_player_id: playerId,
            p_token: playerToken
        }
    );

    if (error) {
        throw error;
    }

    return data;
}


// =====================================
// ACTUALIZAR LISTA DE JUGADORES
// =====================================

function updatePlayersList(players) {

    playersList.innerHTML = "";

    playerCount.textContent = `(${players.length}/8)`;

    players.forEach(player => {

        const row = document.createElement("div");
        row.className = "player-row";

        const name = document.createElement("span");
        name.className = "player-name";
        name.textContent = player.name;

        const status = document.createElement("span");

        if (player.ready) {
            status.textContent = "Preparado";
            status.className = "player-ready";
        } else {
            status.textContent = "No preparado";
            status.className = "player-not-ready";
        }

        row.appendChild(name);
        row.appendChild(status);

        playersList.appendChild(row);

    });

}


// =====================================
// ACTUALIZAR ESTADO DE LA SALA
// =====================================

let isRefreshingRoom = false;

async function refreshRoom() {

    if (isRefreshingRoom) return;

    isRefreshingRoom = true;

    try {

        const data = await getRoomState();

        updatePlayersList(data.players);

        if (data.status === "waiting") {
            roomStatus.textContent = "Esperando a que comience la partida...";
        } else if (data.status === "playing") {
            roomStatus.textContent = "¡La partida ha comenzado!";
        } else if (data.status === "revealed") {
            roomStatus.textContent = "¡Palabras reveladas!";
        }

    } catch (error) {

        console.error("Error actualizando la sala:", error);

        errorMessage.textContent = "No se pudo actualizar la sala.";

    } finally {

        isRefreshingRoom = false;

    }

}


// =====================================
// ACTUALIZACIÓN AUTOMÁTICA
// =====================================

refreshRoom();

const roomRefreshInterval = setInterval(refreshRoom, 2000);


// =====================================
// COPIAR CÓDIGO
// =====================================

copyButton.addEventListener("click", async () => {

    try {

        await navigator.clipboard.writeText(savedRoomCode);

        roomMessage.textContent = "¡Código copiado!";

    } catch (error) {

        roomMessage.textContent = "No se pudo copiar el código.";

    }

});
