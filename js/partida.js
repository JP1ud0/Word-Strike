
import { supabase } from "./supabase.js";
import { encontrarRepetidas } from "./palabras.js";

// =====================================
// SESIÓN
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

// =====================================
// ELEMENTOS HTML
// =====================================

const scoreTable = document.getElementById("score-table");
const playersList = document.getElementById("players-list");
const themeName = document.getElementById("theme-name");
const gameStatus = document.getElementById("game-status");

const wordInput = document.getElementById("word-input");
const readyButton = document.getElementById("ready-btn");
const wordMessage = document.getElementById("word-message");
const wordTimer = document.getElementById("word-timer");

const revealedWords = document.getElementById("revealed-words");
const wordsList = document.getElementById("words-list");
const repeatNotice = document.getElementById("repeat-notice");

const votingSection = document.getElementById("voting-section");
const votingList = document.getElementById("voting-list");
const finishVotingButton = document.getElementById("finish-voting-btn");
const votingMessage = document.getElementById("voting-message");

const themeReel = document.getElementById("theme-reel");

const rerollButton = document.getElementById("reroll-theme-btn");
const rerollMessage = document.getElementById("reroll-message");

// =====================================
// ESTADO LOCAL
// =====================================

let miPalabraLista = false;
let enviandoPalabra = false

let temporizadorGuardado = null;
let guardadoEnCurso = false;
let ultimaPalabraGuardada = "";

let miVotacionTerminada = false;
let enviandoVoto = false;

let ultimaRonda = null;
let faseAnterior = null;

let intervaloTemporizador = null;
let finTemporizador = null;

let ultimaRondaConTema = null;
let ultimoTemaMostrado = null;
let ruletaTerminada = false;

let enviandoVotoTema = false;
let ultimaRondaConVotoTema = null;

let rondaAutoXProcesada = null;
let autoXEnCurso = false;
let intentosAutoX = 0;

// =====================================
// GUARDADO AUTOMÁTICO DE PALABRA
// =====================================

function programarGuardado() {
    clearTimeout(temporizadorGuardado);

    if (
        miPalabraLista ||
        wordInput.disabled ||
        enviandoPalabra
    ) return;

    temporizadorGuardado = setTimeout(async () => {
        const content = wordInput.value.trim();

        if (!content || content === ultimaPalabraGuardada) return;
        if (enviandoPalabra || guardadoEnCurso) return;

        guardadoEnCurso = true;

        try {
            const { error } = await supabase.rpc("submit_word", {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken,
                p_content: content
            });

            if (error) throw error;

            ultimaPalabraGuardada = content;

        } catch (error) {
            console.error("Error al guardar el borrador:", error);
        } finally {
            guardadoEnCurso = false;

            const palabraActual = wordInput.value.trim();

            if (
                !miPalabraLista &&
                !wordInput.disabled &&
                !enviandoPalabra &&
                palabraActual !== "" &&
                palabraActual !== ultimaPalabraGuardada
            ) {
                programarGuardado();
            }
        }
    }, 500);
}

wordInput.addEventListener("input", () => {
    programarGuardado();
});

// =====================================
// MARCADOR
// =====================================

function actualizarMarcador(players) {
    scoreTable.innerHTML = "";

    players.forEach(player => {
        const card = document.createElement("div");
        card.className = "score-player";

        const name = document.createElement("span");
        name.textContent = player.name;

        const repetitions = document.createElement("strong");
        repetitions.textContent = player.repetitions;

        card.appendChild(name);
        card.appendChild(repetitions);

        scoreTable.appendChild(card);
    });
}

// Guardamos el marcador en sessionStorage para mostrarlo en la pantalla final con un ranking de jugadores. Se guarda un array de objetos { id, name, repetitions }.
function guardarMarcador(players) {
    try {
        const marcador = players.map(player => ({
            id: player.id,
            name: player.name,
            repetitions: Number(player.repetitions) || 0
        }));

        sessionStorage.setItem("last_scores", JSON.stringify(marcador));
    } catch (error) {
        console.warn("No se pudo guardar el marcador:", error);
    }
}

// =====================================
// JUGADORES
// =====================================

function actualizarJugadores(players) {
    playersList.innerHTML = "";

    players.forEach(player => {
        const row = document.createElement("div");
        row.className = "player-row";

        const name = document.createElement("span");
        name.className = "player-name";
        name.textContent = player.name;

        const status = document.createElement("span");
        status.className = "player-status";

        if (!player.connected) {
            status.textContent = "Desconectado";
            status.classList.add("player-disconnected");
        } else if (!player.active_in_round) {
            status.textContent = "Fuera de la ronda";
            status.classList.add("player-disconnected");
        } else if (player.ready_to_write) {
            status.textContent = "Listo";
            status.classList.add("player-ready");
        } else {
            status.textContent = "Escribiendo";
            status.classList.add("player-writing");
        }

        row.appendChild(name);
        row.appendChild(status);
        playersList.appendChild(row);
    });
}

// =====================================
// X AUTOMÁTICA PARA PALABRAS REPETIDAS ENTRE JUGADORES
// =====================================

// Si mi palabra es igual a la de otro jugador (tildes, mayúsculas,
// plurales...), me marco la X yo mismo. Solo ocurre una vez por ronda:
// si se desmarca después, se respeta.
async function marcarXAutomatica(data, repetidas) {
    if (data.phase !== "voting") return;
    if (rondaAutoXProcesada === data.round_id || autoXEnCurso) return;

    const yo = data.players.find(player => player.id === playerId);
    const miPalabra = data.words.find(word => word.player_id === playerId);

    if (!yo || !yo.active_in_round || !miPalabra) return;
    if (!repetidas.has(playerId)) return;

    if (miPalabra.final_x || miPalabra.automatic_x || yo.ready_to_vote) {
        rondaAutoXProcesada = data.round_id;
        return;
    }

    autoXEnCurso = true;

    try {
        const { error } = await supabase.rpc("set_manual_x", {
            p_room_id: roomId,
            p_player_id: playerId,
            p_token: playerToken,
            p_enabled: true
        });

        if (error) throw error;

        rondaAutoXProcesada = data.round_id;
        intentosAutoX = 0;

        actualizarEstado();

    } catch (error) {
        console.error("Error al marcar la X automática:", error);

        intentosAutoX++;

        // Tras 3 intentos fallidos se deja de insistir en esta ronda.
        if (intentosAutoX >= 3) {
            rondaAutoXProcesada = data.round_id;
            intentosAutoX = 0;
        }

    } finally {
        autoXEnCurso = false;
    }
}

// =====================================
// PALABRAS Y PRIMERA X
// =====================================

function actualizarPalabras(data) {
    if (!["voting", "confirming", "completed"].includes(data.phase)) {
        revealedWords.classList.add("hidden");
        return;
    }

    revealedWords.classList.remove("hidden");
    wordsList.innerHTML = "";

    // Palabras repetidas: mismas letras salvo tildes, mayúsculas o plural.
    const repetidas = encontrarRepetidas(data.words);

    repeatNotice.classList.toggle("hidden", repetidas.size === 0);
    repeatNotice.textContent = data.phase === "voting"
        ? "Hay palabras repetidas (tildes, mayúsculas o plurales). Si es un error, desmarcarla."
        : "Hay palabras repetidas (tildes, mayúsculas o plurales).";

    marcarXAutomatica(data, repetidas);

    data.words.forEach(word => {
        const card = document.createElement("div");
        card.className = "word-card";

        if (repetidas.has(word.player_id)) {
            card.classList.add("word-card-repeated");
        }

        const playerName = document.createElement("strong");
        playerName.textContent = word.name;

        const content = document.createElement("p");
        content.textContent = word.content;

        const searchButton = document.createElement("button");
        searchButton.textContent = "🔍";
        searchButton.className = "word-search-btn";
        searchButton.title = "Buscar palabra en Google";

        searchButton.addEventListener("click", () => {
            const query = encodeURIComponent(word.content);

            window.open(
                `https://www.google.com/search?q=${query}`,
                "_blank",
                "noopener,noreferrer"
            );
        });

        const xContainer = document.createElement("label");
        xContainer.className = "word-x";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = word.final_x;

        const isMine = word.player_id === playerId;
        const canEdit = isMine &&
            data.phase === "voting" &&
            !word.automatic_x;

        checkbox.disabled = !canEdit;

        const xText = document.createElement("span");
        xText.textContent = "X";

        xContainer.appendChild(checkbox);
        xContainer.appendChild(xText);

        card.appendChild(playerName);

        if (repetidas.has(word.player_id)) {
            const badge = document.createElement("span");
            badge.className = "word-repeated-badge";
            badge.textContent = "Repetida";
            card.appendChild(badge);
        }

        const wordContainer = document.createElement("div");
        wordContainer.className = "word-content-container";

        wordContainer.appendChild(content);
        wordContainer.appendChild(searchButton);

        card.appendChild(wordContainer);
        card.appendChild(xContainer);

        wordsList.appendChild(card);

        if (canEdit) {
            checkbox.addEventListener("change", async () => {
                checkbox.disabled = true;

                try {
                    const { error } = await supabase.rpc(
                        "set_manual_x",
                        {
                            p_room_id: roomId,
                            p_player_id: playerId,
                            p_token: playerToken,
                            p_enabled: checkbox.checked
                        }
                    );

                    if (error) throw error;

                    await actualizarEstado();

                } catch (error) {
                    console.error("Error al modificar la X:", error);
                    checkbox.checked = word.final_x;
                    alert(error.message || "No se pudo modificar la X.");
                }
            });
        }
    });
}




// =====================================
// VOTACIÓN ENTRE JUGADORES
// =====================================

function actualizarVotacionTema(data) {
    const section = document.getElementById("reroll-section");

    if (data.phase !== "writing") {
        section.classList.add("hidden");
        return;
    }

    const yo = data.players.find(player => player.id === playerId);

    if (!yo || !yo.active_in_round) {
        section.classList.add("hidden");
        return;
    }

    section.classList.remove("hidden");

    const votos = Number(data.reroll_votes || 0);
    const necesarios = Number(data.reroll_required_votes || 0);
    const yaHeVotado = data.has_voted_reroll;

    rerollButton.disabled = yaHeVotado || enviandoVotoTema || !ruletaTerminada;

    rerollMessage.textContent = yaHeVotado
        ? `Has votado. Esperando a los demás jugadores (${votos}/${necesarios}).`
        : `Han votado ${votos} de ${necesarios} jugadores.`;

}

function actualizarVotacion(data) {
    if (data.phase !== "voting") {
        votingSection.classList.add("hidden");
        return;
    }

    votingSection.classList.remove("hidden");
    votingList.innerHTML = "";

    const yo = data.players.find(player => player.id === playerId);

    // Detectar una ronda nueva
    if (ultimaRonda !== data.round_id) {
        ultimaRonda = data.round_id;
        ultimaPalabraGuardada = "";
        wordInput.value = "";
        clearTimeout(temporizadorGuardado);
    }

    if (!yo || !yo.active_in_round) {
        votingMessage.textContent = "No participas en esta votación.";
        finishVotingButton.disabled = true;
        return;
    }

    miVotacionTerminada = yo.ready_to_vote;

    data.players
        .filter(player => player.active_in_round)
        .forEach(player => {
            const voteInfo = data.votes.find(
                vote => vote.target_id === player.id
            );

            const hasVoted = data.my_votes.includes(player.id);

            const row = document.createElement("div");
            row.className = "vote-row";

            const name = document.createElement("span");
            name.textContent = player.name;

            const label = document.createElement("label");

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = hasVoted;
            checkbox.disabled = miVotacionTerminada || player.id === playerId;

            const xText = document.createElement("span");
            xText.textContent = `X (${voteInfo?.votes ?? 0}/${voteInfo?.required_votes ?? 0})`;

            label.appendChild(checkbox);
            label.appendChild(xText);

            row.appendChild(name);
            row.appendChild(label);

            votingList.appendChild(row);

            checkbox.addEventListener("change", async () => {
                if (enviandoVoto || miVotacionTerminada) return;

                enviandoVoto = true;
                checkbox.disabled = true;

                try {
                    const { error } = await supabase.rpc(
                        "toggle_vote",
                        {
                            p_room_id: roomId,
                            p_player_id: playerId,
                            p_token: playerToken,
                            p_target_id: player.id
                        }
                    );

                    if (error) throw error;

                    await actualizarEstado();

                } catch (error) {
                    console.error("Error al votar:", error);
                    alert(error.message || "No se pudo registrar el voto.");
                    await actualizarEstado();
                } finally {
                    enviandoVoto = false;
                }
            });
        });

    finishVotingButton.disabled = miVotacionTerminada;

    votingMessage.textContent = miVotacionTerminada
        ? "Has terminado de votar. Esperando a los demás jugadores..."
        : "Puedes marcar o retirar tus X hasta terminar la votación.";
}


// =====================================
// TERMINAR VOTACIÓN
// =====================================


rerollButton.addEventListener("click", async () => {
    if (enviandoVotoTema || rerollButton.disabled) return;

    enviandoVotoTema = true;
    rerollButton.disabled = true;
    rerollMessage.textContent = "Registrando tu voto...";

    try {
        const { data, error } = await supabase.rpc(
            "vote_theme_reroll",
            {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken
            }
        );

        if (error) throw error;

        console.log("Voto para cambiar tema:", data);

        await actualizarEstado();

    } catch (error) {
        console.error("Error al votar el cambio de tema:", error);
        rerollMessage.textContent =
            error.message || "No se pudo registrar tu voto.";

        await actualizarEstado();

    } finally {
        enviandoVotoTema = false;
        await actualizarEstado();
    }
});


finishVotingButton.addEventListener("click", async () => {
    if (enviandoVoto || miVotacionTerminada) return;

    const confirmar = confirm(
        "¿Quieres terminar la votación? No podrás modificar tus votos después."
    );

    if (!confirmar) return;

    enviandoVoto = true;
    finishVotingButton.disabled = true;

    try {
        const { data, error } = await supabase.rpc(
            "finish_voting",
            {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken
            }
        );

        if (error) throw error;

        console.log("Votación terminada:", data);

        await actualizarEstado();

    } catch (error) {
        console.error("Error al terminar la votación:", error);
        votingMessage.textContent =
            error.message || "No se pudo terminar la votación.";
    } finally {
        enviandoVoto = false;
    }
});

// =====================================
// TEMA Y FASE
// =====================================


function actualizarTema(tema, data) {
    
    const timerBar = document.getElementById("timer-bar");
    themeReel.innerHTML = "";

    ruletaTerminada = false;
    rerollButton.disabled = true;
    rerollMessage.textContent = "Esperando a que termine la ruleta...";

    clearInterval(intervaloTemporizador);
    intervaloTemporizador = null;

    wordTimer.textContent = data.write_time_seconds;
    wordTimer.style.color = "#2ecc71";

    timerBar.style.width = "100%";
    timerBar.style.backgroundColor = "#2ecc71";

    const temasAnimacion = [
        "🐶 Animales",
        "🌍 Países",
        "🍕 Comida",
        "⚽ Deportes",
        "🎬 Películas",
        "👨‍🔧 Profesiones",
        "🏙️ Ciudades",

        "🐶 Animales",
        "🌍 Países",
        "🍕 Comida",
        "⚽ Deportes",
        "🎬 Películas",
        "👨‍🔧 Profesiones",
        "🏙️ Ciudades",

        "🐶 Animales",
        "🌍 Países",
        "🍕 Comida",
        "⚽ Deportes",
        "🎬 Películas",
        "👨‍🔧 Profesiones",
        "🏙️ Ciudades",

        `${tema}`
    ];

    temasAnimacion.forEach(nombre => {
        const item = document.createElement("div");
        item.className = "theme-item";
        item.textContent = nombre;
        themeReel.appendChild(item);
    });

    const roundCreatedAt = Date.parse(data.round_created_at);
    const serverNow = Date.parse(data.server_now);
    const writeTimeSeconds = Number(data.write_time_seconds);

    if (
        !Number.isFinite(roundCreatedAt) ||
        !Number.isFinite(serverNow) ||
        !Number.isFinite(writeTimeSeconds)
    ) {
        console.error("No se recibieron correctamente los datos del temporizador.");
        return;
    }

    // Mostrar el tiempo seleccionado mientras gira la ruleta.
    wordTimer.textContent = writeTimeSeconds;
    wordTimer.style.color = "#2ecc71";

    timerBar.style.width = "100%";
    timerBar.style.backgroundColor = "#2ecc71";

    // Calcular fechas límite usando la hora del servidor.
    const deadlineLocal = Date.now() +
        (roundCreatedAt + (7 + writeTimeSeconds) * 1000 - serverNow);

    const rouletteEndLocal = Date.now() +
        (roundCreatedAt + 7000 - serverNow);

    const animationDuration = Math.max(
        0,
        rouletteEndLocal - Date.now()
    );

    themeReel.style.transition = "none";
    themeReel.style.transform = "translateY(0)";

    requestAnimationFrame(() => {

        // Si los 7 segundos de ruleta ya han pasado,
        // mostrar directamente el tema definitivo.
        if (animationDuration <= 0) {
            themeReel.style.transform = `translateY(-${(temasAnimacion.length - 1) * 90}px)`;

            ruletaTerminada = true;
            actualizarVotacionTema(data);

            iniciarTemporizador(deadlineLocal, writeTimeSeconds);
            return;
        }

        themeReel.style.transition =
            `transform ${animationDuration}ms cubic-bezier(0.15, 0.8, 0.25, 1)`;

        themeReel.addEventListener("transitionend", () => {
            ruletaTerminada = true;
            iniciarTemporizador(deadlineLocal, writeTimeSeconds);
        }, { once: true });

        themeReel.style.transform =
            `translateY(-${(temasAnimacion.length - 1) * 90}px)`;
    });
}


// =====================================
// ACTUALIZAR MI ESTADO
// =====================================

function actualizarMiEstado(data) {
    if (data.phase !== "writing") {
        clearTimeout(temporizadorGuardado);
        clearInterval(intervaloTemporizador);
        intervaloTemporizador = null;

        wordInput.disabled = true;
        readyButton.disabled = true;
        readyButton.textContent = "Ronda cerrada";
        readyButton.classList.add("ready-closed");
        return;
    }

    const yo = data.players.find(player => player.id === playerId);

    if (!yo || !yo.active_in_round) {
        clearInterval(intervaloTemporizador);
        intervaloTemporizador = null;

        wordInput.disabled = true;
        readyButton.disabled = true;
        readyButton.textContent = "No participas";
        return;
    }

    // Detectar una ronda nueva
    if (ultimaRonda !== data.round_id) {
        ultimaRonda = data.round_id;

        ultimaPalabraGuardada = "";
        wordInput.value = "";
        clearTimeout(temporizadorGuardado);

    }

    const estabaLista = miPalabraLista;
    miPalabraLista = yo.ready_to_write;

    if (estabaLista && !miPalabraLista) {
        ultimaPalabraGuardada = "";
        wordInput.value = "";
    }

    wordInput.disabled = miPalabraLista;
    readyButton.disabled = false;
    readyButton.textContent = miPalabraLista ? "Editar palabra" : "Listo";
    readyButton.classList.toggle("ready-closed", miPalabraLista);

    wordMessage.textContent = miPalabraLista
        ? "Tu palabra está confirmada."
        : "";
}


function iniciarTemporizador(fechaLimite, duracionTotal) {
    clearInterval(intervaloTemporizador);

    finTemporizador = fechaLimite;

    function actualizarTemporizador() {
        const restanteMs = Math.max(
            0,
            finTemporizador - Date.now()
        );

        const restante = Math.ceil(restanteMs / 1000);

        const porcentaje = Math.min(
            100,
            (restanteMs / (duracionTotal * 1000)) * 100
        );

        let color;

        if (restante > duracionTotal / 2) {
            color = "#2ecc71";
        } else if (restante > duracionTotal / 4) {
            color = "#f39c12";
        } else {
            color = "#e74c3c";
        }

        wordTimer.textContent = restante;

        const timerBar = document.getElementById("timer-bar");

        timerBar.style.width = `${porcentaje}%`;
        timerBar.style.backgroundColor = color;

        wordTimer.style.color = color;

        if (restanteMs <= 0) {
            clearInterval(intervaloTemporizador);
            intervaloTemporizador = null;
        }
    }

    actualizarTemporizador();

    intervaloTemporizador = setInterval(
        actualizarTemporizador,
        250
    );
}


// =====================================
// CONSULTAR ESTADO
// =====================================

let consultandoEstado = false;

async function actualizarEstado() {
    if (consultandoEstado) return;

    consultandoEstado = true;

    try {
        const { data, error } = await supabase.rpc(
            "get_game_state",
            {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken
            }
        );

        if (error) {
            console.error("Error al consultar la partida:", error);
            return;
        }

if (!data) return;

        guardarMarcador(data.players);

        // Comprobar si la partida ha terminado
        const { data: roomData, error: roomError } = await supabase.rpc(
            "get_room_state",
            {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken
            }
        );

        if (roomError) {
            console.error("Error al consultar la sala:", roomError);
            return;
        }

        if (roomData.status === "finished") {
            window.location.href = "./sala.html";
            return;
        }

        actualizarMarcador(data.players);
        actualizarJugadores(data.players);

        const cambioTema =
            ultimoTemaMostrado !== null &&
            ultimoTemaMostrado !== data.theme;

        if (cambioTema) {
            miPalabraLista = false;
            ultimaPalabraGuardada = "";
            wordInput.value = "";
            wordMessage.textContent = "";
            clearTimeout(temporizadorGuardado);
        }

        if (
            ultimaRondaConTema !== data.round_id ||
            ultimoTemaMostrado !== data.theme
        ) {
            ultimaRondaConTema = data.round_id;
            ultimoTemaMostrado = data.theme;

            actualizarTema(data.theme || "Sin tema", data);
        }

        actualizarMiEstado(data);
        actualizarPalabras(data);
        actualizarVotacion(data);
        actualizarVotacionTema(data);

        // Bajar automáticamente cuando comienza la votación.
        if (faseAnterior === "writing" && data.phase === "voting") {
            setTimeout(() => {
                votingSection.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }, 200);
        }

        faseAnterior = data.phase;

    } catch (error) {
        console.error("Error inesperado:", error);
    } finally {
        consultandoEstado = false;
    }
}

// =====================================
// BOTÓN LISTO / EDITAR
// =====================================

readyButton.addEventListener("click", async () => {
    if (enviandoPalabra) return;

    enviandoPalabra = true;
    readyButton.disabled = true;

    try {
        if (!miPalabraLista) {
            clearTimeout(temporizadorGuardado);

            const content = wordInput.value.trim();

            if (!content) {
                wordMessage.textContent = "Escribe una palabra primero.";
                return;
            }

            // Esperar a que termine cualquier guardado automático
            while (guardadoEnCurso) {
                await new Promise(resolve => setTimeout(resolve, 50));
            }

            const { error: wordError } = await supabase.rpc(
                "submit_word",
                {
                    p_room_id: roomId,
                    p_player_id: playerId,
                    p_token: playerToken,
                    p_content: content
                }
            );

            if (wordError) throw wordError;

            ultimaPalabraGuardada = content;
        }

        const { data, error } = await supabase.rpc(
            "set_player_ready",
            {
                p_room_id: roomId,
                p_player_id: playerId,
                p_token: playerToken
            }
        );

        if (error) throw error;

        console.log("Estado de confirmación:", data);

        if (data.ready) {
            miPalabraLista = true;
            wordInput.disabled = true;
            readyButton.textContent = "Editar palabra";
            wordMessage.textContent = "Tu palabra está confirmada.";
        } else {
            miPalabraLista = false;
            wordInput.disabled = false;
            readyButton.textContent = "Listo";
            wordMessage.textContent = "Puedes modificar tu palabra.";
        }

        await actualizarEstado();

    } catch (error) {
        console.error("Error al confirmar palabra:", error);
        wordMessage.textContent =
            error.message || "No se pudo completar la operación.";
    } finally {
        enviandoPalabra = false;
        readyButton.disabled = false;
    }
});

// =====================================
// HEARTBEAT
// =====================================

if (roomId && playerId && playerToken) {
    actualizarEstado();
    setInterval(actualizarEstado, 2000);
}

console.log("Pantalla de partida iniciada");