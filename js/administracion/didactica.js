/*
 * MeteoArchidona
 * Administración · Didáctica · Glosario.
 *
 * Decisiones de José del 29-11-2026 (docs/didactica.md de la API): los
 * términos del glosario viven en la base de datos y se dan de alta y se
 * corrigen aquí, sin tocar código. Claude los carga por tandas de letras
 * como BORRADOR; al público solo llega lo PUBLICADO.
 *
 * Cuatro vistas:
 *
 * - Términos: contadores, filtros (estado, letra, categoría, buscador),
 *   lista de líneas finas con casilla para publicar, retirar o volver a
 *   borrador varios a la vez, y la ficha de cada término con vista previa
 *   de la definición (enlaces en verde si existen y publicados, en ámbar si
 *   son borradores y en rojo si no existen).
 * - Revisión: lo que la API ve mal (enlaces rotos, remisiones a
 *   borradores, sin categoría, definiciones largas, duplicados…).
 * - Categorías: alta, cambio y baja (solo si no tiene términos).
 * - Imágenes: la biblioteca; subir fotos (de nuestras cámaras o con
 *   licencia libre, con autor, licencia y fuente) y dar de alta dibujos
 *   (SVG de assets/didactica/glosario/ de la web).
 *
 * GET/POST /admin/didactica/glosario · GET/PATCH/DELETE …/{id}
 * POST …/glosario/estado · GET …/glosario/revision · GET …/glosario/exportar
 * /admin/didactica/categorias · /admin/didactica/imagenes (+ /foto)
 *
 * El texto nunca se mete como HTML.
 */

import {
    $,
    mostrarEstado
} from "./estado.js?v=20261026-cache1";

import {
    peticionAdministrativa,
    peticionJson
} from "./api.js?v=20261026-cache1";

import {normalizar, textoPlano} from "../didactica/comun.js?v=20261129-glosario1";


const RUTA = "/admin/didactica";

const ESTADOS = {BORRADOR: "Borrador", PUBLICADO: "Publicado", RETIRADO: "Retirado"};

const LETRAS = [..."ABCDEFGHIJKLMN", "Ñ", ..."OPQRSTUVWXYZ", "#"];

const AVISO_DEFINICION = 300;
const MAXIMO_DEFINICION = 600;

const TIPOS_IMAGEN = {
    DIBUJO: "Dibujo propio",
    FOTO_CAMARA: "Foto de nuestras cámaras",
    FOTO_LIBRE: "Foto con licencia libre"
};

const FECHA = new Intl.DateTimeFormat("es-ES", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid"
});

const ENLACE = /\[\[([^\[\]|]+?)(?:\|([^\[\]|]+?))?\]\]/g;

let configurado = false;
let montado = false;

const datos = {
    terminos: [],
    contadores: {},
    categorias: [],
    imagenes: [],
    avisos: []
};

const estadoVista = {
    vista: "terminos",
    filtros: {estado: "", letra: "", categoria: "", texto: ""},
    marcados: new Set(),
    abierto: null
};


/* ==========================================================
   AYUDAS
   ========================================================== */

function crear(etiqueta, clase, texto) {
    const nodo = document.createElement(etiqueta);
    if (clase) nodo.className = clase;
    if (texto !== undefined && texto !== null) nodo.textContent = texto;
    return nodo;
}


function vaciar(nodo) {
    while (nodo.firstChild) nodo.removeChild(nodo.firstChild);
}


function boton(texto, clase, alPulsar) {
    const nodo = crear("button", `boton ${clase || ""}`.trim(), texto);
    nodo.type = "button";
    if (alPulsar) nodo.addEventListener("click", alPulsar);
    return nodo;
}


function campo(etiqueta, control, {ancho = false, ayuda = null} = {}) {
    const caja = crear("div", ancho ? "campo campo-ancho" : "campo");
    const id = control.id || `did-${Math.random().toString(36).slice(2, 9)}`;
    control.id = id;
    const rotulo = crear("label", null, etiqueta);
    rotulo.htmlFor = id;
    caja.appendChild(rotulo);
    caja.appendChild(control);
    if (ayuda) caja.appendChild(crear("div", "campo-ayuda", ayuda));
    return caja;
}


function entrada(valor, {tipo = "text", maximo = null, marcador = ""} = {}) {
    const nodo = crear("input");
    nodo.type = tipo;
    nodo.value = valor ?? "";
    if (maximo) nodo.maxLength = maximo;
    if (marcador) nodo.placeholder = marcador;
    return nodo;
}


function desplegable(opciones, elegido) {
    const nodo = crear("select");
    for (const [valor, texto] of opciones) {
        const opcion = crear("option", null, texto);
        opcion.value = valor;
        if (String(valor) === String(elegido ?? "")) opcion.selected = true;
        nodo.appendChild(opcion);
    }
    return nodo;
}


function estado(mensaje, tipo) {
    mostrarEstado($("estadoDidactica"), mensaje, tipo);
}


/* La clave de un término a partir de su texto, igual que la API. */
function clave(texto) {
    return normalizar(texto).replace(/ñ/g, "n").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}


function terminoPorId(id) {
    return datos.terminos.find((termino) => termino.id === id) || null;
}


function terminoPorClave(valor) {
    return datos.terminos.find((termino) => termino.clave === valor) || null;
}


function nombreCategoria(id) {
    return datos.categorias.find((categoria) => categoria.id === id)?.nombre || "—";
}


function etiquetaTermino(termino) {
    return `${termino.termino} · ${termino.clave}`;
}


/* «Anticiclón · anticiclon», o solo la clave, o el texto → término. */
function terminoDeTexto(texto) {
    const limpio = String(texto || "").trim();
    if (!limpio) return null;
    const partes = limpio.split(" · ");
    return terminoPorClave(partes[partes.length - 1].trim())
        || terminoPorClave(clave(limpio))
        || datos.terminos.find((termino) => normalizar(termino.termino) === normalizar(limpio))
        || null;
}


function pastillaEstado(valor) {
    return crear("span", `did-admin-estado estado-${String(valor).toLowerCase()}`, ESTADOS[valor] || valor);
}


/* ==========================================================
   CARGA
   ========================================================== */

async function cargarTodo() {
    const [terminos, categorias, imagenes] = await Promise.all([
        peticionJson(`${RUTA}/glosario`),
        peticionJson(`${RUTA}/categorias`),
        peticionJson(`${RUTA}/imagenes`)
    ]);
    datos.terminos = terminos.terminos;
    datos.contadores = terminos.contadores;
    datos.categorias = categorias;
    datos.imagenes = imagenes;
    for (const id of [...estadoVista.marcados]) {
        if (!terminoPorId(id)) estadoVista.marcados.delete(id);
    }
}


async function cargarRevision() {
    datos.avisos = await peticionJson(`${RUTA}/glosario/revision`);
}


/* ==========================================================
   ESQUELETO Y VISTAS
   ========================================================== */

const VISTAS = [
    ["terminos", "Términos"],
    ["revision", "Revisión"],
    ["categorias", "Categorías"],
    ["imagenes", "Imágenes"]
];


function montarEsqueleto() {
    const raiz = $("didacticaAdmin");
    vaciar(raiz);

    const barra = crear("div", "did-admin-vistas");
    barra.setAttribute("role", "tablist");
    for (const [nombre, texto] of VISTAS) {
        const pestana = crear("button", "did-admin-vista", texto);
        pestana.type = "button";
        pestana.setAttribute("role", "tab");
        pestana.dataset.vista = nombre;
        pestana.addEventListener("click", () => abrirVista(nombre));
        barra.appendChild(pestana);
    }
    raiz.appendChild(barra);

    for (const [nombre] of VISTAS) {
        const panel = crear("div", "did-admin-panel");
        panel.dataset.panel = nombre;
        raiz.appendChild(panel);
    }
    montado = true;
}


function panel(nombre) {
    return $("didacticaAdmin").querySelector(`[data-panel="${nombre}"]`);
}


async function abrirVista(nombre) {
    estadoVista.vista = nombre;
    for (const pestana of $("didacticaAdmin").querySelectorAll(".did-admin-vista")) {
        const activa = pestana.dataset.vista === nombre;
        pestana.classList.toggle("activa", activa);
        pestana.setAttribute("aria-selected", String(activa));
    }
    for (const caja of $("didacticaAdmin").querySelectorAll(".did-admin-panel")) {
        caja.hidden = caja.dataset.panel !== nombre;
    }
    if (nombre === "revision") {
        try {
            await cargarRevision();
        } catch (error) {
            estado(error.message || "No se ha podido revisar el glosario.", "error");
        }
    }
    pintar();
}


function pintar() {
    if (!montado) return;
    const pintores = {terminos: pintarTerminos, revision: pintarRevision, categorias: pintarCategorias, imagenes: pintarImagenes};
    pintores[estadoVista.vista]();
}


/* ==========================================================
   TÉRMINOS: LISTA
   ========================================================== */

function filtrados() {
    const {estado: elegido, letra, categoria, texto} = estadoVista.filtros;
    const buscado = normalizar(texto);
    return datos.terminos.filter((termino) => {
        if (elegido && termino.estado !== elegido) return false;
        if (letra && termino.letra !== letra) return false;
        if (categoria === "SIN" && termino.categoria_id !== null) return false;
        if (categoria && categoria !== "SIN" && String(termino.categoria_id) !== categoria) return false;
        if (buscado) {
            const donde = normalizar([termino.termino, termino.clave, termino.sinonimos, termino.ingles, termino.simbolo,
                textoPlano(termino.definicion), termino.nota].filter(Boolean).join(" "));
            if (!donde.includes(buscado)) return false;
        }
        return true;
    });
}


function pintarTerminos() {
    const caja = panel("terminos");
    vaciar(caja);

    const c = datos.contadores;
    caja.appendChild(crear(
        "p",
        "did-admin-contadores",
        `${c.TOTAL || 0} términos · ${c.PUBLICADO || 0} publicados · ${c.BORRADOR || 0} borradores · ${c.RETIRADO || 0} retirados`
    ));

    // Filtros
    const filtros = crear("div", "did-admin-filtros");
    const f = estadoVista.filtros;
    const porEstado = desplegable([["", "Todos los estados"], ...Object.entries(ESTADOS)], f.estado);
    const porLetra = desplegable([["", "Todas las letras"], ...LETRAS.map((l) => [l, l])], f.letra);
    const porCategoria = desplegable(
        [["", "Todas las categorías"], ["SIN", "Sin categoría"], ...datos.categorias.map((cat) => [String(cat.id), cat.nombre])],
        f.categoria
    );
    const buscador = entrada(f.texto, {tipo: "search", marcador: "Buscar término, clave, definición o nota"});
    filtros.appendChild(campo("Estado", porEstado));
    filtros.appendChild(campo("Letra", porLetra));
    filtros.appendChild(campo("Categoría", porCategoria));
    filtros.appendChild(campo("Buscar", buscador));
    caja.appendChild(filtros);

    const alCambiar = () => {
        f.estado = porEstado.value;
        f.letra = porLetra.value;
        f.categoria = porCategoria.value;
        pintarLista(lista, cuenta, acciones);
    };
    porEstado.addEventListener("change", alCambiar);
    porLetra.addEventListener("change", alCambiar);
    porCategoria.addEventListener("change", alCambiar);
    buscador.addEventListener("input", () => {
        f.texto = buscador.value;
        pintarLista(lista, cuenta, acciones);
    });

    // Acciones
    const acciones = crear("div", "acciones did-admin-acciones");
    acciones.appendChild(boton("Nuevo término", "", () => abrirFicha("nuevo")));
    acciones.appendChild(boton("Publicar marcados", "boton-secundario", () => cambiarEstadoMarcados("PUBLICADO")));
    acciones.appendChild(boton("Pasar a borrador", "boton-secundario", () => cambiarEstadoMarcados("BORRADOR")));
    acciones.appendChild(boton("Retirar marcados", "boton-secundario", () => cambiarEstadoMarcados("RETIRADO")));
    acciones.appendChild(boton("Exportar JSON", "boton-secundario", exportar));
    caja.appendChild(acciones);

    // Marcar de una vez todos los de la lista, sin ir de uno en uno
    // (José, 04-12-2026): con el filtro «Borrador» puesto, se marcan todos los
    // pendientes y se publican con «Publicar marcados».
    const barraMarcas = crear("div", "acciones did-admin-marcas");
    const cuenta = crear("p", "did-admin-cuenta");
    const marcarTodos = boton("Marcar todos los de la lista", "boton-mini", () => {
        for (const termino of filtrados()) estadoVista.marcados.add(termino.id);
        pintarLista(lista, cuenta, acciones);
    });
    marcarTodos.dataset.marcarTodos = "si";
    const quitarMarcas = boton("Quitar marcas", "boton-secundario boton-mini", () => {
        estadoVista.marcados.clear();
        pintarLista(lista, cuenta, acciones);
    });
    quitarMarcas.dataset.quitarMarcas = "si";
    barraMarcas.appendChild(cuenta);
    barraMarcas.appendChild(marcarTodos);
    barraMarcas.appendChild(quitarMarcas);
    caja.appendChild(barraMarcas);

    const cuerpo = crear("div", "did-admin-cuerpo");
    const lista = crear("div", "did-admin-lista tabla-contenedor");
    cuerpo.appendChild(lista);
    const ficha = crear("div", "did-admin-ficha");
    ficha.id = "didacticaFicha";
    cuerpo.appendChild(ficha);
    caja.appendChild(cuerpo);

    pintarLista(lista, cuenta, acciones);
    pintarFicha();
}


function actualizarMarcas(filas, cuenta, acciones) {
    const marcados = estadoVista.marcados;
    cuenta.textContent = `${filas.length} en la lista · ${marcados.size} marcados`;
    for (const accion of acciones.querySelectorAll("button")) {
        if (/marcados|borrador/i.test(accion.textContent)) accion.disabled = !marcados.size;
    }
    const barra = cuenta.parentElement;
    const marcarTodos = barra?.querySelector("[data-marcar-todos]");
    const quitarMarcas = barra?.querySelector("[data-quitar-marcas]");
    if (marcarTodos) {
        marcarTodos.textContent = `Marcar los ${filas.length} de la lista`;
        marcarTodos.disabled = !filas.length || filas.every((termino) => marcados.has(termino.id));
    }
    if (quitarMarcas) quitarMarcas.disabled = !marcados.size;
}


function pintarLista(lista, cuenta, acciones) {
    const filas = filtrados();
    vaciar(lista);

    const marcados = estadoVista.marcados;
    actualizarMarcas(filas, cuenta, acciones);

    if (!filas.length) {
        lista.appendChild(crear("div", "lista-vacia", "No hay términos con estos filtros."));
        return;
    }

    const tabla = crear("table", "did-admin-tabla");
    const cabeza = crear("thead");
    const filaCabeza = crear("tr");
    const todas = crear("input");
    todas.type = "checkbox";
    todas.setAttribute("aria-label", "Marcar todos los de la lista");
    todas.checked = filas.every((termino) => marcados.has(termino.id));
    todas.addEventListener("change", () => {
        for (const termino of filas) {
            if (todas.checked) marcados.add(termino.id);
            else marcados.delete(termino.id);
        }
        pintarLista(lista, cuenta, acciones);
    });
    const celdaTodas = crear("th");
    celdaTodas.appendChild(todas);
    filaCabeza.appendChild(celdaTodas);
    for (const texto of ["Término", "Categoría", "Estado", "Img.", "Actualizado"]) {
        filaCabeza.appendChild(crear("th", null, texto));
    }
    cabeza.appendChild(filaCabeza);
    tabla.appendChild(cabeza);

    const cuerpo = crear("tbody");
    for (const termino of filas) {
        const fila = crear("tr", estadoVista.abierto === termino.id ? "abierta" : null);
        const marca = crear("input");
        marca.type = "checkbox";
        marca.checked = marcados.has(termino.id);
        marca.setAttribute("aria-label", `Marcar ${termino.termino}`);
        marca.addEventListener("change", () => {
            if (marca.checked) marcados.add(termino.id);
            else marcados.delete(termino.id);
            actualizarMarcas(filas, cuenta, acciones);
            todas.checked = filas.every((elegido) => marcados.has(elegido.id));
        });
        const celdaMarca = crear("td");
        celdaMarca.appendChild(marca);
        fila.appendChild(celdaMarca);

        const celdaTermino = crear("td", "did-admin-termino");
        const abrir = crear("button", "did-admin-abrir", termino.termino);
        abrir.type = "button";
        abrir.addEventListener("click", () => abrirFicha(termino.id));
        celdaTermino.appendChild(abrir);
        if (termino.remite_id) {
            celdaTermino.appendChild(crear("span", "did-admin-nota", ` → ${terminoPorId(termino.remite_id)?.termino || "?"}`));
        }
        if (termino.nota) celdaTermino.appendChild(crear("span", "did-admin-nota", " ✎ nota"));
        fila.appendChild(celdaTermino);

        fila.appendChild(crear("td", null, termino.remite_id ? "remisión" : nombreCategoria(termino.categoria_id)));
        const celdaEstado = crear("td");
        celdaEstado.appendChild(pastillaEstado(termino.estado));
        fila.appendChild(celdaEstado);
        fila.appendChild(crear("td", null, termino.imagen_id ? "🖼" : ""));
        fila.appendChild(crear("td", "did-admin-fecha", FECHA.format(new Date(termino.fecha_actualizacion))));
        cuerpo.appendChild(fila);
    }
    tabla.appendChild(cuerpo);
    lista.appendChild(tabla);
}


async function cambiarEstadoMarcados(nuevo) {
    const ids = [...estadoVista.marcados];
    if (!ids.length) return;
    const preguntas = {
        PUBLICADO: `¿Publicar ${ids.length} términos? Se verán en el glosario de la web.`,
        BORRADOR: `¿Pasar ${ids.length} términos a borrador? Dejarán de verse en la web.`,
        RETIRADO: `¿Retirar ${ids.length} términos? Dejarán de verse en la web.`
    };
    if (!window.confirm(preguntas[nuevo])) return;
    try {
        const resultado = await peticionJson(`${RUTA}/glosario/estado`, {
            method: "POST",
            body: JSON.stringify({ids, estado: nuevo})
        });
        estadoVista.marcados.clear();
        await cargarTodo();
        pintar();
        let mensaje = `${resultado.cambiados} cambiados a «${ESTADOS[nuevo]}».`;
        if (resultado.rechazados.length) {
            mensaje += ` No se han podido publicar ${resultado.rechazados.length}: `
                + resultado.rechazados.slice(0, 6).map((r) => `${r.termino} (${r.motivo})`).join(", ")
                + (resultado.rechazados.length > 6 ? "…" : ".");
        }
        estado(mensaje, resultado.rechazados.length ? "error" : "ok");
    } catch (error) {
        estado(error.message || "No se ha podido cambiar el estado.", "error");
    }
}


async function exportar() {
    try {
        const respuesta = await peticionAdministrativa(`${RUTA}/glosario/exportar`);
        const blob = await respuesta.blob();
        const enlace = crear("a");
        enlace.href = URL.createObjectURL(blob);
        enlace.download = `glosario-meteoarchidona-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(enlace);
        enlace.click();
        setTimeout(() => {
            URL.revokeObjectURL(enlace.href);
            enlace.remove();
        }, 1000);
        estado("Glosario exportado.", "ok");
    } catch (error) {
        estado(error.message || "No se ha podido exportar.", "error");
    }
}


/* ==========================================================
   TÉRMINOS: FICHA
   ========================================================== */

function abrirFicha(id) {
    if (estadoVista.vista !== "terminos") {
        abrirVista("terminos");
    }
    estadoVista.abierto = id;
    pintar();
    $("didacticaFicha")?.scrollIntoView({behavior: "smooth", block: "start"});
}


/* Vista previa: enlaces en verde (publicado), ámbar (borrador) o rojo (no existe). */
function vistaPrevia(destino, definicion) {
    vaciar(destino);
    const texto = String(definicion || "");
    let posicion = 0;
    for (const encontrado of texto.matchAll(ENLACE)) {
        destino.appendChild(document.createTextNode(texto.slice(posicion, encontrado.index)));
        const objetivo = terminoPorClave(clave(encontrado[2] || encontrado[1]));
        const clase = !objetivo ? "roto" : objetivo.estado === "PUBLICADO" ? "publicado" : "borrador";
        const marca = crear("span", `did-admin-enlace ${clase}`, encontrado[1]);
        marca.title = objetivo
            ? `${objetivo.termino} (${ESTADOS[objetivo.estado]})`
            : `No existe «${clave(encontrado[2] || encontrado[1])}»`;
        destino.appendChild(marca);
        posicion = encontrado.index + encontrado[0].length;
    }
    destino.appendChild(document.createTextNode(texto.slice(posicion)));
}


function listaTerminosDatalist(id, excluir) {
    const lista = crear("datalist");
    lista.id = id;
    for (const termino of datos.terminos) {
        if (termino.id === excluir) continue;
        const opcion = crear("option");
        opcion.value = etiquetaTermino(termino);
        lista.appendChild(opcion);
    }
    return lista;
}


function pintarFicha() {
    const caja = $("didacticaFicha");
    if (!caja) return;
    vaciar(caja);

    const id = estadoVista.abierto;
    if (id === null) {
        caja.appendChild(crear("div", "lista-vacia", "Elige un término de la lista o pulsa «Nuevo término»."));
        return;
    }

    const termino = id === "nuevo" ? null : terminoPorId(id);
    if (id !== "nuevo" && !termino) {
        estadoVista.abierto = null;
        pintarFicha();
        return;
    }

    const formulario = crear("form", "did-admin-formulario");
    formulario.noValidate = true;

    const cabeza = crear("div", "did-admin-ficha-cabeza");
    cabeza.appendChild(crear("h3", "panel-titulo", termino ? termino.termino : "Nuevo término"));
    if (termino) {
        cabeza.appendChild(pastillaEstado(termino.estado));
        const ver = crear("a", "did-admin-ver", termino.estado === "PUBLICADO" ? "Ver en la web ↗" : "");
        if (termino.estado === "PUBLICADO") {
            ver.href = `/didactica?termino=${encodeURIComponent(termino.clave)}`;
            ver.target = "_blank";
            ver.rel = "noopener";
            cabeza.appendChild(ver);
        }
    }
    formulario.appendChild(cabeza);

    const rejilla = crear("div", "formulario-grid");

    const cTermino = entrada(termino?.termino, {maximo: 120});
    const cClave = entrada(termino?.clave, {maximo: 120, marcador: "Se saca del término"});
    const cSimbolo = entrada(termino?.simbolo, {maximo: 40, marcador: "hPa, °C, mm, Cb…"});
    const cIngles = entrada(termino?.ingles, {maximo: 160});
    const cSinonimos = entrada(termino?.sinonimos, {maximo: 400, marcador: "Separados por comas"});
    const cCategoria = desplegable([["", "Sin categoría"], ...datos.categorias.map((cat) => [String(cat.id), cat.nombre])], termino?.categoria_id);
    const cDefinicion = crear("textarea");
    cDefinicion.value = termino?.definicion || "";
    cDefinicion.rows = 5;
    const contador = crear("div", "campo-ayuda");
    const previa = crear("p", "did-admin-previa");

    const idListaRemite = "didListaRemite";
    const cRemite = entrada(termino?.remite_id ? etiquetaTermino(terminoPorId(termino.remite_id) || {termino: "?", clave: "?"}) : "",
        {marcador: "Solo si esta entrada remite a otra («véase…»)"});
    cRemite.setAttribute("list", idListaRemite);

    const cAmpliacion = entrada(termino?.ampliacion, {maximo: 300, marcador: "/didactica#fenomenos o https://…"});
    const cImagen = desplegable(
        [["", "Sin imagen"], ...datos.imagenes.map((img) => [String(img.id), `${img.clave} · ${TIPOS_IMAGEN[img.tipo] || img.tipo}`])],
        termino?.imagen_id
    );
    const miniatura = crear("img", "did-admin-miniatura");
    miniatura.alt = "";
    const cNota = crear("textarea");
    cNota.value = termino?.nota || "";
    cNota.rows = 2;

    rejilla.appendChild(campo("Término", cTermino));
    rejilla.appendChild(campo("Clave (enlace)", cClave, {ayuda: termino ? "Cambiarla rompe los enlaces que ya apunten a ella." : null}));
    rejilla.appendChild(campo("Símbolo o unidad", cSimbolo));
    rejilla.appendChild(campo("En inglés", cIngles));
    rejilla.appendChild(campo("Categoría", cCategoria));
    rejilla.appendChild(campo("Sinónimos (para el buscador)", cSinonimos));
    rejilla.appendChild(campo("Definición", cDefinicion, {ancho: true}));
    const cajaContador = crear("div", "campo campo-ancho did-admin-contador");
    cajaContador.appendChild(contador);
    cajaContador.appendChild(crear("label", null, "Vista previa"));
    cajaContador.appendChild(previa);
    rejilla.appendChild(cajaContador);
    rejilla.appendChild(campo("Remite a («véase…»)", cRemite, {ancho: true}));

    // Véase también
    const relacionados = [...(termino?.relacionados || [])];
    const cajaRelacionados = crear("div", "campo campo-ancho");
    cajaRelacionados.appendChild(crear("label", null, "Véase también"));
    const chips = crear("div", "did-admin-chips");
    const idListaRelacionados = "didListaRelacionados";
    const cRelacionado = entrada("", {marcador: "Escribe y elige un término, luego «Añadir»"});
    cRelacionado.setAttribute("list", idListaRelacionados);
    const anadir = boton("Añadir", "boton-secundario boton-mini", () => {
        const elegido = terminoDeTexto(cRelacionado.value);
        if (!elegido) {
            estado("No encuentro ese término.", "error");
            return;
        }
        if (elegido.id !== termino?.id && !relacionados.includes(elegido.id)) relacionados.push(elegido.id);
        cRelacionado.value = "";
        pintarChips();
    });
    const lineaRelacionado = crear("div", "did-admin-linea");
    lineaRelacionado.appendChild(cRelacionado);
    lineaRelacionado.appendChild(anadir);
    cajaRelacionados.appendChild(chips);
    cajaRelacionados.appendChild(lineaRelacionado);
    rejilla.appendChild(cajaRelacionados);

    function pintarChips() {
        vaciar(chips);
        if (!relacionados.length) chips.appendChild(crear("span", "campo-ayuda", "Ninguno."));
        relacionados.forEach((relacionadoId, indice) => {
            const chip = crear("span", "chip did-admin-chip", terminoPorId(relacionadoId)?.termino || `#${relacionadoId}`);
            const quitar = crear("button", "did-admin-quitar", "×");
            quitar.type = "button";
            quitar.setAttribute("aria-label", "Quitar");
            quitar.addEventListener("click", () => {
                relacionados.splice(indice, 1);
                pintarChips();
            });
            chip.appendChild(quitar);
            chips.appendChild(chip);
        });
    }
    pintarChips();

    rejilla.appendChild(campo("Saber más (explicación larga)", cAmpliacion));
    const cajaImagen = campo("Imagen", cImagen);
    cajaImagen.appendChild(miniatura);
    rejilla.appendChild(cajaImagen);
    rejilla.appendChild(campo("Nota interna (no sale en la web)", cNota, {ancho: true}));

    formulario.appendChild(rejilla);
    formulario.appendChild(listaTerminosDatalist(idListaRemite, termino?.id));
    formulario.appendChild(listaTerminosDatalist(idListaRelacionados, termino?.id));

    function actualizarPrevia() {
        const largo = textoPlano(cDefinicion.value).length;
        contador.textContent = `${largo} caracteres`
            + (largo > MAXIMO_DEFINICION ? ` · pasa del máximo de ${MAXIMO_DEFINICION}` : "")
            + (largo > AVISO_DEFINICION && largo <= MAXIMO_DEFINICION ? ` · larga: mejor menos de ${AVISO_DEFINICION}` : "");
        contador.classList.toggle("did-admin-largo", largo > AVISO_DEFINICION);
        vistaPrevia(previa, cDefinicion.value);
    }

    function actualizarMiniatura() {
        const imagen = datos.imagenes.find((img) => String(img.id) === cImagen.value);
        miniatura.hidden = !imagen;
        if (imagen) miniatura.src = imagen.url_mini;
    }

    cDefinicion.addEventListener("input", actualizarPrevia);
    cImagen.addEventListener("change", actualizarMiniatura);
    actualizarPrevia();
    actualizarMiniatura();

    // Botones
    const botones = crear("div", "acciones-formulario");

    async function guardar(nuevoEstado) {
        const remite = cRemite.value.trim() ? terminoDeTexto(cRemite.value) : null;
        if (cRemite.value.trim() && !remite) {
            estado("No encuentro el término al que remite.", "error");
            return;
        }
        const cuerpo = {
            termino: cTermino.value,
            definicion: cDefinicion.value,
            simbolo: cSimbolo.value,
            ingles: cIngles.value,
            sinonimos: cSinonimos.value,
            categoria_id: cCategoria.value ? Number(cCategoria.value) : null,
            imagen_id: cImagen.value ? Number(cImagen.value) : null,
            remite_id: remite ? remite.id : null,
            relacionados,
            ampliacion: cAmpliacion.value,
            nota: cNota.value
        };
        if (cClave.value.trim()) cuerpo.clave = cClave.value.trim();
        if (nuevoEstado) cuerpo.estado = nuevoEstado;

        for (const nodo of botones.querySelectorAll("button")) nodo.disabled = true;
        try {
            const guardado = await peticionJson(
                termino ? `${RUTA}/glosario/${termino.id}` : `${RUTA}/glosario`,
                {method: termino ? "PATCH" : "POST", body: JSON.stringify(cuerpo)}
            );
            await cargarTodo();
            estadoVista.abierto = guardado.id;
            pintar();
            estado(`«${guardado.termino}» guardado (${ESTADOS[guardado.estado]}).`, "ok");
        } catch (error) {
            estado(error.message || "No se ha podido guardar.", "error");
            for (const nodo of botones.querySelectorAll("button")) nodo.disabled = false;
        }
    }

    const botonGuardar = boton("Guardar", "", () => guardar(null));
    botones.appendChild(botonGuardar);
    if (!termino || termino.estado !== "PUBLICADO") {
        botones.appendChild(boton("Guardar y publicar", "boton-secundario", () => guardar("PUBLICADO")));
    }
    if (termino && termino.estado !== "BORRADOR") {
        botones.appendChild(boton("Volver a borrador", "boton-secundario", () => guardar("BORRADOR")));
    }
    if (termino && termino.estado !== "RETIRADO") {
        botones.appendChild(boton("Retirar", "boton-secundario", () => guardar("RETIRADO")));
    }
    if (termino) {
        botones.appendChild(boton("Borrar", "boton-peligro", async () => {
            if (!window.confirm(`¿Borrar «${termino.termino}» para siempre?\n\nSi solo quieres que no se vea, mejor «Retirar».`)) return;
            try {
                await peticionAdministrativa(`${RUTA}/glosario/${termino.id}`, {method: "DELETE"});
                estadoVista.abierto = null;
                estadoVista.marcados.delete(termino.id);
                await cargarTodo();
                pintar();
                estado(`«${termino.termino}» borrado.`, "ok");
            } catch (error) {
                estado(error.message || "No se ha podido borrar.", "error");
            }
        }));
    }
    botones.appendChild(boton("Cerrar", "boton-secundario", () => {
        estadoVista.abierto = null;
        pintar();
    }));
    formulario.appendChild(botones);

    if (termino) {
        formulario.appendChild(crear(
            "p",
            "campo-ayuda",
            `Creado el ${FECHA.format(new Date(termino.fecha_creacion))}`
            + ` · actualizado el ${FECHA.format(new Date(termino.fecha_actualizacion))}`
            + (termino.fecha_publicacion ? ` · publicado el ${FECHA.format(new Date(termino.fecha_publicacion))}` : "")
            + (termino.editado ? " · tocado en Administración (la carga de tandas ya no lo pisa)" : " · tal como lo cargó Claude")
        ));
    }

    formulario.addEventListener("submit", (evento) => {
        evento.preventDefault();
        botonGuardar.click();
    });
    caja.appendChild(formulario);
}


/* ==========================================================
   REVISIÓN
   ========================================================== */

const TIPOS_AVISO = {
    ENLACE_ROTO: "Enlace a un término que no existe",
    ENLACE_BORRADOR: "Enlace a un borrador (sale sin enlace)",
    REMISION_ROTA: "Remite a un término que no existe",
    REMISION_BORRADOR: "Remite a un borrador (no se ve)",
    RELACION_BORRADOR: "«Véase también» a un borrador (no se ve)",
    SIN_DEFINICION: "Sin definición",
    SIN_CATEGORIA: "Sin categoría",
    LARGA: "Definición larga",
    DUPLICADO: "Duplicado"
};


function pintarRevision() {
    const caja = panel("revision");
    vaciar(caja);

    const recargar = boton("Volver a revisar", "boton-secundario", async () => {
        try {
            await cargarRevision();
            pintarRevision();
        } catch (error) {
            estado(error.message || "No se ha podido revisar.", "error");
        }
    });
    const acciones = crear("div", "acciones");
    acciones.appendChild(recargar);
    caja.appendChild(acciones);

    if (!datos.avisos.length) {
        caja.appendChild(crear("div", "lista-vacia", "Nada que revisar: todo en orden."));
        return;
    }

    const grupos = new Map();
    for (const aviso of datos.avisos) {
        if (!grupos.has(aviso.tipo)) grupos.set(aviso.tipo, []);
        grupos.get(aviso.tipo).push(aviso);
    }

    caja.appendChild(crear("p", "did-admin-contadores", `${datos.avisos.length} avisos en ${grupos.size} tipos.`));

    for (const [tipo, avisos] of grupos) {
        const detalle = crear("details", "did-admin-grupo");
        detalle.open = ["ENLACE_ROTO", "REMISION_ROTA", "SIN_DEFINICION", "SIN_CATEGORIA", "DUPLICADO"].includes(tipo);
        detalle.appendChild(crear("summary", null, `${TIPOS_AVISO[tipo] || tipo} · ${avisos.length}`));
        const lista = crear("ul", "did-admin-avisos");
        for (const aviso of avisos) {
            const linea = crear("li");
            const abrir = crear("button", "did-admin-abrir", aviso.termino);
            abrir.type = "button";
            abrir.addEventListener("click", () => abrirFicha(aviso.termino_id));
            linea.appendChild(abrir);
            linea.appendChild(document.createTextNode(` · ${aviso.texto}`));
            lista.appendChild(linea);
        }
        detalle.appendChild(lista);
        caja.appendChild(detalle);
    }
}


/* ==========================================================
   CATEGORÍAS
   ========================================================== */

function pintarCategorias() {
    const caja = panel("categorias");
    vaciar(caja);

    caja.appendChild(crear(
        "p",
        "modulo-intro",
        "Cada término lleva una sola categoría, por la que se filtra en la web. Una categoría con términos no se puede borrar: pásalos antes a otra."
    ));

    const contenedor = crear("div", "tabla-contenedor");
    const tabla = crear("table", "did-admin-tabla");
    const cabeza = crear("tr");
    for (const texto of ["Orden", "Nombre", "Clave", "Descripción", "Términos", ""]) cabeza.appendChild(crear("th", null, texto));
    const thead = crear("thead");
    thead.appendChild(cabeza);
    tabla.appendChild(thead);
    const cuerpo = crear("tbody");

    function filaCategoria(categoria) {
        const fila = crear("tr");
        const orden = entrada(categoria?.orden ?? "", {tipo: "number"});
        orden.classList.add("did-admin-corto");
        const nombre = entrada(categoria?.nombre, {maximo: 80});
        const claveCategoria = entrada(categoria?.clave, {maximo: 40, marcador: "Se saca del nombre"});
        const descripcion = entrada(categoria?.descripcion, {maximo: 300});
        for (const control of [orden, nombre, claveCategoria, descripcion]) {
            const celda = crear("td");
            celda.appendChild(control);
            fila.appendChild(celda);
        }
        fila.appendChild(crear("td", null, categoria ? String(categoria.terminos) : ""));
        const celdaAcciones = crear("td", "did-admin-celda-acciones");
        celdaAcciones.appendChild(boton(categoria ? "Guardar" : "Añadir", "boton-mini", async () => {
            const cuerpoPeticion = {nombre: nombre.value, descripcion: descripcion.value};
            if (claveCategoria.value.trim()) cuerpoPeticion.clave = claveCategoria.value.trim();
            if (orden.value !== "") cuerpoPeticion.orden = Number(orden.value);
            try {
                await peticionJson(categoria ? `${RUTA}/categorias/${categoria.id}` : `${RUTA}/categorias`, {
                    method: categoria ? "PATCH" : "POST",
                    body: JSON.stringify(cuerpoPeticion)
                });
                await cargarTodo();
                pintarCategorias();
                estado(categoria ? "Categoría guardada." : "Categoría añadida.", "ok");
            } catch (error) {
                estado(error.message || "No se ha podido guardar la categoría.", "error");
            }
        }));
        if (categoria) {
            const borrar = boton("Borrar", "boton-peligro boton-mini", async () => {
                if (!window.confirm(`¿Borrar la categoría «${categoria.nombre}»?`)) return;
                try {
                    await peticionAdministrativa(`${RUTA}/categorias/${categoria.id}`, {method: "DELETE"});
                    await cargarTodo();
                    pintarCategorias();
                    estado("Categoría borrada.", "ok");
                } catch (error) {
                    estado(error.message || "No se ha podido borrar la categoría.", "error");
                }
            });
            borrar.disabled = categoria.terminos > 0;
            celdaAcciones.appendChild(borrar);
        }
        fila.appendChild(celdaAcciones);
        return fila;
    }

    for (const categoria of datos.categorias) cuerpo.appendChild(filaCategoria(categoria));
    cuerpo.appendChild(filaCategoria(null));
    tabla.appendChild(cuerpo);
    contenedor.appendChild(tabla);
    caja.appendChild(contenedor);
}


/* ==========================================================
   IMÁGENES
   ========================================================== */

function pintarImagenes() {
    const caja = panel("imagenes");
    vaciar(caja);

    caja.appendChild(crear(
        "p",
        "modulo-intro",
        "Dibujos propios (SVG con el estilo de la web, en assets/didactica/glosario/) y fotos de nuestras cámaras o con licencia libre. "
        + "Una foto con licencia libre necesita autor, licencia y el enlace del original. Un mismo dibujo puede servir a varios términos."
    ));

    const rejilla = crear("div", "did-admin-imagenes");
    if (!datos.imagenes.length) rejilla.appendChild(crear("div", "lista-vacia", "Todavía no hay imágenes."));
    for (const imagen of datos.imagenes) rejilla.appendChild(tarjetaImagen(imagen));
    caja.appendChild(rejilla);

    // Subir una foto
    const foto = crear("form", "did-admin-formulario");
    foto.appendChild(crear("h3", "panel-titulo", "Subir una foto"));
    const g = crear("div", "formulario-grid");
    const archivo = crear("input");
    archivo.type = "file";
    archivo.accept = "image/jpeg,image/png,image/webp";
    const tipo = desplegable([["FOTO_CAMARA", TIPOS_IMAGEN.FOTO_CAMARA], ["FOTO_LIBRE", TIPOS_IMAGEN.FOTO_LIBRE]], "FOTO_CAMARA");
    const claveFoto = entrada("", {maximo: 80, marcador: "halo-los-llanos (opcional)"});
    const pieFoto = entrada("", {maximo: 300});
    const autor = entrada("", {maximo: 160, marcador: "MeteoArchidona si es de nuestras cámaras"});
    const licencia = entrada("", {maximo: 80, marcador: "CC BY 4.0, CC BY-SA 4.0, dominio público…"});
    const fuente = entrada("", {tipo: "url", maximo: 500, marcador: "https://… (página del original)"});
    g.appendChild(campo("Fichero", archivo, {ancho: true, ayuda: "JPG, PNG o WebP; se guarda en WebP de 1.600 px."}));
    g.appendChild(campo("Tipo", tipo));
    g.appendChild(campo("Clave", claveFoto));
    g.appendChild(campo("Pie (también texto alternativo)", pieFoto, {ancho: true}));
    g.appendChild(campo("Autor", autor));
    g.appendChild(campo("Licencia", licencia));
    g.appendChild(campo("Fuente", fuente, {ancho: true}));
    foto.appendChild(g);
    const acciones = crear("div", "acciones-formulario");
    const subir = boton("Subir foto", "", null);
    subir.type = "submit";
    acciones.appendChild(subir);
    foto.appendChild(acciones);
    foto.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        if (!archivo.files.length) {
            estado("Elige la foto.", "error");
            return;
        }
        const formulario = new FormData();
        formulario.append("archivo", archivo.files[0]);
        formulario.append("tipo", tipo.value);
        for (const [nombre, control] of [["clave", claveFoto], ["pie", pieFoto], ["autor", autor], ["licencia", licencia], ["fuente", fuente]]) {
            if (control.value.trim()) formulario.append(nombre, control.value.trim());
        }
        subir.disabled = true;
        try {
            await peticionJson(`${RUTA}/imagenes/foto`, {method: "POST", body: formulario});
            await cargarTodo();
            pintarImagenes();
            estado("Foto subida.", "ok");
        } catch (error) {
            estado(error.message || "No se ha podido subir la foto.", "error");
            subir.disabled = false;
        }
    });
    caja.appendChild(foto);

    // Dar de alta un dibujo
    const dibujo = crear("form", "did-admin-formulario");
    dibujo.appendChild(crear("h3", "panel-titulo", "Dar de alta un dibujo"));
    const gd = crear("div", "formulario-grid");
    const archivoSvg = entrada("", {maximo: 120, marcador: "frentes.svg"});
    const claveDibujo = entrada("", {maximo: 80, marcador: "Se saca del nombre del fichero"});
    const pieDibujo = entrada("", {maximo: 300});
    gd.appendChild(campo("Fichero SVG de la web", archivoSvg, {ayuda: "Tiene que estar ya en assets/didactica/glosario/ (lo sube Claude con la web)."}));
    gd.appendChild(campo("Clave", claveDibujo));
    gd.appendChild(campo("Pie (también texto alternativo)", pieDibujo, {ancho: true}));
    dibujo.appendChild(gd);
    const accionesDibujo = crear("div", "acciones-formulario");
    const alta = boton("Dar de alta", "", null);
    alta.type = "submit";
    accionesDibujo.appendChild(alta);
    dibujo.appendChild(accionesDibujo);
    dibujo.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const cuerpo = {archivo: archivoSvg.value.trim(), pie: pieDibujo.value};
        if (claveDibujo.value.trim()) cuerpo.clave = claveDibujo.value.trim();
        try {
            await peticionJson(`${RUTA}/imagenes`, {method: "POST", body: JSON.stringify(cuerpo)});
            await cargarTodo();
            pintarImagenes();
            estado("Dibujo dado de alta.", "ok");
        } catch (error) {
            estado(error.message || "No se ha podido dar de alta el dibujo.", "error");
        }
    });
    caja.appendChild(dibujo);
}


function tarjetaImagen(imagen) {
    const tarjeta = crear("div", "did-admin-imagen");
    const img = crear("img");
    img.src = imagen.url_mini;
    img.alt = imagen.pie || imagen.clave;
    img.loading = "lazy";
    tarjeta.appendChild(img);
    tarjeta.appendChild(crear("strong", null, imagen.clave));
    tarjeta.appendChild(crear("span", "campo-ayuda", `${TIPOS_IMAGEN[imagen.tipo] || imagen.tipo} · ${imagen.terminos} términos`));

    const pieImagen = entrada(imagen.pie, {maximo: 300, marcador: "Pie"});
    const autor = entrada(imagen.autor, {maximo: 160, marcador: "Autor"});
    const licencia = entrada(imagen.licencia, {maximo: 80, marcador: "Licencia"});
    const fuente = entrada(imagen.fuente, {tipo: "url", maximo: 500, marcador: "Fuente (https://…)"});
    for (const control of [pieImagen, autor, licencia, fuente]) {
        control.setAttribute("aria-label", control.placeholder);
        tarjeta.appendChild(control);
    }

    const acciones = crear("div", "acciones");
    acciones.appendChild(boton("Guardar", "boton-mini", async () => {
        try {
            await peticionJson(`${RUTA}/imagenes/${imagen.id}`, {
                method: "PATCH",
                body: JSON.stringify({pie: pieImagen.value, autor: autor.value, licencia: licencia.value, fuente: fuente.value})
            });
            await cargarTodo();
            pintarImagenes();
            estado("Imagen guardada.", "ok");
        } catch (error) {
            estado(error.message || "No se ha podido guardar la imagen.", "error");
        }
    }));
    acciones.appendChild(boton("Borrar", "boton-peligro boton-mini", async () => {
        const aviso = imagen.terminos ? `\n\nLa usan ${imagen.terminos} términos: se quedarán sin imagen.` : "";
        if (!window.confirm(`¿Borrar la imagen «${imagen.clave}»?${aviso}`)) return;
        try {
            await peticionAdministrativa(`${RUTA}/imagenes/${imagen.id}`, {method: "DELETE"});
            await cargarTodo();
            pintarImagenes();
            estado("Imagen borrada.", "ok");
        } catch (error) {
            estado(error.message || "No se ha podido borrar la imagen.", "error");
        }
    }));
    tarjeta.appendChild(acciones);
    return tarjeta;
}


/* ==========================================================
   ENTRADA
   ========================================================== */

export async function cargarDidactica() {
    if (!montado) {
        montarEsqueleto();
    }
    await cargarTodo();
    await abrirVista(estadoVista.vista);
}


export function configurarEventosDidactica() {
    if (configurado) return;
    configurado = true;

    $("botonRecargarDidactica").addEventListener("click", async () => {
        try {
            await cargarDidactica();
            estado("Actualizado.", "ok");
        } catch (error) {
            estado(error.message || "No se ha podido cargar.", "error");
        }
    });
}


/* Fin de fichero: js/administracion/didactica.js */
