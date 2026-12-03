/*
 * MeteoArchidona · Componente «Texto del presentador»
 *
 * El tiempo del día contado como en la tele. Lo redacta la IA en la API
 * solo a partir de la predicción de AEMET y de nuestra estación. Si no
 * hay texto del día, el componente no ocupa sitio.
 *
 *     <div data-componente="prediccion-presentador"></div>
 *
 *     import {montarPresentador} from "/js/prediccion/presentador.js?v=20261201-horizontal2";
 *     montarPresentador(hueco);
 *
 * Lee GET /prediccion/{municipio}/texto (hoy solo existe el de Archidona).
 *
 * Lectura en voz (José, 29-11-2026): si la API trae «audio» (el MP3 del
 * texto, grabado con Piper en el VPS), junto al título sale el altavoz de
 * js/componentes/lectura-voz.js. Sin audio, no sale.
 *
 * Vídeo (José, 29-11-2026): si la API trae «video», el bloque enseña la
 * cabecera con el altavoz (para quien quiera solo oírlo), el vídeo y el
 * texto plegado bajo «Leer el texto». Sin vídeo, el texto se ve como
 * siempre. No se repinta si el texto no ha cambiado, para no cortar el
 * vídeo o la lectura a quien los está viendo u oyendo.
 */

import {
    PREDICCION_CADA_MS,
    crear, prepararRaiz, municipioDe, pedir, horaDe, cadaRato
} from "./comun.js?v=20261104-componentes1";
import {crearBotonVoz, urlAudioApi} from "../componentes/lectura-voz.js?v=20261201-horizontal2";
import {crearVideoPresentador} from "../componentes/video-presentador.js?v=20261201-horizontal2";


export function montarPresentador(raiz) {
    const municipio = municipioDe(raiz);

    prepararRaiz(raiz, "pred-tarjeta", "pred-presentador");
    raiz.setAttribute("aria-label", "El tiempo hoy, contado por MeteoArchidona");
    raiz.hidden = true;

    cadaRato(async () => {
        try {
            pintar(raiz, await pedir(`/prediccion/${encodeURIComponent(municipio)}/texto`));
        } catch (error) {
            // Sin texto (o sin API) el bloque simplemente no aparece.
            pintar(raiz, null);
        }
    }, PREDICCION_CADA_MS);
}


function pintar(raiz, datos) {
    const valido = datos && typeof datos.texto === "string" && datos.texto.trim();
    const firma = valido ? [datos.generado, datos.audio || "", datos.video || ""].join("|") : "";

    // Mismo texto, mismo audio y mismo vídeo: no se toca nada.
    if (firma && firma === raiz.dataset.firma) return;
    raiz.dataset.firma = firma;

    raiz.textContent = "";

    if (!valido) {
        raiz.hidden = true;
        return;
    }

    const titulo = crear("h2", "pred-hoy-titulo", "El tiempo hoy, contado por MeteoArchidona");

    if (typeof datos.audio === "string" && datos.audio) {
        const fila = crear("div", "lectura-voz-titulo");
        fila.append(titulo, crearBotonVoz(urlAudioApi(datos.audio), "Escuchar el tiempo de hoy"));
        raiz.append(fila);
    } else {
        raiz.append(titulo);
    }

    const video = crearVideoPresentador(datos);
    let destinoTexto = raiz;

    if (video) {
        raiz.append(video);
        const plegado = crear("details", "presentador-leer");
        plegado.append(crear("summary", null, "Leer el texto"));
        raiz.append(plegado);
        destinoTexto = plegado;
    }

    for (const parrafo of datos.texto.split(/\n\s*\n/)) {
        if (parrafo.trim()) {
            destinoTexto.append(crear("p", "pred-presentador-texto", parrafo.trim()));
        }
    }

    const hora = horaDe(datos.generado);
    const estacion = datos.estacion ? ` y de nuestra estación ${datos.estacion}` : "";

    raiz.append(crear("p", "pred-presentador-nota",
        "Texto redactado automáticamente" + (hora ? ` a las ${hora}` : "") +
        ` a partir de la predicción de AEMET${estacion}` +
        (video ? "; voz y vídeo también automáticos." : ".")));

    raiz.hidden = false;
}


/* Fin de fichero: js/prediccion/presentador.js */
