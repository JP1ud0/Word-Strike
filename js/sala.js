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

const startGameButton = document.getElementById("start-game-btn");
const restartGameButton = document.getElementById("restart-game-btn");

const maxRepetitionsInput = document.getElementById("max-repetitions");
const allowRepeatedThemesInput = document.getElementById("allow-repeated-themes");
const settingsMessage = document.getElementById("settings-message");
const writeTimeInput = document.getElementById("write-time");

const gameResult = document.getElementById("game-result");
const finalRanking = document.getElementById("final-ranking");
const rankingList = document.getElementById("ranking-list");

// =====================================
// DATOS DE LA SESIÓN
// =====================================

const roomId = sessionStorage.getItem("room_id");
const playerId = sessionStorage.getItem("player_id");
const playerToken = sessionStorage.getItem("player_token");
const savedRoomCode = sessionStorage.getItem("room_code");

// =====================================
// ESTADO LOCAL
// =====================================

let isHost = false;
let settingsLoaded = false;
let isSavingSettings = false;
let settingsSaveTimeout = null;

let confettiShown = false;

let marcadorFinal = null;
let marcadorIntentado = false;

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

    if (error) throw error;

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

        if (player.id === playerId && isHost) {
            name.textContent += " (Anfitrión)";
        }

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
// ACTUALIZAR CONFIGURACIÓN
// =====================================

function updateSettings(data) {
    isHost = data.host_player_id === playerId;
    startGameButton.classList.toggle("hidden", !isHost);

    // Los demás jugadores siempre reciben los valores del servidor.
    // El anfitrión conserva sus cambios locales mientras edita.
    if (!isHost || !settingsLoaded) {
        maxRepetitionsInput.value = data.max_repetitions;
        allowRepeatedThemesInput.checked = data.allow_repeated_themes;
        writeTimeInput.value = data.write_time_seconds;
        settingsLoaded = true;
    }

    maxRepetitionsInput.disabled = !isHost;
    allowRepeatedThemesInput.disabled = !isHost;
    writeTimeInput.disabled = !isHost;

    settingsMessage.textContent = isHost
        ? "Puedes configurar las reglas de la partida."
        : "Esperando la configuración del anfitrión.";
}

// =====================================
// RANKING FINAL
// =====================================

function esNumero(valor) {
    return valor !== null &&
        valor !== undefined &&
        valor !== "" &&
        Number.isFinite(Number(valor));
}

function normalizarMarcador(players) {
    return players.map(player => ({
        id: player.id,
        name: player.name,
        repetitions: Number(player.repetitions)
    }));
}

// Último marcador que guardó la pantalla de partida.
function leerMarcadorGuardado() {
    try {
        const guardado = JSON.parse(sessionStorage.getItem("last_scores"));

        if (
            Array.isArray(guardado) &&
            guardado.every(jugador => esNumero(jugador.repetitions))
        ) {
            return normalizarMarcador(guardado);
        }
    } catch (error) {
        console.warn("No se pudo leer el marcador guardado:", error);
    }

    return null;
}

// Intenta obtener el marcador definitivo una sola vez. Si el servidor
// ya no devuelve la partida, se usa el último marcador guardado.
async function cargarMarcadorFinal() {
    if (marcadorIntentado) return;
    marcadorIntentado = true;

    try {
        const { data, error } = await supabase.rpc(
            "get_game_state",
            {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken
            }
        );

        if (error || !data || !Array.isArray(data.players)) return;

        if (!data.players.every(player => esNumero(player.repetitions))) {
            return;
        }

        marcadorFinal = normalizarMarcador(data.players);

    } catch (error) {
        console.warn("No se pudo obtener el marcador final:", error);
    }
}

function construirRanking(data) {
    let origen;

    if (data.players.length > 0 &&
        data.players.every(player => esNumero(player.repetitions))) {
        origen = normalizarMarcador(data.players);
    } else if (marcadorFinal) {
        origen = marcadorFinal;
    } else {
        origen = leerMarcadorGuardado();
    }

    if (!origen || origen.length === 0) return null;

    const ganadorId = data.is_draw ? null : data.winner_player_id;

    const lista = origen.map(jugador => {
        const enSala = data.players.find(player => player.id === jugador.id);

        return {
            ...jugador,
            name: enSala?.name ?? jugador.name
        };
    });

    // El ganador va primero; el resto, de menos a más strikes.
    lista.sort((a, b) =>
        Number(b.id === ganadorId) - Number(a.id === ganadorId) ||
        a.repetitions - b.repetitions
    );

    lista.forEach((jugador, indice) => {
        const anterior = lista[indice - 1];

        const empata = anterior &&
            anterior.id !== ganadorId &&
            jugador.repetitions === anterior.repetitions;

        jugador.posicion = empata ? anterior.posicion : indice + 1;
    });

    return lista;
}

function mostrarRanking(data) {
    cargarMarcadorFinal();

    const ranking = construirRanking(data);

    if (!ranking) {
        finalRanking.classList.add("hidden");
        return;
    }

    const maxRepeticiones = Number(data.max_repetitions);
    const hayMaximo = Number.isFinite(maxRepeticiones) && maxRepeticiones > 0;
    const medallas = { 1: "🥶", 2: "🥈", 3: "🥉" };

    rankingList.innerHTML = "";

    ranking.forEach(jugador => {
        const fila = document.createElement("div");
        fila.className = "ranking-row";

        if (!data.is_draw && jugador.id === data.winner_player_id) {
            fila.classList.add("ranking-ganador");
        }

        const posicion = document.createElement("span");
        posicion.className = "ranking-posicion";
        posicion.textContent = medallas[jugador.posicion] ?? `${jugador.posicion}º`;

        const nombre = document.createElement("span");
        nombre.className = "ranking-nombre";
        nombre.textContent = jugador.name;

        if (jugador.id === playerId) {
            const yo = document.createElement("span");
            yo.className = "ranking-yo";
            yo.textContent = " (tú)";
            nombre.appendChild(yo);
        }

        const strikes = document.createElement("span");
        strikes.className = "ranking-strikes";
        strikes.textContent = hayMaximo
            ? `${jugador.repetitions} / ${maxRepeticiones} strikes`
            : `${jugador.repetitions} strikes`;

        fila.appendChild(posicion);
        fila.appendChild(nombre);
        fila.appendChild(strikes);

        rankingList.appendChild(fila);
    });

    finalRanking.classList.remove("hidden");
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
    
    if (data.status === "playing") {
        window.location.href = "./partida.html";
        return;
    }
    if (data.status === "finished") {
        isHost = data.host_player_id === playerId;
        console.log("Anfitrión:", isHost);
        console.log("Estado del número:", maxRepetitionsInput.disabled);
        console.log("Estado del checkbox:", allowRepeatedThemesInput.disabled);

        restartGameButton.classList.toggle("hidden", !isHost);

        updatePlayersList(data.players);

        startGameButton.classList.add("hidden");
        maxRepetitionsInput.disabled = !isHost;
        allowRepeatedThemesInput.disabled = !isHost;
        writeTimeInput.disabled = !isHost;

        gameResult.classList.remove("hidden");

        if (data.is_draw) {
            gameResult.textContent = "¡La partida ha terminado en empate!";
        } else if (data.winner_player_id) {
            const winner = data.players.find(
                player => player.id === data.winner_player_id
            );

            gameResult.textContent = winner
                ? `¡${winner.name} ha ganado la partida!`
                : "¡La partida ha terminado!";

            if (winner && !confettiShown) {
                confettiShown = true;

                confetti({
                    particleCount: 150,
                    spread: 100,
                    origin: { y: 0.6 }
                });
            }
        } else {
            gameResult.textContent = "La partida ha terminado sin ganador.";
        }

        roomStatus.textContent = "Partida finalizada.";
        mostrarRanking(data);
        return;
    }

        updateSettings(data);
        updatePlayersList(data.players);

        if (data.status === "waiting") {
            roomStatus.textContent = "Esperando a que comience la partida...";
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

// =====================================
// GUARDAR CONFIGURACIÓN AUTOMÁTICAMENTE
// =====================================

async function saveRoomSettings() {
    if (!isHost || isSavingSettings) return false;

    const maxRepetitions = Number(maxRepetitionsInput.value);
    const allowRepeatedThemes = allowRepeatedThemesInput.checked;
    const writeTimeSeconds = Number(writeTimeInput.value);

    if (
        !Number.isInteger(maxRepetitions) ||
        maxRepetitions < 1 ||
        maxRepetitions > 100
    ) {
        settingsMessage.textContent =
            "El límite debe estar entre 1 y 100.";
        return false;
    }

    isSavingSettings = true;

    try {
        const { error } = await supabase.rpc(
            "update_room_settings",
            {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken,
                p_max_repetitions: maxRepetitions,
                p_allow_repeated_themes: allowRepeatedThemes,
                p_write_time_seconds: writeTimeSeconds
            }
        );

        if (error) throw error;

        settingsMessage.textContent = "Configuración actualizada.";
        return true;

    } catch (error) {
        console.error("Error guardando configuración:", error);

        settingsMessage.textContent =
            error.message || "No se pudo guardar la configuración.";

        return false;

    } finally {
        isSavingSettings = false;
    }
}

function scheduleSettingsSave() {
    if (!isHost) return;

    clearTimeout(settingsSaveTimeout);

    settingsSaveTimeout = setTimeout(async () => {
        await saveRoomSettings();
    }, 500);
}

maxRepetitionsInput.addEventListener(
    "input",
    scheduleSettingsSave
);

allowRepeatedThemesInput.addEventListener(
    "change",
    scheduleSettingsSave
);

writeTimeInput.addEventListener("change", scheduleSettingsSave);

// =====================================
// INICIAR PARTIDA
// =====================================

startGameButton.addEventListener("click", async () => {

    startGameButton.disabled = true;
    startGameButton.textContent = "Iniciando...";

    try {

        clearTimeout(settingsSaveTimeout);

        const settingsSaved = await saveRoomSettings();

        if (!settingsSaved) {
            throw new Error(
                "No se pudo guardar la configuración de la partida."
            );
        }

        const { data, error } = await supabase.rpc(
            "start_game",
            {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken
            }
        );

        if (error) throw error;

        console.log("Partida iniciada:", data);

        window.location.href = "./partida.html";

    } catch (error) {

        console.error("Error iniciando la partida:", error);

        roomMessage.textContent =
            error.message || "No se pudo iniciar la partida.";

        startGameButton.disabled = false;
        startGameButton.textContent = "Iniciar partida";

    }

});

console.log("Sala de espera iniciada");

// =====================================
// REINICIAR PARTIDA
// =====================================

restartGameButton.addEventListener("click", async () => {
    restartGameButton.disabled = true;
    restartGameButton.textContent = "Iniciando nueva partida...";

    try {
        const { data, error } = await supabase.rpc(
            "restart_game",
            {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken
            }
        );

        if (error) throw error;

        console.log("Nueva partida iniciada:", data);

        window.location.href = "./partida.html";

    } catch (error) {
        console.error("Error reiniciando la partida:", error);

        roomMessage.textContent =
            error.message || "No se pudo iniciar la nueva partida.";

        restartGameButton.disabled = false;
        restartGameButton.textContent = "Jugar otra vez";
    }
});