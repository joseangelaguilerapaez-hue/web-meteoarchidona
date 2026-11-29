/*
 * MeteoArchidona · Componente «Término del día»
 *
 * Recuadro pequeño con un término del glosario que cambia cada día a las
 * 00:00 (hora de Madrid), sin repetir hasta que se acaban. Pensado para
 * Actualidad y los dashboards (José, 29-11-2026; docs/didactica.md de la
 * API).
 *
 *     <div data-componente="glosario-del-dia"></div>
 *     <div data-componente="glosario-del-dia" data-categoria="nubes" data-titulo="no"></div>
 *
 * data-categoria: solo de esa categoría. data-titulo="no" quita el título.
 *
 * API: GET /didactica/glosario/del-dia?categoria=.
 */

import {pedir, aviso, prepararRaiz, titulo, crear, fichaTermino, direccionTermino} from "./comun.js?v=20261129-glosario1";


export async function montarTerminoDelDia(raiz) {
    prepararRaiz(raiz, "did-del-dia");
    titulo(raiz, "Glosario", "El término del día");

    const categoria = (raiz.dataset.categoria || "").trim();
    const consulta = /^[a-z0-9-]{1,40}$/.test(categoria) ? `?categoria=${categoria}` : "";

    let datos;
    try {
        datos = await pedir(`/didactica/glosario/del-dia${consulta}`);
    } catch (error) {
        aviso(raiz, "No se ha podido cargar el término del día.", true);
        return;
    }

    if (!datos.termino) {
        aviso(raiz, "El glosario se está escribiendo: muy pronto, un término cada día.");
        return;
    }

    raiz.appendChild(fichaTermino(datos.termino, { etiquetaTitulo: "h4" }));

    const ir = crear("a", "did-ir", "Abrir el glosario →");
    ir.href = direccionTermino(datos.termino.clave);
    raiz.appendChild(ir);
}


/* Fin de fichero: js/didactica/del-dia.js */
