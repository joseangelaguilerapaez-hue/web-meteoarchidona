/*
 * MeteoArchidona · Compartir en Facebook el vídeo del presentador
 *
 * Decisión de José del 29-11-2026, como el de los modelos numéricos
 * (js/compartir-modelos.js):
 *
 * - Solo para administradores (sesión de Administración abierta en esta
 *   pestaña).
 * - Facebook no deja que una web le escriba el texto: el texto se copia al
 *   portapapeles. En el móvil se abre el menú de compartir del teléfono con
 *   el vídeo ya puesto; se elige Facebook y se pega el texto. En el
 *   ordenador, se descarga el vídeo y el texto queda copiado.
 * - En dos pasos (Preparar y Compartir): el teléfono solo deja abrir el
 *   menú de compartir justo después de un toque, y bajar el vídeo lleva
 *   unos segundos.
 */

import {urlApi} from "./video-presentador.js?v=20261201-horizontal1";


function crear(etiqueta, clase, texto) {
    const nodo = document.createElement(etiqueta);
    if (clase) nodo.className = clase;
    if (texto !== undefined) nodo.textContent = texto;
    return nodo;
}


function textoPublicacion(datos, opciones = {}) {
    const texto = (datos.texto || "").trim();
    const titular = (datos.titular || "").trim();
    const atribucion = opciones.atribucion || "Predicción de AEMET. Texto, voz y vídeo automáticos de MeteoArchidona.";
    const enlace = opciones.enlace || "https://meteoarchidona.com/prediccion";
    return `${titular ? titular + "\n\n" : ""}${texto}\n\n${atribucion}\n${enlace}`;
}


function nombreFichero(datos) {
    const fecha = new Date(datos.generado || Date.now());
    const dos = (n) => String(n).padStart(2, "0");
    return `meteoarchidona-${fecha.getFullYear()}${dos(fecha.getMonth() + 1)}${dos(fecha.getDate())}-${dos(fecha.getHours())}${dos(fecha.getMinutes())}.mp4`;
}


function copiarTexto(texto) {
    if (navigator.clipboard?.writeText) {
        return navigator.clipboard.writeText(texto);
    }
    const area = crear("textarea");
    area.value = texto;
    area.style.cssText = "position:fixed;left:-9999px;top:0;";
    document.body.append(area);
    area.select();
    const bien = document.execCommand("copy");
    area.remove();
    return bien ? Promise.resolve() : Promise.reject(new Error("No se pudo copiar."));
}


function puedeCompartir(ficheros) {
    try {
        return Boolean(navigator.canShare && navigator.share && navigator.canShare({files: ficheros}));
    } catch (error) {
        return false;
    }
}


function descargar(fichero) {
    const enlace = crear("a");
    enlace.href = URL.createObjectURL(fichero);
    enlace.download = fichero.name;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(enlace.href), 10000);
}


export function ponerBotonCompartirVideo(contenedor, datos, opciones = {}) {
    contenedor.querySelector(".video-compartir")?.remove();

    const panel = crear("div", "video-compartir");
    const preparar = crear("button", "video-compartir-boton", "Compartir en Facebook");
    preparar.type = "button";
    const estado = crear("p", "video-compartir-estado");
    estado.setAttribute("role", "status");
    estado.setAttribute("aria-live", "polite");
    panel.append(preparar, estado);
    contenedor.append(panel);

    const texto = textoPublicacion(datos, opciones);

    preparar.addEventListener("click", async () => {
        preparar.disabled = true;
        panel.querySelector(".video-compartir-listo")?.remove();
        estado.textContent = "Preparando el vídeo…";

        let fichero;
        try {
            const respuesta = await fetch(urlApi(datos.video));
            if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
            fichero = new File([await respuesta.blob()], nombreFichero(datos), {type: "video/mp4"});
        } catch (error) {
            estado.textContent = `No se ha podido preparar el vídeo: ${error.message}`;
            preparar.disabled = false;
            return;
        }

        const movil = puedeCompartir([fichero]);
        const listo = crear("div", "video-compartir-listo");
        const compartir = crear("button", "video-compartir-boton video-compartir-principal",
            movil ? "Abrir Facebook con el vídeo" : "Descargar el vídeo y copiar el texto");
        compartir.type = "button";
        const copiar = crear("button", "video-compartir-boton", "Copiar solo el texto");
        copiar.type = "button";

        estado.textContent = movil
            ? "Listo. Pulsa el botón, elige Facebook y, en el texto de la publicación, mantén pulsado y «Pegar»."
            : "Listo. Pulsa el botón: se descarga el vídeo y el texto queda copiado para pegarlo en Facebook.";

        compartir.addEventListener("click", async () => {
            // Las dos cosas en el mismo toque: el teléfono solo deja abrir
            // el menú de compartir justo después de pulsar.
            const copiado = copiarTexto(texto).then(() => true, () => false);
            if (movil) {
                try {
                    await navigator.share({files: [fichero], text: texto, title: "MeteoArchidona"});
                    estado.textContent = (await copiado)
                        ? "Hecho. Si Facebook no puso el texto, pégalo: está copiado."
                        : "Hecho. El texto no se pudo copiar: usa «Copiar solo el texto».";
                } catch (error) {
                    if (error.name !== "AbortError") {
                        estado.textContent = `No se pudo abrir el menú de compartir: ${error.message}`;
                    }
                }
            } else {
                descargar(fichero);
                estado.textContent = (await copiado)
                    ? "Vídeo descargado y texto copiado. En Facebook, sube el vídeo y pega el texto."
                    : "Vídeo descargado. El texto no se pudo copiar: usa «Copiar solo el texto».";
            }
        });

        copiar.addEventListener("click", async () => {
            const bien = await copiarTexto(texto).then(() => true, () => false);
            estado.textContent = bien ? "Texto copiado." : "No se pudo copiar el texto.";
        });

        listo.append(compartir, copiar);
        panel.append(listo);
        preparar.textContent = "Volver a preparar";
        preparar.disabled = false;
    });
}


/* Fin de fichero: js/componentes/compartir-video.js */
