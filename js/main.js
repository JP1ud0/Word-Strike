
import { supabase } from "./supabase.js";

// =====================================
// ELEMENTOS HTML
// =====================================

const nameInput = document.getElementById("player-name");
const codeInput = document.getElementById("room-code-input");

const createButton = document.getElementById("create-room-btn");
const joinButton = document.getElementById("join-room-btn");

const menu = document.getElementById("menu");
const roomPanel = document.getElementById("room-panel");

const roomCode = document.getElementById("room-code");
const copyButton = document.getElementById("copy-code-btn");

const errorMessage = document.getElementById("error-message");
const roomMessage = document.getElementById("room-message");


// =====================================
// MOSTRAR SALA
// =====================================

function showRoom(data) {

    // Guardar identidad temporal del jugador
    sessionStorage.setItem("player_id", data.player_id);
    sessionStorage.setItem("player_token", data.token);
    sessionStorage.setItem("room_id", data.room_id);
    sessionStorage.setItem("room_code", data.code);

    // Mostrar código
    roomCode.textContent = data.code;

    // Cambiar pantalla
    menu.classList.add("hidden");
    roomPanel.classList.remove("hidden");
}


// =====================================
// CREAR SALA
// =====================================

createButton.addEventListener("click", async () => {

    const name = nameInput.value.trim();

    errorMessage.textContent = "";

    if (!name) {
        errorMessage.textContent = "Escribe tu nombre.";
        return;
    }

    createButton.disabled = true;
    createButton.textContent = "Creando sala...";

    try {

        const { data, error } = await supabase.rpc(
            "create_room",
            {
                p_name: name
            }
        );

        if (error) {
            throw error;
        }

        showRoom(data);

    } catch (error) {

        console.error("Error creando sala:", error);

        errorMessage.textContent =
            error.message || "No se pudo crear la sala.";

    } finally {

        createButton.disabled = false;
        createButton.textContent = "Crear sala";

    }

});


// =====================================
// UNIRSE A UNA SALA
// =====================================

joinButton.addEventListener("click", async () => {

    const name = nameInput.value.trim();
    const code = codeInput.value.trim().toUpperCase();

    errorMessage.textContent = "";

    if (!name) {
        errorMessage.textContent = "Escribe tu nombre.";
        return;
    }

    if (!code) {
        errorMessage.textContent = "Introduce el código de la sala.";
        return;
    }

    joinButton.disabled = true;
    joinButton.textContent = "Uniéndose...";

    try {

        const { data, error } = await supabase.rpc(
            "join_room",
            {
                p_code: code,
                p_name: name
            }
        );

        if (error) {
            throw error;
        }

        showRoom(data);

    } catch (error) {

        console.error("Error uniéndose a la sala:", error);

        errorMessage.textContent =
            error.message || "No se pudo entrar en la sala.";

    } finally {

        joinButton.disabled = false;
        joinButton.textContent = "Unirse a una sala";

    }

});


// =====================================
// COPIAR CÓDIGO
// =====================================

copyButton.addEventListener("click", async () => {

    const code = sessionStorage.getItem("room_code");

    try {

        await navigator.clipboard.writeText(code);

        roomMessage.textContent = "¡Código copiado!";

    } catch (error) {

        roomMessage.textContent = "No se pudo copiar el código.";

    }

});


console.log("Word Room iniciado");
