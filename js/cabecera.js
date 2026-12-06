/*
 * MeteoArchidona
 * Cabecera común
 *
 * Monta la cabecera de componentes/cabecera.html en el
 * <div id="cabecera"> de cada página, adapta la identidad visual a
 * la sección activa, marca su enlace y pone el reloj en marcha.
 *
 * La sección se lee de <body data-seccion="...">, que tiene que
 * coincidir con el data-seccion del enlace correspondiente.
 *
 * Antes esto vivía en index.html, cuando el sitio era una sola página
 * con las secciones dentro de iframes. Ahora cada sección es una
 * página de verdad con su propia dirección.
 */


/*
 * Todo va dentro de una función anónima para no dejar nada en el
 * ámbito global. No es manía: js/administracion.js tiene su propio
 * actualizarReloj —el de la caducidad de la sesión— y, al cargarse
 * después, se quedaba con el nombre. El reloj de la cabecera se
 * paraba en --:-- en esa página.
 */

(function () {

"use strict";



const RUTA_CABECERA =
    "/componentes/cabecera.html?v=20261206-menu1";


/* ==========================================================
   RELOJ
   ========================================================== */


function actualizarReloj() {

    const ahora = new Date();

    const fecha = document.getElementById("fecha-actual");

    const reloj = document.getElementById("reloj-actual");


    if (fecha) {

        fecha.textContent = ahora.toLocaleDateString("es-ES");

    }


    if (reloj) {

        reloj.textContent = ahora.toLocaleTimeString(
            "es-ES",
            {
                hour: "2-digit",
                minute: "2-digit"
            }
        );

    }

}


/* ==========================================================
   MONTAJE
   ========================================================== */


function marcarSeccionActual() {

    const seccion = document.body.dataset.seccion;

    if (!seccion) {

        return;

    }


    const enlace = document.querySelector(
        `.navegacion a[data-seccion="${seccion}"]`
    );


    if (enlace) {

        enlace.classList.add("activo");

        enlace.setAttribute("aria-current", "page");

        // Menú agrupado: también se marca el botón del grupo.
        enlace
            .closest(".menu-grupo")
            ?.querySelector(".menu-grupo-boton")
            ?.classList.add("activo");

    }

}


/* ==========================================================
   MENÚ AGRUPADO
   ========================================================== */

/*
 * Mario, 6-12-2026: las secciones van en grupos que se abren al pulsar
 * (y, en el ordenador, también al pasar el ratón: eso lo hace el CSS).
 * Solo uno abierto a la vez; Escape o un clic fuera lo cierran.
 */
function abrirGrupo(grupo, abierto) {

    grupo.classList.toggle("abierto", abierto);

    grupo
        .querySelector(".menu-grupo-boton")
        ?.setAttribute("aria-expanded", String(abierto));

}


function cerrarGrupos(excepto = null) {

    document
        .querySelectorAll(".navegacion .menu-grupo.abierto")
        .forEach((grupo) => {

            if (grupo !== excepto) {

                abrirGrupo(grupo, false);

            }

        });

}


function configurarGrupos() {

    const menu = document.getElementById("navegacion-principal");

    if (!menu || !menu.querySelector(".menu-grupo")) {

        return;

    }

    menu.addEventListener("click", (evento) => {

        const boton = evento.target.closest(".menu-grupo-boton");

        if (!boton) {

            return;

        }

        const grupo = boton.closest(".menu-grupo");

        cerrarGrupos(grupo);

        abrirGrupo(grupo, !grupo.classList.contains("abierto"));

    });

    document.addEventListener("keydown", (evento) => {

        if (evento.key !== "Escape") {

            return;

        }

        const abierto = menu.querySelector(".menu-grupo.abierto");

        if (abierto) {

            abrirGrupo(abierto, false);

            abierto.querySelector(".menu-grupo-boton")?.focus();

        }

    });

    // Un clic fuera del menú cierra el grupo abierto.
    document.addEventListener("click", (evento) => {

        if (!menu.contains(evento.target)) {

            cerrarGrupos();

        }

    });

    // Con el tabulador: al salir del grupo, se cierra.
    menu.addEventListener("focusout", (evento) => {

        const grupo = evento.target.closest(".menu-grupo");

        if (grupo && !grupo.contains(evento.relatedTarget)) {

            abrirGrupo(grupo, false);

        }

    });

}


/*
 * Un grupo cuyas secciones están todas escondidas (lanzamientos que no
 * han salido, Administración sin sesión) no se enseña: sería un botón
 * que abre un panel vacío.
 */
function actualizarGrupos() {

    document
        .querySelectorAll(".navegacion .menu-grupo")
        .forEach((grupo) => {

            const visibles = [...grupo.querySelectorAll("a[data-seccion]")]
                .filter((enlace) => !enlace.hidden
                    && getComputedStyle(enlace).display !== "none");

            grupo.hidden = visibles.length === 0;

        });

}


/*
 * «Administración» solo se enseña a los administradores (auditoría del
 * 6-12-2026: anunciaba la puerta a todo el mundo). Lo dice la API en
 * /lanzamientos, que js/lanzamientos.js acaba de leer y guardar.
 */
function mostrarAdministracion() {

    let administrador = false;

    try {

        administrador = Boolean(
            JSON.parse(window.localStorage.getItem("ma_lanzamientos") || "null")
                ?.administrador
        );

    } catch (error) {

        administrador = false;

    }

    document
        .querySelectorAll(".navegacion a[data-solo-admin]")
        .forEach((enlace) => {

            enlace.hidden = !(administrador
                || document.body.dataset.seccion === "administracion");

        });

    document
        .querySelectorAll('#pie-secciones a[data-seccion="administracion"]')
        .forEach((enlace) => {

            enlace.closest("li").hidden = !administrador;

        });

}


function configurarLogotipoSeccion() {

    const logo =
        document.querySelector(
            ".marca-logo"
        );


    if (!logo) {

        return;

    }


    const seccion =
        document.body.dataset.seccion;


    logo.src =
        seccion === "en-vivo"
            ? "/assets/logo-camaras-cabecera.png?v=20261101-nieve"
            : "/assets/logo-cabecera.png?v=20261101-nieve";

}


function recogerControlesDePagina() {

    /*
     * Los controles propios de una página —hoy solo el botón de
     * cerrar sesión de Administración— se declaran en su HTML con
     * data-en-cabecera y se traen aquí al montar.
     *
     * No van en componentes/cabecera.html porque tienen que existir
     * desde el primer momento: js/administracion.js busca su botón
     * por id nada más arrancar, y la cabecera llega después.
     */

    const hueco = document.getElementById("cabecera-acciones");

    if (!hueco) {

        return;

    }


    document
        .querySelectorAll("[data-en-cabecera]")
        .forEach((control) => hueco.appendChild(control));

}


/* ==========================================================
   MENÚ DESPLEGABLE (MÓVIL)
   ========================================================== */


/*
 * En pantallas de hasta 1050 px el menú se esconde tras un botón para
 * que la cabecera no se coma media pantalla. Aquí solo se cambia la
 * clase .menu-abierto y el aria-expanded; lo que se ve lo decide
 * css/cabecera.css, así que en escritorio el botón ni aparece.
 */

const ANCHO_MENU_MOVIL = 1050;


function configurarMenu() {

    const cabecera = document.querySelector(".cabecera");

    const boton = document.querySelector(".boton-menu");

    const menu = document.getElementById("navegacion-principal");


    if (!cabecera || !boton || !menu) {

        return;

    }


    function abrir(abierto) {

        cabecera.classList.toggle("menu-abierto", abierto);

        boton.setAttribute("aria-expanded", String(abierto));

        boton.setAttribute(
            "aria-label",
            abierto ? "Cerrar menú" : "Abrir menú"
        );

    }


    boton.addEventListener("click", () => {

        abrir(!cabecera.classList.contains("menu-abierto"));

    });


    // Al elegir una sección se navega; no tiene sentido dejarlo abierto.
    menu.addEventListener("click", (evento) => {

        if (evento.target.closest("a")) {

            abrir(false);

        }

    });


    // Escape lo cierra y devuelve el foco al botón.
    document.addEventListener("keydown", (evento) => {

        if (
            evento.key === "Escape"
            && cabecera.classList.contains("menu-abierto")
        ) {

            abrir(false);

            boton.focus();

        }

    });


    // Tocar fuera de la cabecera también lo cierra.
    document.addEventListener("click", (evento) => {

        if (
            cabecera.classList.contains("menu-abierto")
            && !cabecera.contains(evento.target)
        ) {

            abrir(false);

        }

    });


    // Si se gira el móvil o se ensancha la ventana a escritorio, se
    // cierra: ahí el menú ya está a la vista y la clase sobra.
    window.addEventListener("resize", () => {

        if (window.innerWidth > ANCHO_MENU_MOVIL) {

            abrir(false);

        }

    });

}


/* ==========================================================
   PIE COMÚN
   ========================================================== */


const RUTA_PIE = "/componentes/pie.html";

const RUTA_CUENTA_CSS = "/css/cuenta.css?v=20261026-cuenta3";

const RUTA_CUENTA_JS = "/js/cuenta.js?v=20261126-jornadas1";

const RUTA_DISTINTIVO_CSS = "/css/distintivo.css?v=20261103-distintivo1";

const RUTA_DISTINTIVO_JS = "/js/distintivo.js?v=20261103-distintivo1";
const RUTA_CONTADOR_JS = "/js/componentes/contador-visitas.js?v=20261106-contador5";

const RUTA_SALUD_CSS = "/css/salud-publica.css?v=20261110-salud1";

const RUTA_SALUD_JS = "/js/salud-publica.js?v=20261110-salud1";

const RUTA_LANZAMIENTOS_CSS = "/css/lanzamientos.css?v=20261115-lanzamientos1";

const RUTA_LANZAMIENTOS_JS = "/js/lanzamientos.js?v=20261115-lanzamientos2";

const RUTA_MI_WEB_JS = "/js/mi-web/menu.js?v=20261206-menu1";


/*
 * Monta componentes/pie.html en el <div id="pie"> de la página, si lo
 * tiene: Observaciones no lo lleva a propósito, porque su mapa ocupa
 * la pantalla entera.
 *
 * La lista de secciones se copia del menú de la cabecera ya montada,
 * así que se mantiene en un solo sitio. Si la cabecera no llegó a
 * cargar, esa columna se oculta en vez de salir vacía.
 */
async function montarPie() {

    const hueco = document.getElementById("pie");

    if (!hueco) {

        return;

    }


    try {

        const respuesta = await fetch(RUTA_PIE);

        if (!respuesta.ok) {

            throw new Error(`El pie respondió ${respuesta.status}`);

        }

        hueco.innerHTML = await respuesta.text();

    } catch (error) {

        // Sin pie la página sigue siendo usable: no se inventa uno.
        console.error("No se ha podido cargar el pie:", error);

        return;

    }


    const anio = document.getElementById("pie-anio");

    if (anio) {

        anio.textContent = String(new Date().getFullYear());

    }


    const lista = document.getElementById("pie-secciones");

    const enlaces = document.querySelectorAll(".navegacion a[data-seccion]");

    if (!lista) {

        return;

    }

    if (!enlaces.length) {

        lista.closest(".pie-sitio-columna")?.setAttribute("hidden", "");

        return;

    }


    enlaces.forEach((original) => {

        const enlace = document.createElement("a");

        enlace.href = original.getAttribute("href");

        // En el menú agrupado el enlace lleva nombre y explicación; al pie
        // solo va el nombre.
        enlace.textContent = (
            original.querySelector(".menu-enlace-nombre") || original
        ).textContent.trim();

        // Para que js/lanzamientos.js esconda también aquí lo que no ha salido.
        enlace.dataset.seccion = original.dataset.seccion;

        if (original.getAttribute("aria-current") === "page") {

            enlace.setAttribute("aria-current", "page");

        }

        const elemento = document.createElement("li");

        // Las secciones privadas (Orquídeas) llegan escondidas, como en el menú.
        if (original.dataset.privada) {

            enlace.dataset.privada = original.dataset.privada;

            elemento.hidden = original.hidden;

        }

        // Administración, igual: escondida hasta saber si es administrador.
        if (original.hasAttribute("data-solo-admin")) {

            elemento.hidden = original.hidden;

        }

        elemento.appendChild(enlace);

        lista.appendChild(elemento);

    });

}


/*
 * Los botones de cuenta (js/cuenta.js) se cargan desde aquí y no desde
 * cada página: así las seis páginas no tienen que saber de ellos y la
 * cabecera sigue siendo el único sitio que los conoce.
 */
function cargarCuenta() {

    const hoja = document.createElement("link");

    hoja.rel = "stylesheet";

    hoja.href = RUTA_CUENTA_CSS;

    document.head.appendChild(hoja);

    const guion = document.createElement("script");

    guion.src = RUTA_CUENTA_JS;

    guion.defer = true;

    document.head.appendChild(guion);

}


/*
 * El distintivo (lazo o monigote bajo el logotipo, js/distintivo.js) se
 * carga igual que la cuenta: desde aquí, para las seis páginas a la vez.
 */
function cargarDistintivo() {

    const hoja = document.createElement("link");

    hoja.rel = "stylesheet";

    hoja.href = RUTA_DISTINTIVO_CSS;

    document.head.appendChild(hoja);

    const guion = document.createElement("script");

    guion.src = RUTA_DISTINTIVO_JS;

    guion.defer = true;

    document.head.appendChild(guion);

}


/*
 * Contador de visitas de la cabecera (José, 6-11-2026). Es un módulo,
 * así que se trae con import(); si falla, la cabecera sigue igual.
 */
function cargarContador() {

    const hueco = document.querySelector(
        '.cabecera [data-componente="contador-visitas"]'
    );

    if (!hueco) {
        return;
    }

    import(RUTA_CONTADOR_JS)
        .then((modulo) => modulo.montarContadorVisitas(hueco))
        .catch((error) => {
            console.error("No se ha podido cargar el contador de visitas:", error);
        });
}


/*
 * Salud de las estaciones (José, 10-11-2026, js/salud-publica.js): el
 * semáforo de las fichas, para todos, y la franja roja de alerta para los
 * administradores. Se carga igual que la cuenta, para todas las páginas.
 */
function cargarSalud() {

    const hoja = document.createElement("link");

    hoja.rel = "stylesheet";

    hoja.href = RUTA_SALUD_CSS;

    document.head.appendChild(hoja);

    const guion = document.createElement("script");

    guion.src = RUTA_SALUD_JS;

    guion.defer = true;

    document.head.appendChild(guion);

}


/*
 * Lanzamientos escalonados (José, 15-11-2026; js/lanzamientos.js): esconde
 * lo que todavía no ha salido y pone la marca de obras el primer día.
 */
function cargarLanzamientos() {

    const hoja = document.createElement("link");

    hoja.rel = "stylesheet";

    hoja.href = RUTA_LANZAMIENTOS_CSS;

    document.head.appendChild(hoja);

    import(RUTA_LANZAMIENTOS_JS)
        .then((modulo) => modulo.aplicarLanzamientos())
        .catch((error) => {
            console.error("No se han podido aplicar los lanzamientos:", error);
        })
        .finally(() => {
            mostrarAdministracion();
            actualizarGrupos();
        });
}


/*
 * «Mi web» (José, 17-11-2026; js/mi-web/menu.js): las pestañas propias del
 * registrado en el menú. Sin sesión no pinta nada.
 */
function cargarMiWeb() {

    import(RUTA_MI_WEB_JS)
        .then((modulo) => modulo.montarMenuMiWeb())
        .catch((error) => {
            console.error("No se ha podido cargar Mi web:", error);
        });
}


/*
 * Secciones privadas (José, 25-11-2026): Orquídeas solo sale en el menú y
 * en el pie para los administradores y los amigos de las orquídeas. Lo
 * dice js/cuenta.js con su aviso «meteoarchidona:cuenta» (veOrquideas).
 */
function mostrarPrivadas(veOrquideas) {

    document
        .querySelectorAll('.navegacion a[data-privada="orquideas"]')
        .forEach((enlace) => { enlace.hidden = !veOrquideas; });

    document
        .querySelectorAll('#pie-secciones a[data-privada="orquideas"]')
        .forEach((enlace) => { enlace.closest("li").hidden = !veOrquideas; });

}


function vigilarPrivadas() {

    document.addEventListener("meteoarchidona:cuenta", (evento) => {

        mostrarPrivadas(Boolean(evento.detail?.veOrquideas));

    });

}


/*
 * Enlace «Saltar al contenido» (auditoría del 6-12-2026): el primero
 * que se alcanza con el tabulador, para no recorrer los botones del
 * menú en cada página. Solo se ve al recibir el foco. Va al <main>
 * visible (Administración tiene dos que se alternan).
 */
function ponerSaltoAlContenido() {

    if (document.querySelector(".saltar-contenido")) {

        return;

    }

    const enlace = document.createElement("a");

    enlace.className = "saltar-contenido";
    enlace.href = "#contenido";
    enlace.textContent = "Saltar al contenido";

    enlace.addEventListener("click", (evento) => {

        const destino = [...document.querySelectorAll("main")]
            .find((principal) => principal.getClientRects().length);

        if (!destino) {

            return;

        }

        evento.preventDefault();

        if (!destino.hasAttribute("tabindex")) {

            destino.setAttribute("tabindex", "-1");

        }

        destino.focus({preventScroll: true});
        destino.scrollIntoView();

    });

    document.body.prepend(enlace);

}


async function montarCabecera() {

    const hueco = document.getElementById("cabecera");


    if (!hueco) {

        return;

    }


    ponerSaltoAlContenido();


    try {

        const respuesta = await fetch(RUTA_CABECERA);

        if (!respuesta.ok) {

            throw new Error(
                `La cabecera respondió ${respuesta.status}`
            );

        }

        hueco.innerHTML = await respuesta.text();

    } catch (error) {

        /*
         * Sin cabecera no se puede navegar, así que se deja al menos
         * la vuelta a la portada en vez de dejar al visitante
         * encerrado en la página.
         */

        hueco.innerHTML =
            '<header class="cabecera">'
            + '<a href="/" class="marca-titulo">METEO<span>ARCHIDONA</span></a>'
            + "</header>";

        console.error("No se ha podido cargar la cabecera:", error);

        // El pie no depende de la cabecera: se monta igual, solo que
        // sin la columna de secciones.
        montarPie();

        return;

    }


    marcarSeccionActual();

    // Antes de cargar la cuenta, para no perder su primer aviso.
    vigilarPrivadas();

    cargarLanzamientos();

    configurarLogotipoSeccion();

    // Después de marcar la sección: el pie copia el menú ya marcado.
    montarPie();

    configurarMenu();

    configurarGrupos();

    recogerControlesDePagina();

    cargarCuenta();

    cargarMiWeb();

    cargarDistintivo();
    cargarContador();
    cargarSalud();

    /*
     * La cabecera llega después que el JS de la página, así que lo
     * que haya dentro y necesite configurarse —hoy el logotipo, que
     * es el mando de la lluvia de prueba— no estaba cuando esa
     * página repasó el documento. Se avisa para que lo repase otra
     * vez.
     */
    document.dispatchEvent(
        new CustomEvent("cabecera:montada")
    );

    actualizarReloj();

    window.setInterval(actualizarReloj, 30000);

}


montarCabecera();

})();


// Fin de fichero: js/cabecera.js