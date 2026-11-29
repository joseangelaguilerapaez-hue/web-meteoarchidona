/*
 * MeteoArchidona · Componente «Glosario meteorológico»
 *
 * Decisiones de José del 29-11-2026 (docs/didactica.md de la API):
 * diccionario del tiempo ordenado alfabéticamente, con definiciones
 * cortas, para el público general y los aficionados.
 *
 *   - barra de letras A–Z (con la Ñ): filtra por letra; las letras sin
 *     términos salen apagadas;
 *   - buscador que filtra mientras se escribe, sin distinguir tildes ni
 *     mayúsculas, por el término, sus sinónimos, el símbolo y el inglés
 *     (primero) y por la definición (después);
 *   - filtro por categoría;
 *   - cada término con su símbolo o unidad, el término en inglés, su
 *     imagen (dibujo o foto, a pantalla grande al tocarla), los enlaces de
 *     la definición, «Véase también» y «Saber más».
 *
 *     <div data-componente="glosario"></div>
 *     <div data-componente="glosario" data-categoria="nubes" data-buscador="no"></div>
 *
 * data-categoria fija una categoría y quita su filtro. data-buscador="no"
 * quita el buscador y la barra de letras (para un dashboard pequeño).
 *
 * En la página Didáctica, ?termino=clave abre ese término y los enlaces
 * entre términos no recargan la página: se apuntan en la dirección para
 * poder compartirlos. Fuera de ella llevan a /didactica?termino=clave.
 *
 * API: GET /didactica/glosario (todo lo publicado de una vez).
 */

import {
    pedirGlosario, crear, aviso, prepararRaiz, titulo, pie, normalizar, textoPlano, fichaTermino,
    enLaPagina, direccionTermino, LETRAS
} from "./comun.js?v=20261129-glosario1";


const ESPERA_BUSQUEDA_MS = 120;


function indice(terminos) {
    return terminos.map((termino) => ({
        termino,
        principal: normalizar([termino.termino, termino.sinonimos, termino.simbolo, termino.ingles].filter(Boolean).join(" · ")),
        definicion: normalizar(textoPlano(termino.definicion))
    }));
}


export async function montarGlosario(raiz) {
    prepararRaiz(raiz, "did-glosario");
    titulo(raiz, "Didáctica · Glosario", "Diccionario del tiempo");

    let datos;
    try {
        datos = await pedirGlosario();
    } catch (error) {
        aviso(raiz, "No se ha podido cargar el glosario. Vuelve a intentarlo dentro de un rato.", true);
        return;
    }

    if (!datos.terminos.length) {
        aviso(raiz, "El glosario se está escribiendo: muy pronto estarán aquí los primeros términos.");
        return;
    }

    const fija = raiz.dataset.categoria || null;
    const conBuscador = raiz.dataset.buscador !== "no";
    const nombresCategoria = Object.fromEntries(datos.categorias.map((c) => [c.clave, c.nombre]));
    const todos = indice(fija ? datos.terminos.filter((t) => t.categoria === fija) : datos.terminos);
    const propia = enLaPagina();

    const estado = { texto: "", letra: null, categoria: null };

    /* -------------------------------------------- controles */
    const controles = crear("div", "did-controles");
    let campo = null;
    const botonesLetra = new Map();
    const botonesCategoria = new Map();

    if (conBuscador) {
        const buscador = crear("label", "did-buscador");
        buscador.appendChild(crear("span", "did-buscador-icono", "⌕"));
        campo = crear("input");
        campo.type = "search";
        campo.placeholder = "Busca un término: isobara, granizo, hPa…";
        campo.autocomplete = "off";
        campo.spellcheck = false;
        campo.setAttribute("aria-label", "Buscar en el glosario");
        buscador.appendChild(campo);
        const limpiar = crear("button", "did-limpiar", "Borrar");
        limpiar.type = "button";
        limpiar.hidden = true;
        buscador.appendChild(limpiar);
        controles.appendChild(buscador);

        let reloj = null;
        campo.addEventListener("input", () => {
            limpiar.hidden = !campo.value;
            clearTimeout(reloj);
            reloj = setTimeout(() => {
                estado.texto = normalizar(campo.value);
                pintar();
            }, ESPERA_BUSQUEDA_MS);
        });
        limpiar.addEventListener("click", () => {
            campo.value = "";
            limpiar.hidden = true;
            estado.texto = "";
            pintar();
            campo.focus();
        });

        const letras = crear("div", "did-letras");
        letras.setAttribute("role", "group");
        letras.setAttribute("aria-label", "Letras");
        const conTerminos = new Set(todos.map((e) => e.termino.letra));
        const todas = crear("button", "did-letra did-letra-todas", "Todas");
        todas.type = "button";
        todas.setAttribute("aria-pressed", "true");
        todas.addEventListener("click", () => elegirLetra(null));
        letras.appendChild(todas);
        botonesLetra.set(null, todas);
        for (const letra of [...LETRAS, "#"]) {
            if (letra === "#" && !conTerminos.has("#")) continue;
            const boton = crear("button", "did-letra", letra);
            boton.type = "button";
            boton.setAttribute("aria-pressed", "false");
            boton.disabled = !conTerminos.has(letra);
            boton.addEventListener("click", () => elegirLetra(estado.letra === letra ? null : letra));
            letras.appendChild(boton);
            botonesLetra.set(letra, boton);
        }
        controles.appendChild(letras);
    }

    if (!fija && datos.categorias.some((c) => c.total)) {
        const categorias = crear("div", "did-categorias");
        categorias.setAttribute("role", "group");
        categorias.setAttribute("aria-label", "Categorías");
        const todasCategorias = crear("button", "did-categoria", "Todas");
        todasCategorias.type = "button";
        todasCategorias.setAttribute("aria-pressed", "true");
        todasCategorias.addEventListener("click", () => elegirCategoria(null));
        categorias.appendChild(todasCategorias);
        botonesCategoria.set(null, todasCategorias);
        for (const categoria of datos.categorias) {
            if (!categoria.total) continue;
            const boton = crear("button", "did-categoria", categoria.nombre);
            boton.type = "button";
            boton.title = categoria.descripcion || categoria.nombre;
            boton.setAttribute("aria-pressed", "false");
            boton.appendChild(crear("small", null, String(categoria.total)));
            boton.addEventListener("click", () => elegirCategoria(estado.categoria === categoria.clave ? null : categoria.clave));
            categorias.appendChild(boton);
            botonesCategoria.set(categoria.clave, boton);
        }
        controles.appendChild(categorias);
    }

    const cuenta = crear("p", "did-cuenta");
    cuenta.setAttribute("aria-live", "polite");
    controles.appendChild(cuenta);
    raiz.appendChild(controles);

    const lista = crear("div", "did-lista");
    raiz.appendChild(lista);

    pie(
        raiz,
        "Definiciones de MeteoArchidona, cortas a propósito. Los nombres oficiales siguen el Vocabulario " +
        "Meteorológico Internacional y el Atlas Internacional de Nubes de la OMM."
    );

    /* -------------------------------------------- lógica */
    function marcar(mapa, valor) {
        for (const [clave, boton] of mapa) boton.setAttribute("aria-pressed", String(clave === valor));
    }

    function elegirLetra(letra) {
        estado.letra = letra;
        marcar(botonesLetra, letra);
        pintar();
    }

    function elegirCategoria(categoria) {
        estado.categoria = categoria;
        marcar(botonesCategoria, categoria);
        pintar();
    }

    function filtrados() {
        let entradas = todos;
        if (estado.categoria) {
            entradas = entradas.filter((e) => e.termino.categoria === estado.categoria);
        }
        if (estado.texto) {
            const primero = entradas.filter((e) => e.principal.includes(estado.texto));
            const despues = entradas.filter((e) => !e.principal.includes(estado.texto) && e.definicion.includes(estado.texto));
            // Lo que empieza por lo buscado, delante.
            primero.sort((a, b) => Number(!normalizar(a.termino.termino).startsWith(estado.texto))
                - Number(!normalizar(b.termino.termino).startsWith(estado.texto)));
            return { entradas: [...primero, ...despues], buscando: true, enDefinicion: despues.length };
        }
        if (estado.letra) {
            entradas = entradas.filter((e) => e.termino.letra === estado.letra);
        }
        return { entradas, buscando: false, enDefinicion: 0 };
    }

    function pintar() {
        const { entradas, buscando, enDefinicion } = filtrados();
        while (lista.firstChild) lista.removeChild(lista.firstChild);

        const opciones = {
            alIr: propia ? irA : null,
            categorias: fija ? null : nombresCategoria
        };

        if (!entradas.length) {
            aviso(lista, buscando
                ? "No hay ningún término con esa búsqueda. Prueba con otra palabra o sin tildes."
                : "No hay términos con este filtro.");
        } else if (buscando) {
            for (const entrada of entradas) lista.appendChild(fichaTermino(entrada.termino, opciones));
        } else {
            let grupo = null;
            let letraActual = null;
            for (const entrada of entradas) {
                if (entrada.termino.letra !== letraActual) {
                    letraActual = entrada.termino.letra;
                    grupo = crear("section", "did-grupo");
                    grupo.appendChild(crear("h4", "did-grupo-letra", letraActual));
                    lista.appendChild(grupo);
                }
                grupo.appendChild(fichaTermino(entrada.termino, opciones));
            }
        }

        const total = entradas.length;
        let texto = `${total} ${total === 1 ? "término" : "términos"}`;
        if (buscando && enDefinicion) texto += ` (${enDefinicion} por su definición)`;
        if (!buscando && !estado.letra && !estado.categoria) texto += " en el glosario";
        cuenta.textContent = texto;
    }

    function resaltar(clave) {
        const nodo = lista.querySelector(`.did-entrada[data-termino="${CSS.escape(clave)}"]`);
        if (!nodo) return false;
        for (const anterior of lista.querySelectorAll(".did-entrada.resaltada")) anterior.classList.remove("resaltada");
        nodo.classList.add("resaltada");
        nodo.scrollIntoView({ behavior: "smooth", block: "start" });
        return true;
    }

    /* Ir a un término: si el filtro lo esconde, se quitan los filtros. */
    function irA(clave, { apuntar = true } = {}) {
        const existe = todos.find((e) => e.termino.clave === clave);
        if (!existe) {
            // Al llegar con ?termino= de algo que no está (o ya no), no se hace nada.
            if (apuntar) window.location.href = direccionTermino(clave);
            return;
        }
        if (!resaltar(clave)) {
            if (campo) campo.value = "";
            estado.texto = "";
            estado.categoria = null;
            estado.letra = null;
            marcar(botonesLetra, null);
            marcar(botonesCategoria, null);
            pintar();
            resaltar(clave);
        }
        if (apuntar && propia) {
            const url = new URL(window.location.href);
            url.searchParams.set("termino", clave);
            history.pushState({ termino: clave }, "", url);
        }
    }

    pintar();

    if (propia) {
        const pedido = new URLSearchParams(window.location.search).get("termino");
        if (pedido) irA(pedido, { apuntar: false });
        window.addEventListener("popstate", () => {
            const clave = new URLSearchParams(window.location.search).get("termino");
            if (clave) irA(clave, { apuntar: false });
        });
    }
}


/* Fin de fichero: js/didactica/glosario.js */
