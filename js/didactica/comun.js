/*
 * MeteoArchidona · Didáctica · piezas comunes
 *
 * Lo que comparten los componentes del glosario (js/didactica/*.js) y la
 * página Didáctica: la petición a la API con caché corta, la búsqueda sin
 * tildes, la ficha de un término (con los enlaces de su definición, sus
 * remisiones y su imagen), el visor de imágenes y la hoja de estilos.
 *
 * Decisiones de José del 29-11-2026 (docs/didactica.md de
 * api-meteoarchidona): diccionario meteorológico de la A a la Z con
 * definiciones cortas, en la base de datos y editable desde
 * Administración. Solo llega lo publicado.
 *
 * Los enlaces de una definición vienen de la API como [[texto|clave]], y
 * solo a términos publicados. Aquí se convierten en <a> sin usar HTML:
 * el texto nunca se mete como HTML.
 *
 * Hoja de estilos: cada componente se asegura de que esté cargada
 * css/didactica-componentes.css, con su gama «Pizarra y tiza», así se ve
 * igual en la página que en un dashboard.
 */

const HOJA = "/css/didactica-componentes.css?v=20261129-glosario1";

const CACHE_MS = 5 * 60 * 1000;

const ESPERA_MAXIMA_MS = 20000;

export const PAGINA = "/didactica";

export const SECCION = "didactica";

export const ZONA = "Europe/Madrid";

/* Las de la barra, con la Ñ detrás de la N. */
export const LETRAS = [..."ABCDEFGHIJKLMN", "Ñ", ..."OPQRSTUVWXYZ"];

const ENLACE = /\[\[([^\[\]|]+?)\|([a-z0-9-]+)\]\]/g;


/* ------------------------------------------------------------
   Datos
   ------------------------------------------------------------ */

const cache = new Map();

function base() {
    return window.API_BASE || "/api";
}

async function pedirSinCache(ruta) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), ESPERA_MAXIMA_MS);

    try {
        const respuesta = await fetch(`${base()}${ruta}`, { signal: control.signal });

        if (!respuesta.ok) {
            const error = new Error(`HTTP ${respuesta.status}`);
            error.estado = respuesta.status;
            throw error;
        }

        return await respuesta.json();
    } finally {
        clearTimeout(reloj);
    }
}

/* Dos componentes que piden lo mismo en una página comparten la petición. */
export function pedir(ruta) {
    const guardado = cache.get(ruta);

    if (guardado && Date.now() - guardado.cuando < CACHE_MS) {
        return guardado.promesa;
    }

    const promesa = pedirSinCache(ruta);
    cache.set(ruta, { cuando: Date.now(), promesa });
    promesa.catch(() => cache.delete(ruta));
    return promesa;
}

export function pedirGlosario() {
    return pedir("/didactica/glosario");
}


/* ------------------------------------------------------------
   Texto
   ------------------------------------------------------------ */

/* Minúsculas y sin tildes ni diéresis, conservando la ñ (como la API). */
export function normalizar(texto) {
    return String(texto || "")
        .toLowerCase()
        .replace(/ñ/g, "\u0000")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/\u0000/g, "ñ")
        .replace(/\s+/g, " ")
        .trim();
}

/* La definición sin la marca de los enlaces. */
export function textoPlano(definicion) {
    return String(definicion || "").replace(ENLACE, "$1");
}


/* ------------------------------------------------------------
   Nodos
   ------------------------------------------------------------ */

export function crear(etiqueta, clase, texto) {
    const nodo = document.createElement(etiqueta);
    if (clase) nodo.className = clase;
    if (texto !== undefined && texto !== null) nodo.textContent = texto;
    return nodo;
}

export function vaciar(nodo) {
    while (nodo.firstChild) nodo.removeChild(nodo.firstChild);
}

export function aviso(nodo, texto, error = false) {
    nodo.appendChild(crear("p", error ? "did-aviso error" : "did-aviso", texto));
}

export function asegurarHoja() {
    if (document.querySelector('link[href*="css/didactica-componentes.css"]')) {
        return;
    }

    const enlace = document.createElement("link");
    enlace.rel = "stylesheet";
    enlace.href = HOJA;
    document.head.appendChild(enlace);
}

/* Raíz común de todos los componentes de Didáctica. */
export function prepararRaiz(raiz, clase) {
    asegurarHoja();
    raiz.classList.add("did-componente", clase);
    vaciar(raiz);
}

/* Título opcional (data-titulo="no" lo quita). */
export function titulo(raiz, etiqueta, texto) {
    if (raiz.dataset.titulo === "no") return;
    const cabeza = crear("div", "did-cabeza");
    cabeza.appendChild(crear("div", "did-etiqueta", etiqueta));
    cabeza.appendChild(crear("h3", "did-titulo", texto));
    raiz.appendChild(cabeza);
}

export function pie(raiz, texto) {
    raiz.appendChild(crear("p", "did-pie", texto));
}

/* ¿Estamos en la propia página Didáctica? Allí los enlaces no recargan. */
export function enLaPagina() {
    return document.body?.dataset.seccion === SECCION;
}

export function direccionTermino(clave) {
    return `${PAGINA}?termino=${encodeURIComponent(clave)}`;
}


/* ------------------------------------------------------------
   Ficha de un término
   ------------------------------------------------------------ */

/*
 * Enlace a otro término. alIr(clave) lo resuelve sin recargar (en la
 * página del glosario); si no, el enlace lleva a /didactica?termino=…
 */
function enlaceTermino(texto, clave, alIr) {
    const enlace = crear("a", "did-enlace", texto);
    enlace.href = direccionTermino(clave);
    enlace.dataset.termino = clave;
    if (alIr) {
        enlace.addEventListener("click", (evento) => {
            if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.button !== 0) return;
            evento.preventDefault();
            alIr(clave);
        });
    }
    return enlace;
}

/* Párrafo con los [[texto|clave]] convertidos en enlaces. */
export function parrafoDefinicion(definicion, alIr) {
    const parrafo = crear("p", "did-definicion");
    const texto = String(definicion || "");
    let posicion = 0;

    for (const encontrado of texto.matchAll(ENLACE)) {
        parrafo.appendChild(document.createTextNode(texto.slice(posicion, encontrado.index)));
        parrafo.appendChild(enlaceTermino(encontrado[1], encontrado[2], alIr));
        posicion = encontrado.index + encontrado[0].length;
    }

    parrafo.appendChild(document.createTextNode(texto.slice(posicion)));
    return parrafo;
}

function credito(imagen) {
    const partes = [];
    if (imagen.tipo === "DIBUJO") {
        partes.push("Dibujo de MeteoArchidona");
    } else if (imagen.tipo === "FOTO_CAMARA") {
        partes.push(`Foto: ${imagen.autor || "MeteoArchidona"}, desde nuestras cámaras`);
    } else {
        partes.push(`Foto: ${imagen.autor || "autor desconocido"}`);
        if (imagen.licencia) partes.push(imagen.licencia);
    }
    return partes.join(" · ");
}

/* Visor a pantalla grande de un dibujo o una foto, con su pie y su autoría. */
export function abrirImagen(imagen, nombre) {
    asegurarHoja();
    const visor = crear("dialog", "did-visor");
    visor.setAttribute("aria-label", nombre ? `Imagen de ${nombre}` : "Imagen del glosario");

    const cerrar = crear("button", "did-visor-cerrar", "×");
    cerrar.type = "button";
    cerrar.setAttribute("aria-label", "Cerrar");
    cerrar.addEventListener("click", () => visor.close());
    visor.appendChild(cerrar);

    const img = crear("img");
    img.src = imagen.url;
    img.alt = imagen.pie || nombre || "";
    if (imagen.ancho && imagen.alto) {
        img.width = imagen.ancho;
        img.height = imagen.alto;
    }
    visor.appendChild(img);

    const pieVisor = crear("div", "did-visor-pie");
    if (imagen.pie) pieVisor.appendChild(crear("p", null, imagen.pie));
    const autoria = crear("p", "did-visor-credito", credito(imagen));
    if (imagen.fuente) {
        autoria.appendChild(document.createTextNode(" · "));
        const fuente = crear("a", null, "original");
        fuente.href = imagen.fuente;
        fuente.target = "_blank";
        fuente.rel = "noopener noreferrer";
        autoria.appendChild(fuente);
    }
    pieVisor.appendChild(autoria);
    visor.appendChild(pieVisor);

    visor.addEventListener("close", () => visor.remove());
    visor.addEventListener("click", (evento) => {
        if (evento.target === visor) visor.close();
    });
    document.body.appendChild(visor);

    if (typeof visor.showModal === "function") {
        visor.showModal();
    } else {
        window.open(imagen.url, "_blank", "noopener");
        visor.remove();
    }
}

function listaReferencias(etiqueta, referencias, alIr) {
    const parrafo = crear("p", "did-relacionados");
    parrafo.appendChild(crear("strong", null, `${etiqueta}: `));
    referencias.forEach((referencia, indice) => {
        if (indice) parrafo.appendChild(document.createTextNode(", "));
        parrafo.appendChild(enlaceTermino(referencia.termino, referencia.clave, alIr));
    });
    parrafo.appendChild(document.createTextNode("."));
    return parrafo;
}

/*
 * La entrada de un término, igual en el glosario, en la ficha suelta y en
 * el término del día.
 *
 *   opciones.alIr(clave): ir a otro término sin recargar.
 *   opciones.categorias: {clave: nombre} para escribir la categoría.
 *   opciones.etiquetaTitulo: "h3" por defecto.
 */
export function fichaTermino(termino, opciones = {}) {
    const { alIr = null, categorias = null, etiquetaTitulo = "h3" } = opciones;
    const entrada = crear("article", "did-entrada");
    entrada.dataset.termino = termino.clave;

    const cabeza = crear("div", "did-entrada-cabeza");
    cabeza.appendChild(crear(etiquetaTitulo, "did-termino", termino.termino));
    if (termino.simbolo) {
        const simbolo = crear("span", "did-simbolo", termino.simbolo);
        simbolo.title = "Símbolo o unidad";
        cabeza.appendChild(simbolo);
    }
    if (termino.ingles) {
        const ingles = crear("span", "did-ingles", termino.ingles);
        ingles.lang = "en";
        cabeza.appendChild(ingles);
    }
    if (categorias && termino.categoria && categorias[termino.categoria]) {
        cabeza.appendChild(crear("span", "did-categoria-nombre", categorias[termino.categoria]));
    }
    entrada.appendChild(cabeza);

    if (termino.remite) {
        const remision = crear("p", "did-remision", "Véase ");
        remision.appendChild(enlaceTermino(termino.remite.termino, termino.remite.clave, alIr));
        remision.appendChild(document.createTextNode("."));
        entrada.appendChild(remision);
        return entrada;
    }

    const cuerpo = crear("div", "did-cuerpo");
    const texto = crear("div");
    texto.appendChild(parrafoDefinicion(termino.definicion, alIr));
    cuerpo.appendChild(texto);

    if (termino.imagen) {
        entrada.classList.add("con-imagen");
        const boton = crear("button", "did-miniatura");
        boton.type = "button";
        boton.setAttribute("aria-label", `Ver la imagen de ${termino.termino}`);
        const img = crear("img");
        img.src = termino.imagen.url_mini;
        img.alt = termino.imagen.pie || termino.termino;
        img.loading = "lazy";
        img.decoding = "async";
        boton.appendChild(img);
        boton.addEventListener("click", () => abrirImagen(termino.imagen, termino.termino));
        cuerpo.appendChild(boton);
    }
    entrada.appendChild(cuerpo);

    if (termino.relacionados && termino.relacionados.length) {
        entrada.appendChild(listaReferencias("Véase también", termino.relacionados, alIr));
    }

    if (termino.ampliacion) {
        const saber = crear("a", "did-saber", "Saber más →");
        saber.href = termino.ampliacion;
        if (/^https?:/.test(termino.ampliacion)) {
            saber.target = "_blank";
            saber.rel = "noopener noreferrer";
        }
        entrada.appendChild(saber);
    }

    return entrada;
}


/* Fin de fichero: js/didactica/comun.js */
