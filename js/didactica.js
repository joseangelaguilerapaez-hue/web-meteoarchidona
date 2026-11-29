/*
 * MeteoArchidona · Página Didáctica
 *
 * Decisiones de José del 29-11-2026: sección nueva «Didáctica» para
 * explicar el tiempo al público general y a los aficionados, organizada
 * en pestañas. La primera es el Glosario; más adelante vendrán
 * «Fenómenos explicados» y «Leer mapas» (capa sencilla y un desplegable
 * «Para aficionados»). Gama «Pizarra y tiza». Todo en componentes que se
 * pueden poner en los dashboards.
 *
 * Componentes (cada uno en su módulo, con su hoja
 * css/didactica-componentes.css):
 *
 *     data-componente="glosario"          → js/didactica/glosario.js
 *     data-componente="glosario-termino"  → js/didactica/termino.js
 *     data-componente="glosario-del-dia"  → js/didactica/del-dia.js
 *
 * Pestañas: un botón con data-pestana y su panel. La pestaña abierta queda
 * en la dirección (/didactica#fenomenos); el glosario es la de por
 * defecto. ?termino=clave abre un término del glosario.
 *
 * Detalle de datos en docs/didactica.md de api-meteoarchidona.
 */

import {montarGlosario} from "./didactica/glosario.js?v=20261129-glosario1";
import {montarTerminoGlosario} from "./didactica/termino.js?v=20261129-glosario1";
import {montarTerminoDelDia} from "./didactica/del-dia.js?v=20261129-glosario1";


export const COMPONENTES_DIDACTICA = {
    "glosario": montarGlosario,
    "glosario-termino": montarTerminoGlosario,
    "glosario-del-dia": montarTerminoDelDia
};

const PESTANA_POR_DEFECTO = "glosario";


function montar(hueco) {
    const montarComponente = COMPONENTES_DIDACTICA[hueco.dataset.componente];
    if (!montarComponente) return;

    try {
        const promesa = montarComponente(hueco);
        if (promesa && promesa.catch) {
            promesa.catch(error => console.error(`Didáctica: falló ${hueco.dataset.componente}`, error));
        }
    } catch (error) {
        console.error(`Didáctica: no se pudo montar ${hueco.dataset.componente}`, error);
    }
}


/* ------------------------------------------------------------
   Pestañas
   ------------------------------------------------------------ */

const pestanas = [...document.querySelectorAll(".did-pestana[data-pestana]")];


function abrir(nombre, {foco = false, apuntar = true} = {}) {
    const elegida = pestanas.find((pestana) => pestana.dataset.pestana === nombre && !pestana.hidden)
        || pestanas.find((pestana) => pestana.dataset.pestana === PESTANA_POR_DEFECTO);
    if (!elegida) return;

    for (const pestana of pestanas) {
        const activa = pestana === elegida;
        const panel = document.getElementById(pestana.getAttribute("aria-controls"));
        pestana.setAttribute("aria-selected", String(activa));
        pestana.tabIndex = activa ? 0 : -1;
        pestana.classList.toggle("activa", activa);
        if (panel) panel.hidden = !activa;
    }

    if (foco) elegida.focus();

    if (apuntar) {
        const hash = elegida.dataset.pestana === PESTANA_POR_DEFECTO ? "" : `#${elegida.dataset.pestana}`;
        if (window.location.hash !== hash) {
            history.replaceState(history.state, "", `${window.location.pathname}${window.location.search}${hash}`);
        }
    }
}


for (const pestana of pestanas) {
    pestana.addEventListener("click", () => abrir(pestana.dataset.pestana));

    pestana.addEventListener("keydown", (evento) => {
        const visibles = pestanas.filter((p) => !p.hidden);
        const indice = visibles.indexOf(pestana);
        let destino = null;
        if (evento.key === "ArrowRight") destino = visibles[(indice + 1) % visibles.length];
        if (evento.key === "ArrowLeft") destino = visibles[(indice - 1 + visibles.length) % visibles.length];
        if (evento.key === "Home") destino = visibles[0];
        if (evento.key === "End") destino = visibles[visibles.length - 1];
        if (destino) {
            evento.preventDefault();
            abrir(destino.dataset.pestana, {foco: true});
        }
    });
}


function arrancar() {
    const conTermino = new URLSearchParams(window.location.search).has("termino");
    abrir(conTermino ? PESTANA_POR_DEFECTO : window.location.hash.slice(1), {apuntar: false});

    for (const hueco of document.querySelectorAll("[data-componente]")) {
        montar(hueco);
    }
}


arrancar();


/* Fin de fichero: js/didactica.js */
