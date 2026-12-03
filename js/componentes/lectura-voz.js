/*
 * MeteoArchidona · Componente «Lectura en voz»
 *
 * Botón de altavoz que lee en voz alta un texto ya grabado en MP3 por la
 * API (Piper en el VPS; docs/lectura-voz.md de la API). Al pulsarlo suena
 * y al pulsarlo otra vez se para. Decisión de José del 29-11-2026: sirve
 * para cualquier texto de la web, no solo para el presentador.
 *
 *     import {crearBotonVoz, urlAudioApi} from "/js/componentes/lectura-voz.js?v=…";
 *     titulo.append(crearBotonVoz(urlAudioApi(datos.audio), "Escuchar el tiempo de hoy"));
 *
 * - Una sola lectura suena a la vez en toda la página: pulsar otro botón
 *   para la anterior.
 * - Los botones se pueden volver a crear (un componente que se repinta
 *   cada rato): el nuevo botón de la misma dirección sale ya «sonando» si
 *   lo estaba, y pulsarlo la para.
 * - La dirección lleva la versión del audio, así que el navegador puede
 *   guardarlo sin miedo a que suene uno viejo.
 * - pararLectura() y alEmpezarLectura() coordinan la voz con otros
 *   reproductores de la página (el vídeo del presentador, 29-11-2026).
 */

import {asegurarHoja} from "./comun.js?v=20261104-componentes1";


const HOJA = "/css/lectura-voz.css?v=20261129-voz1";

const ATRIBUTO = "data-lectura-voz";

const ICONO = `
<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path class="lectura-voz-altavoz" d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
    <path class="lectura-voz-onda lectura-voz-onda-1" d="M15.2 9.2a4 4 0 0 1 0 5.6" />
    <path class="lectura-voz-onda lectura-voz-onda-2" d="M17.8 6.6a7.6 7.6 0 0 1 0 10.8" />
</svg>`;


/* Un único reproductor para toda la página. */
let reproductor = null;
let urlActual = "";
let estadoActual = "parado";   // parado · cargando · sonando · error


/* Dirección completa de una ruta de la API («/prediccion/…/audio/….mp3»). */
export function urlAudioApi(ruta) {
    if (!ruta) return "";
    if (/^https?:\/\//.test(ruta)) return ruta;
    return `${window.API_BASE || "/api"}${ruta}`;
}


function obtenerReproductor() {
    if (reproductor) return reproductor;

    reproductor = new Audio();
    reproductor.preload = "none";

    reproductor.addEventListener("playing", () => ponerEstado("sonando"));
    reproductor.addEventListener("waiting", () => ponerEstado("cargando"));
    reproductor.addEventListener("pause", () => {
        if (estadoActual !== "error") ponerEstado("parado");
    });
    reproductor.addEventListener("ended", () => ponerEstado("parado"));
    reproductor.addEventListener("error", () => {
        if (reproductor.getAttribute("src")) ponerEstado("error");
    });

    return reproductor;
}


/* Aviso para el resto de la página (el vídeo del presentador se pausa
 * cuando empieza una lectura). */
const EVENTO_LECTURA = "meteoarchidona:lectura-voz";


function ponerEstado(estado) {
    if (estado === "cargando" && estadoActual !== "cargando") {
        window.dispatchEvent(new CustomEvent(EVENTO_LECTURA, {detail: {url: urlActual}}));
    }
    estadoActual = estado;
    for (const boton of document.querySelectorAll(`[${ATRIBUTO}]`)) {
        pintarBoton(boton);
    }
}


function pintarBoton(boton) {
    const propio = boton.getAttribute(ATRIBUTO) === urlActual;
    const estado = propio ? estadoActual : "parado";
    const activo = estado === "sonando" || estado === "cargando";
    const etiqueta = boton.dataset.etiqueta || "Escuchar en voz alta";

    boton.dataset.estado = estado;
    boton.setAttribute("aria-pressed", activo ? "true" : "false");

    const texto = activo
        ? "Parar la lectura"
        : estado === "error" ? "No se ha podido reproducir. Pulsa para intentarlo de nuevo" : etiqueta;

    boton.setAttribute("aria-label", texto);
    boton.title = texto;
}


/* Para la lectura que esté sonando (p. ej., al dar al play de un vídeo). */
export function pararLectura() {
    if (!reproductor || estadoActual === "parado") return;
    parar();
    ponerEstado("parado");
}


export function alEmpezarLectura(funcion) {
    window.addEventListener(EVENTO_LECTURA, funcion);
}


function parar() {
    if (!reproductor) return;
    reproductor.pause();
    try {
        reproductor.currentTime = 0;
    } catch (error) {
        // Sin audio cargado no hay posición que reiniciar.
    }
}


async function alternar(url) {
    const audio = obtenerReproductor();
    const sonandoEste = url === urlActual
        && (estadoActual === "sonando" || estadoActual === "cargando");

    if (sonandoEste) {
        parar();
        ponerEstado("parado");
        return;
    }

    parar();

    if (url !== urlActual || estadoActual === "error") {
        urlActual = url;
        audio.src = url;
    }

    ponerEstado("cargando");

    try {
        await audio.play();
    } catch (error) {
        // Una parada a mitad de carga también rechaza play(): no es un fallo.
        if (error && error.name === "AbortError") return;
        ponerEstado("error");
    }
}


/*
 * Botón de altavoz para el MP3 de esa dirección. etiqueta: lo que dice el
 * lector de pantalla (y el globo) cuando está parado.
 */
export function crearBotonVoz(url, etiqueta = "Escuchar en voz alta") {
    asegurarHoja(HOJA);

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "lectura-voz";
    boton.setAttribute(ATRIBUTO, url);
    boton.dataset.etiqueta = etiqueta;
    boton.innerHTML = ICONO;
    boton.addEventListener("click", () => alternar(url));

    pintarBoton(boton);
    return boton;
}


/* Fin de fichero: js/componentes/lectura-voz.js */
