/*
 * MeteoArchidona · Componente «Término del glosario»
 *
 * La ficha de un solo término (definición, símbolo, inglés, imagen y
 * «Véase también»), para ponerla en otra sección, en una novedad o en un
 * dashboard (José, 29-11-2026; docs/didactica.md de la API).
 *
 *     <div data-componente="glosario-termino" data-termino="isobara"></div>
 *
 * Los enlaces llevan al término en la página Didáctica.
 *
 * API: GET /didactica/glosario/{clave}.
 */

import {pedir, aviso, prepararRaiz, crear, fichaTermino, direccionTermino} from "./comun.js?v=20261129-glosario1";


export async function montarTerminoGlosario(raiz) {
    prepararRaiz(raiz, "did-ficha");

    const clave = (raiz.dataset.termino || "").trim().toLowerCase();
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(clave)) {
        aviso(raiz, "Falta elegir el término.");
        return;
    }

    let termino;
    try {
        termino = await pedir(`/didactica/glosario/${encodeURIComponent(clave)}`);
    } catch (error) {
        aviso(raiz, error.estado === 404
            ? "Ese término todavía no está publicado en el glosario."
            : "No se ha podido cargar el término.", error.estado !== 404);
        return;
    }

    const etiqueta = crear("div", "did-etiqueta", "Glosario");
    raiz.appendChild(etiqueta);
    raiz.appendChild(fichaTermino(termino));

    const ir = crear("a", "did-ir", "Ver en el glosario →");
    ir.href = direccionTermino(termino.clave);
    raiz.appendChild(ir);
}


/* Fin de fichero: js/didactica/termino.js */
