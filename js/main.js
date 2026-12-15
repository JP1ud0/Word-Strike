
import { supabase } from "./supabase.js";

// Elementos HTML
const nameInput = document.getElementById("player-name");
const createButton = document.getElementById("create-room-btn");

const menu = document.getElementById("menu");
const roomPanel = document.getElementById("room-panel");

const roomCode = document.getElementById("room-code");
const copyButton = document.getElementById("copy-code-btn");

const errorMessage = document.getElementById("error-message");

// Crear sala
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

        // Guardar identidad temporal del jugador
        sessionStorage.setItem("player_id", data.player_id);
        sessionStorage.setItem("player_token", data.token);
        sessionStorage.setItem("room_id", data.room_id);
        sessionStorage.setItem("room_code", data.code);

        // Mostrar sala
        roomCode.textContent = data.code;

        menu.classList.add("hidden");
        roomPanel.classList.remove("hidden");

    } catch (error) {

        console.error("Error creando sala:", error);

        errorMessage.textContent =
            error.message || "No se pudo crear la sala.";

    } finally {

        createButton.disabled = false;
        createButton.textContent = "Crear sala";

    }

});

// Copiar código
copyButton.addEventListener("click", async () => {

    const code = sessionStorage.getItem("room_code");

    try {
        await navigator.clipboard.writeText(code);
        document.getElementById("room-message").textContent =
            "¡Código copiado!";
    } catch (error) {
        document.getElementById("room-message").textContent =
            "No se pudo copiar el código.";
    }

});

console.log("Word Room iniciado");
