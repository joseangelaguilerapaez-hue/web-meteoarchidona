/*
 * MeteoArchidona · Vídeo del presentador
 *
 * El retrato de José leyendo el texto de la predicción, en vídeo 16:9 (vertical
 * hasta el 01-12-2026; docs/presentador-video.md de la API). Decisiones de José del 29-11-2026:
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
 * - Botón de pantalla completa (José, 01-12-2026), como el resto de vídeos.
 *   Safari del iPhone no deja poner en pantalla completa un elemento
 *   (Fullscreen API), igual que en los visores (js/pantalla-simulada.js):
 *   ahí, y si la API dice existir pero no hace nada, el vídeo se saca a una
 *   capa propia que ocupa toda la ventana, con ✕ para volver. Se saca a
 *   <body> porque un antepasado con transform o backdrop-filter (las
 *   tarjetas de los dashboards) rompe position: fixed. En Android se gira a
 *   horizontal, como el resto de vídeos.
 * - El botón se esconde mientras suena, como los controles del reproductor
 *   (en 16:9 su esquina es la del panel de datos), y vuelve al tocar.
 * - Antes de empezar, la portada entera es el botón de reproducir, sin los
 *   controles encima: en 16:9 y en el móvil tapaban el avatar y el botón
 *   «Mira el vídeo» dibujados en ella. Al pulsar, salen los controles.
 */

import {asegurarHoja} from "./comun.js?v=20261104-componentes1";
import {alEmpezarLectura, pararLectura} from "./lectura-voz.js?v=20261201-horizontal1";


const HOJA = "/css/video-presentador.css?v=20261201-horizontal1";

const CADA_MS = 15 * 60 * 1000;

let coordinado = false;

const CLASE_SIMULADA = "video-presentador-simulada";

const CLASE_DOCUMENTO = "con-video-presentador-simulada";

const ESPERA_NATIVA_MS = 800;

const OCULTAR_BOTON_MS = 2500;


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


/* ==========================================================
   PANTALLA COMPLETA
   ========================================================== */

/* Solo Android lo permite; en el resto no hace nada. */
function girarHorizontal() {
    try {
        screen.orientation?.lock?.("landscape")?.catch(() => {});
    } catch (error) {
        // Sin Screen Orientation API.
    }
}


function liberarGiro() {
    try {
        screen.orientation?.unlock?.();
    } catch (error) {
        // Nada que liberar.
    }
}


function enPantallaNativa(marco) {
    return document.fullscreenElement === marco || document.webkitFullscreenElement === marco;
}


function nativaDisponible(marco) {
    const permitida = Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled);
    return permitida && Boolean(marco.requestFullscreen || marco.webkitRequestFullscreen);
}


function ponerEstadoBoton(marco) {
    const boton = marco.querySelector(".video-presentador-completa");
    if (!boton) return;
    const dentro = enPantallaNativa(marco) || marco.classList.contains(CLASE_SIMULADA);
    boton.textContent = dentro ? "✕" : "⛶";
    boton.setAttribute("aria-label", dentro ? "Salir de la pantalla completa" : "Ver el vídeo en pantalla completa");
    boton.title = dentro ? "Salir de la pantalla completa" : "Pantalla completa";
}


function alPulsarEscape(evento) {
    if (evento.key !== "Escape") return;
    const marco = document.querySelector(`.${CLASE_SIMULADA}`);
    if (marco) salirSimulada(marco);
}


function entrarSimulada(marco) {
    if (marco.classList.contains(CLASE_SIMULADA)) return;
    // Un hueco del mismo tamaño guarda el sitio y la página no salta.
    const hueco = document.createElement("div");
    hueco.className = "video-presentador-hueco";
    hueco.style.height = `${marco.offsetHeight}px`;
    marco.before(hueco);
    marco._hueco = hueco;
    // append mueve el nodo en un paso: el vídeo no se para.
    document.body.append(marco);
    marco.classList.add(CLASE_SIMULADA);
    document.documentElement.classList.add(CLASE_DOCUMENTO);
    document.addEventListener("keydown", alPulsarEscape);
    ponerEstadoBoton(marco);
}


function salirSimulada(marco) {
    if (!marco.classList.contains(CLASE_SIMULADA)) return;
    marco.classList.remove(CLASE_SIMULADA);
    const hueco = marco._hueco;
    if (hueco && hueco.isConnected) {
        hueco.replaceWith(marco);
    } else {
        // La tarjeta ya no está (se repintó): fuera también el vídeo.
        marco.querySelector("video")?.pause();
        marco.remove();
    }
    marco._hueco = null;
    if (!document.querySelector(`.${CLASE_SIMULADA}`)) {
        document.documentElement.classList.remove(CLASE_DOCUMENTO);
        document.removeEventListener("keydown", alPulsarEscape);
    }
    ponerEstadoBoton(marco);
}


async function alternarPantallaCompleta(marco) {

    if (marco.classList.contains(CLASE_SIMULADA)) {
        salirSimulada(marco);
        return;
    }

    if (enPantallaNativa(marco)) {
        try {
            if (document.exitFullscreen) await document.exitFullscreen();
            else document.webkitExitFullscreen?.();
        } catch (error) {
            console.debug("No se pudo salir de la pantalla completa.", error);
        }
        return;
    }

    if (!nativaDisponible(marco)) {
        entrarSimulada(marco);
        return;
    }

    try {
        if (marco.requestFullscreen) {
            await Promise.race([
                marco.requestFullscreen(),
                new Promise((resolver) => window.setTimeout(resolver, ESPERA_NATIVA_MS)),
            ]);
        } else {
            marco.webkitRequestFullscreen();
        }
    } catch (error) {
        console.debug("No se pudo entrar en pantalla completa.", error);
    }

    if (!enPantallaNativa(marco)) {
        await new Promise((resolver) => window.setTimeout(resolver, 400));
    }

    // Algunos iPhone dicen tener la API y luego no hacen nada.
    if (enPantallaNativa(marco)) girarHorizontal();
    else entrarSimulada(marco);
}


function crearBotonPantallaCompleta(marco) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "video-presentador-completa";
    boton.addEventListener("click", (evento) => {
        evento.stopPropagation();
        alternarPantallaCompleta(marco);
    });
    const alCambiar = () => {
        if (!enPantallaNativa(marco)) liberarGiro();
        ponerEstadoBoton(marco);
    };
    marco.addEventListener("fullscreenchange", alCambiar);
    marco.addEventListener("webkitfullscreenchange", alCambiar);
    return boton;
}


/* La portada como botón de reproducir; al pulsarla, los controles de siempre. */
function crearInicio(marco, video) {
    const inicio = document.createElement("button");
    inicio.type = "button";
    inicio.className = "video-presentador-iniciar";
    inicio.setAttribute("aria-label", "Reproducir el vídeo");
    const empezar = () => {
        marco.classList.remove("sin-empezar");
        inicio.remove();
        video.controls = true;
    };
    inicio.addEventListener("click", () => {
        empezar();
        video.play().catch((error) => console.debug("No se pudo reproducir.", error));
    });
    // Si empieza por otro camino (teclado, el sistema), lo mismo.
    video.addEventListener("play", empezar, {once: true});
    marco.classList.add("sin-empezar");
    video.controls = false;
    return inicio;
}


/* Mientras suena, el botón se esconde a los pocos segundos y vuelve al tocar o mover. */
function esconderBotonAlReproducir(marco, video) {
    let espera = 0;
    const mostrar = () => {
        marco.classList.remove("boton-oculto");
        window.clearTimeout(espera);
        if (!video.paused && !video.ended) {
            espera = window.setTimeout(() => marco.classList.add("boton-oculto"), OCULTAR_BOTON_MS);
        }
    };
    video.addEventListener("play", mostrar);
    video.addEventListener("pause", mostrar);
    video.addEventListener("ended", mostrar);
    for (const evento of ["pointermove", "pointerdown", "touchstart", "focusin"]) {
        marco.addEventListener(evento, mostrar, {passive: true});
    }
}


/*
 * El reproductor 16:9 con su portada. datos: la respuesta de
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

    // El marco es lo que va a pantalla completa: el vídeo y su botón.
    const marco = document.createElement("div");
    marco.className = "video-presentador-marco";
    marco.append(video, crearInicio(marco, video), crearBotonPantallaCompleta(marco));
    esconderBotonAlReproducir(marco, video);
    ponerEstadoBoton(marco);

    figura.append(marco);

    if (esAdministrador()) {
        import("./compartir-video.js?v=20261201-horizontal1")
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
        if (raiz.querySelector(".video-presentador-hueco")) return;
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
