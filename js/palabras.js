// Con esta clase detectamos si dos palabras son equivalentes, por ejemplo "perro" y "perros".

const ARTICULOS = new Set([
    "el", "la", "los", "las",
    "un", "una", "unos", "unas"
]);

// Esta funcion detecta si dos palabras son equivalentes transformando ambas a minúsculas, quitando acentos y signos de puntuación.
export function normalizarTexto(texto) {
    return String(texto ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/n\u0303/g, "\u00f1")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[-_/]+/g, " ")
        .replace(/[^a-z0-9\u00f1\s]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

// Dividimos en palabras el texto y quitamos el artículo inicial para que "el perro" y "perro" sean equivalentes.

function tokenizar(texto) {
    let tokens = normalizarTexto(texto).split(" ").filter(Boolean);

    if (tokens.length > 1 && ARTICULOS.has(tokens[0])) {
        tokens = tokens.slice(1);
    }

    return tokens;
}

// Intentamos comprobar si dos palabras son equivalentes en plural/singular. Por ejemplo, "perro" y "perros" son equivalentes.

function formasPosibles(token) {
    const formas = new Set([token]);

    // Las palabras muy cortas las dejamos tal cual, palabras con 2 letras no creo que tengan plural la verdad, y con 3 letras es muy raro.
    if (token.length <= 3) return formas;

    if (token.endsWith("ces")) {
        formas.add(token.slice(0, -3) + "z");   // peces -> pez
    }

    if (token.endsWith("es")) {
        formas.add(token.slice(0, -2));         // flores -> flor
    }

    if (token.endsWith("s")) {
        formas.add(token.slice(0, -1));         // perros -> perro
    }

    return formas;
}

function tokensEquivalentes(a, b) {
    if (a === b) return true;

    const formasA = formasPosibles(a);

    for (const forma of formasPosibles(b)) {
        if (formasA.has(forma)) return true;
    }

    return false;
}

export function palabrasEquivalentes(a, b) {
    const tokensA = tokenizar(a);
    const tokensB = tokenizar(b);

    // Textos vacíos (o solo emojis) nunca cuentan como repetidos.
    if (tokensA.length === 0 || tokensB.length === 0) return false;
    if (tokensA.length !== tokensB.length) return false;

    return tokensA.every((token, i) => tokensEquivalentes(token, tokensB[i]));
}

// Recibe player_id, content y devuelve un Set con los player_id con la palabra repetida.
// Por ejemplo, si el jugador 1 y el jugador 2 han escrito "perro" y "perros", devolverá Set {1, 2}.
export function encontrarRepetidas(palabras) {
    const repetidas = new Set();

    for (let i = 0; i < palabras.length; i++) {
        for (let j = i + 1; j < palabras.length; j++) {
            if (palabrasEquivalentes(palabras[i].content, palabras[j].content)) {
                repetidas.add(palabras[i].player_id);
                repetidas.add(palabras[j].player_id);
            }
        }
    }

    return repetidas;
}