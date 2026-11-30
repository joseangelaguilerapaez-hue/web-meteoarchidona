/*
 * MeteoArchidona · Vídeo del presentador
 *
 * El retrato de José leyendo el texto de la predicción, en vídeo vertical
 * (docs/presentador-video.md de la API). Decisiones de José del 29-11-2026:
 * sale junto al texto del presentador en Predicción y como componente
 * propio para Actualidad, los dashboards y Mi web; los administradores
 * tienen un botón para compartirlo en Facebook.
 *
 *     import {crearVideoPresentador} from "/js/componentes/video-presentador.js?v=…";
 *     hueco.append(crearVideoPresentador(datos));   // datos de /prediccion/{m}/texto
 *
 *     <div data-componente="prediccion-video"></div>   (componente)
 *     import {montarVideoPresentador} from "/js/componentes/video-presentador.js?v=…";
 *
 * - No se descarga hasta que se pulsa: preload="none" y la portada.
 * - Al dar al play se para la lectura en voz alta, y al empezar una
 *   lectura se pausa el vídeo: nunca suenan los dos a la vez.
 * - La dirección lleva la versión del vídeo: el navegador puede guardarlo.
 */

import {asegurarHoja} from "./comun.js?v=20261104-componentes1";
import {alEmpezarLectura, pararLectura} from "./lectura-voz.js?v=20261130-quincena1";


const HOJA = "/css/video-presentador.css?v=20261130-quincena1";

const CADA_MS = 15 * 60 * 1000;

let coordinado = false;


/* Dirección completa de una ruta de la API («/prediccion/…/video/….mp4»). */
export function urlApi(ruta) {
    if (!ruta) return "";
    if (/^https?:\/\//.test(ruta)) return ruta;
    return `${window.API_BASE || "/api"}${ruta}`;
}


function coordinarConLaVoz() {
    if (coordinado) return;
    coordinado = true;
    alEmpezarLectura(() => {
        for (const video of document.querySelectorAll("video.video-presentador-video")) {
            if (!video.paused) video.pause();
        }
    });
}


function esAdministrador() {
    try {
        const token = sessionStorage.getItem("meteoarchidona_admin_token");
        const expira = Number(sessionStorage.getItem("meteoarchidona_admin_expira_en"));
        return Boolean(token) && Number.isFinite(expira) && expira > Date.now() / 1000;
    } catch (error) {
        return false;
    }
}


/*
 * El reproductor vertical con su portada. datos: la respuesta de
 * /prediccion/{municipio}/texto o de /prediccion-conjuntos/resumen (video,
 * portada, texto, generado). Devuelve null si no hay vídeo.
 *
 * opciones (30-11-2026, para la tendencia de 15 días): etiqueta (para el
 * lector de pantalla), atribucion y enlace (para el texto de Facebook).
 */
export function crearVideoPresentador(datos, opciones = {}) {
    if (!datos || typeof datos.video !== "string" || !datos.video) return null;

    asegurarHoja(HOJA);
    coordinarConLaVoz();

    const figura = document.createElement("figure");
    figura.className = "video-presentador";

    const video = document.createElement("video");
    video.className = "video-presentador-video";
    video.controls = true;
    video.preload = "none";
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.src = urlApi(datos.video);
    if (datos.portada) video.poster = urlApi(datos.portada);
    video.setAttribute("aria-label", opciones.etiqueta || "Vídeo: el tiempo de hoy contado por el presentador de MeteoArchidona");
    video.addEventListener("play", () => pararLectura());

    figura.append(video);

    if (esAdministrador()) {
        import("./compartir-video.js?v=20261130-quincena1")
            .then((modulo) => modulo.ponerBotonCompartirVideo(figura, datos, opciones))
            .catch((error) => console.warn("No se pudo cargar «Compartir en Facebook»:", error));
    }

    return figura;
}


/*
 * Componente «Vídeo del presentador»: solo el vídeo, con su título. Sin
 * vídeo, no ocupa sitio. Opción data-municipio (hoy solo archidona).
 */
export function montarVideoPresentador(raiz) {
    asegurarHoja(HOJA);
    const municipio = (raiz.dataset.municipio || "archidona").toLowerCase();
    raiz.classList.add("video-presentador-componente");
    raiz.hidden = true;

    let firma = "";

    async function cargar() {
        let datos = null;
        try {
            const respuesta = await fetch(urlApi(`/prediccion/${encodeURIComponent(municipio)}/texto`), {cache: "no-store"});
            if (respuesta.ok) datos = await respuesta.json();
        } catch (error) {
            datos = null;
        }

        const nueva = datos && datos.video ? datos.video : "";
        if (nueva === firma) return;
        // No se repinta mientras se está viendo.
        const actual = raiz.querySelector("video");
        if (actual && !actual.paused) return;
        firma = nueva;

        raiz.textContent = "";
        const figura = crearVideoPresentador(datos);
        if (!figura) {
            raiz.hidden = true;
            return;
        }
        const titulo = document.createElement("h2");
        titulo.className = "video-presentador-titulo";
        titulo.textContent = "El tiempo hoy, en vídeo";
        raiz.append(titulo, figura);
        raiz.hidden = false;
    }

    cargar();
    window.setInterval(() => {
        if (!document.hidden && raiz.isConnected) cargar();
    }, CADA_MS);
}


/* Fin de fichero: js/componentes/video-presentador.js */
