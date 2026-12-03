
/*
 * MeteoArchidona
 * Administración
 *
 * Orquestador principal de la administración modular.
 *
 * Responsabilidades:
 *
 * - conectar los distintos módulos administrativos;
 * - cargar los catálogos generales;
 * - cargar estaciones;
 * - cargar cámaras;
 * - cargar programaciones de timelapse;
 * - cargar productos timelapse y publicaciones;
 * - coordinar estaciones y simulación;
 * - inicializar efectos y manejadores de eventos;
 * - restaurar una sesión administrativa existente;
 * - limpiar los módulos al cerrar sesión;
 * - gestionar la navegación administrativa.
 *
 * Este fichero es el punto de entrada utilizado por:
 *
 *     pages/administracion.html
 *
 * La incorporación de nuevos módulos no debe alterar
 * el comportamiento de los ya existentes.
 *
 * Timelapses:
 *
 *     timelapses.js
 *         -> programaciones
 *
 *     timelapses-productos.js
 *         -> productos MP4 y publicaciones
 *
 *     timelapses-pestanas.js
 *         -> navegación Configuración / Productos
 *
 * Los controladores son independientes.
 */

import {
    $,
    estadoAdministracion,
    mostrarEstado,
    establecerCatalogos
} from "./estado.js?v=20261026-cache1";

import {
    RUTA_CATALOGOS,
    peticionJson
} from "./api.js?v=20261026-cache1";

import {
    configurarCallbacksAcceso,
    configurarEventosAcceso,
    recuperarSesion
} from "./acceso.js?v=20261104-usuarios1";

import {
    configurarCallbacksEstaciones,
    configurarEventosEstaciones,
    cargarOpcionesEstaciones,
    cargarEstaciones,
    actualizarResumenEstaciones,
    renderizarEstaciones,
    actualizarSelectReferenciaGeneral,
    seleccionarEstacion
} from "./estaciones.js?v=20261026-cache1";

import {
    cargarCamaras,
    configurarEventosCamaras,
    limpiarCamaras
} from "./camaras.js?v=20261026-cache1";

import {
    configurarEventosSimulacion,
    cargarOpcionesSimulacion,
    estacionesActualizadas,
    estacionSeleccionada,
    ocultarEditoresReglas
} from "./simulacion.js?v=20261026-cache1";

import {
    configurarEventosWeatherlink,
    limpiarWeatherlink
} from "./weatherlink.js?v=20261026-cache1";

import {
    configurarEventosEumetsat,
    limpiarEumetsat
} from "./eumetsat.js?v=20261026-cache1";

import {
    configurarEventosSql,
    limpiarSql
} from "./sql.js?v=20261026-cache1";

import {
    configurarPestanasTimelapses
} from "./timelapses-pestanas.js?v=20261026-cache1";


/* ==========================================================
   ESTADO DEL MÓDULO DE PROGRAMACIONES TIMELAPSE
   ========================================================== */

/*
 * Las programaciones se cargan diferidamente.
 *
 * Mientras no exista el panel modulo-timelapses,
 * no se intenta importar timelapses.js.
 *
 * Conservamos la promesa para evitar importaciones
 * duplicadas durante recargas administrativas.
 */

let moduloTimelapses = null;

let promesaModuloTimelapses = null;


/* ==========================================================
   ESTADO DEL MÓDULO DE PRODUCTOS TIMELAPSE
   ========================================================== */

/*
 * Los productos MP4 y sus publicaciones utilizan
 * un componente administrativo independiente.
 *
 * No reutilizan el controlador de programaciones.
 *
 * El componente HTML se obtiene dinámicamente:
 *
 *     /componentes/admin-timelapses-productos.html
 *
 * Su JavaScript se importa únicamente cuando
 * existe el módulo administrativo de timelapses.
 */

let moduloProductosTimelapse = null;

let promesaModuloProductosTimelapse = null;


/* ==========================================================
   ESTADO DEL MÓDULO DE PATRULLAS
   ========================================================== */

/*
 * Mismo esquema que las programaciones de timelapse:
 * patrullas.js solo se importa si existe modulo-patrullas.
 */

let moduloPatrullas = null;

let promesaModuloPatrullas = null;

/*
 * configuracion.js (parámetros de la web) solo se importa si existe
 * modulo-configuracion.
 */

let moduloConfiguracion = null;

/*
 * usuarios.js (Administración → Usuarios) solo se importa si existe
 * modulo-usuarios.
 */
let moduloUsuarios = null;

let promesaModuloUsuarios = null;

let promesaModuloConfiguracion = null;


/* ==========================================================
   ESTADO DEL MÓDULO DE ESTADÍSTICAS
   ========================================================== */

/*
 * estadisticas.js (configurador y visor) solo se importa si existe
 * modulo-estadisticas.
 */

let moduloEstadisticas = null;

let promesaModuloEstadisticas = null;


/* ==========================================================
   NAVEGACIÓN ENTRE MÓDULOS
   ========================================================== */

/*
 * Cada apartado ocupa la pantalla entera y tiene su propia dirección
 * (administracion#patrullas, #sql...). El índice (resumen) muestra el
 * menú; dentro de un apartado se oculta el menú y aparece la barra
 * «← Administración». Así funcionan «atrás», los favoritos y abrir un
 * apartado en otra pestaña.
 */

function moduloExiste(
    nombre
){
    return Boolean(
        nombre
        &&
        /^[a-z-]+$/.test(nombre)
        &&
        $(`modulo-${nombre}`)
    );
}


function moduloDesdeDireccion(){

    const nombre =
        window.location.hash.replace("#", "");

    return moduloExiste(nombre)
        ? nombre
        : "resumen";

}


function tituloModulo(
    nombre
){

    const enlace =
        document.querySelector(
            `.modulo-boton[data-modulo="${nombre}"]`
        );

    return (enlace?.textContent || nombre).trim();

}


export function activarModulo(
    nombre,
    {actualizarDireccion = true} = {}
){

    if(!moduloExiste(nombre)){
        nombre = "resumen";
    }

    document.querySelectorAll(
        ".modulo"
    ).forEach(
        modulo=>
            modulo.classList.toggle(
                "activo",
                modulo.id
                ===
                `modulo-${nombre}`
            )
    );

    document.querySelectorAll(
        ".modulo-boton"
    ).forEach(
        boton=>
            boton.classList.toggle(
                "activo",
                boton.dataset.modulo
                ===
                nombre
            )
    );

    const enApartado =
        nombre !== "resumen";

    $("panelAdministracion")
        ?.classList.toggle("en-modulo", enApartado);

    const barra =
        $("barraModulo");

    if(barra){
        barra.hidden = !enApartado;
        barra.classList.toggle("oculto", !enApartado);
    }

    const titulo =
        $("tituloModuloActual");

    if(titulo){
        titulo.textContent = enApartado ? tituloModulo(nombre) : "";
    }

    if(actualizarDireccion){

        const deseado =
            enApartado ? `#${nombre}` : "";

        if(window.location.hash !== deseado){
            history.pushState(
                null,
                "",
                `${window.location.pathname}${window.location.search}${deseado}`
            );
        }

    }

    window.scrollTo(0, 0);

}


function seguirDireccion(){

    activarModulo(
        moduloDesdeDireccion(),
        {actualizarDireccion: false}
    );

}


/* ==========================================================
   CATÁLOGOS
   ========================================================== */

async function cargarCatalogos(){

    const datos =
        await peticionJson(
            RUTA_CATALOGOS
        );

    establecerCatalogos(
        datos
    );

    cargarOpcionesEstaciones();

    cargarOpcionesSimulacion();

    return estadoAdministracion.catalogos;

}


/* ==========================================================
   CÁMARAS
   ========================================================== */

async function cargarModuloCamaras(){

    /*
     * La carga del módulo de cámaras es independiente.
     *
     * Un fallo específico no debe bloquear
     * el resto de Administración.
     */

    if(
        !$("modulo-camaras")
    ){
        return;
    }

    try{

        await cargarCamaras();

    }catch(error){

        console.error(
            "No se ha podido cargar Administración de Cámaras.",
            error
        );

        /*
         * cargarCamaras informa del error dentro
         * del panel administrativo correspondiente.
         */

    }

}


/* ==========================================================
   IMPORTACIÓN DIFERIDA DE PROGRAMACIONES
   ========================================================== */

async function obtenerModuloTimelapses(){

    /*
     * No importamos el módulo si la página
     * no contiene su sección administrativa.
     */

    if(
        !$("modulo-timelapses")
    ){
        return null;
    }

    if(
        promesaModuloTimelapses === null
    ){

        promesaModuloTimelapses = import(
            "./timelapses.js?v=20261029-una-vez1"
        );

    }

    try{

        moduloTimelapses =
            await promesaModuloTimelapses;

        return moduloTimelapses;

    }catch(error){

        /*
         * Permite reintentar la carga si falló
         * por una incidencia temporal.
         */

        promesaModuloTimelapses = null;

        moduloTimelapses = null;

        throw error;

    }

}


/* ==========================================================
   CARGA ADMINISTRATIVA DE PROGRAMACIONES
   ========================================================== */

async function cargarModuloTimelapses(){

    if(
        !$("modulo-timelapses")
    ){
        return;
    }

    try{

        const modulo =
            await obtenerModuloTimelapses();

        if(!modulo){
            return;
        }

        /*
         * El módulo proporciona sus propios eventos.
         *
         * La configuración es idempotente para evitar
         * registrar eventos duplicados durante recargas.
         */

        modulo.configurarEventosTimelapses();

        /*
         * Consulta:
         *
         * GET /admin/timelapses/programaciones
         *
         * La carga de cámaras y presets específicos
         * corresponde a timelapses.js.
         */

        await modulo.cargarTimelapses();

    }catch(error){

        console.error(
            "No se ha podido cargar Administración de Timelapses.",
            error
        );

        mostrarEstado(
            $("estadoTimelapses"),
            error.message
            ||
            "No se han podido cargar las programaciones de timelapse.",
            "error"
        );

        /*
         * La incidencia permanece aislada.
         *
         * Los demás módulos administrativos
         * deben continuar funcionando.
         */

    }

}


/* ==========================================================
   ESTADÍSTICAS
   ========================================================== */

async function cargarModuloEstadisticas(){

    if(!$("modulo-estadisticas")){
        return;
    }

    try{
        if(promesaModuloEstadisticas === null){
            promesaModuloEstadisticas = import(
                "./estadisticas.js?v=20261027-estadisticas1"
            );
        }

        moduloEstadisticas = await promesaModuloEstadisticas;
        moduloEstadisticas.configurarEventosEstadisticas();
        await moduloEstadisticas.cargarEstadisticas();

    }catch(error){
        promesaModuloEstadisticas = null;
        console.error(
            "No se ha podido cargar Administración de Estadísticas.",
            error
        );
        mostrarEstado(
            $("estadoEstadisticas"),
            error.message
            ||
            "No se ha podido cargar el configurador de estadísticas.",
            "error"
        );
    }

}


/* ==========================================================
   PATRULLAS
   ========================================================== */

async function obtenerModuloPatrullas(){

    if(!$("modulo-patrullas")){
        return null;
    }

    if(promesaModuloPatrullas === null){
        promesaModuloPatrullas = import(
            "./patrullas.js?v=20261108-preset1"
        );
    }

    try{
        moduloPatrullas = await promesaModuloPatrullas;
        return moduloPatrullas;
    }catch(error){
        promesaModuloPatrullas = null;
        moduloPatrullas = null;
        throw error;
    }

}


async function cargarModuloPatrullas(){

    if(!$("modulo-patrullas")){
        return;
    }

    try{
        const modulo = await obtenerModuloPatrullas();
        if(!modulo){
            return;
        }
        modulo.configurarEventosPatrullas();
        await modulo.cargarPatrullas();
    }catch(error){
        console.error(
            "No se ha podido cargar Administración de Patrullas.",
            error
        );
        mostrarEstado(
            $("estadoPatrullas"),
            error.message
            ||
            "No se han podido cargar las patrullas.",
            "error"
        );
    }

}


/* ==========================================================
   CONFIGURACIÓN
   ========================================================== */

async function obtenerModuloConfiguracion(){

    if(!$("modulo-configuracion")){
        return null;
    }

    if(promesaModuloConfiguracion === null){
        promesaModuloConfiguracion = import(
            "./configuracion.js?v=20261120-zonas4"
        );
    }

    try{
        moduloConfiguracion = await promesaModuloConfiguracion;
        return moduloConfiguracion;
    }catch(error){
        promesaModuloConfiguracion = null;
        moduloConfiguracion = null;
        throw error;
    }

}


async function cargarModuloConfiguracion(){

    if(!$("modulo-configuracion")){
        return;
    }

    try{
        const modulo = await obtenerModuloConfiguracion();
        if(!modulo){
            return;
        }
        modulo.configurarEventosConfiguracion();
        await modulo.cargarConfiguracion();
    }catch(error){
        console.error(
            "No se ha podido cargar la Configuración.",
            error
        );
        mostrarEstado(
            $("estadoConfiguracion"),
            error.message
            ||
            "No se ha podido cargar la configuración.",
            "error"
        );
    }

}


/* ==========================================================
   USUARIOS
   ========================================================== */

async function obtenerModuloUsuarios(){

    if(!$("modulo-usuarios")){
        return null;
    }

    if(promesaModuloUsuarios === null){
        promesaModuloUsuarios = import(
            "./usuarios.js?v=20261126-jornadas1"
        );
    }

    try{
        moduloUsuarios = await promesaModuloUsuarios;
        return moduloUsuarios;
    }catch(error){
        promesaModuloUsuarios = null;
        moduloUsuarios = null;
        throw error;
    }

}


/* ==========================================================
   AUDITORÍA
   Consultas de la auditoría de uso, en pestañas; la primera,
   «Visitas» (José, 6-11-2026). auditoria.js solo se importa si
   existe modulo-auditoria.
   ========================================================== */

let promesaModuloAuditoria = null;

let moduloAuditoria = null;

async function cargarModuloAuditoria(){

    if(!$("modulo-auditoria")){
        return;
    }

    if(promesaModuloAuditoria === null){
        promesaModuloAuditoria = import(
            "./auditoria.js?v=20261106-visitas1"
        );
    }

    try{
        moduloAuditoria = await promesaModuloAuditoria;
        moduloAuditoria.configurarEventosAuditoria();
        await moduloAuditoria.cargarVisitas();
    }catch(error){
        promesaModuloAuditoria = null;
        console.error(
            "No se ha podido cargar la Auditoría.",
            error
        );
        mostrarEstado(
            $("estadoAuditoria"),
            error.message
            ||
            "No se han podido cargar las visitas.",
            "error"
        );
    }

}


/* ==========================================================
   PROCESOS
   Pool de procesos (José, 10-11-2026; docs/procesos.md de la API).
   procesos.js solo se importa si existe modulo-procesos.
   ========================================================== */

let promesaModuloProcesos = null;

let moduloProcesos = null;

async function cargarModuloProcesos(){

    if(!$("modulo-procesos")){
        return;
    }

    if(promesaModuloProcesos === null){
        promesaModuloProcesos = import(
            "./procesos.js?v=20261120-procesos3"
        );
    }

    try{
        moduloProcesos = await promesaModuloProcesos;
        moduloProcesos.configurarEventosProcesos();
        await moduloProcesos.cargarProcesos();
    }catch(error){
        promesaModuloProcesos = null;
        console.error(
            "No se ha podido cargar el pool de procesos.",
            error
        );
        mostrarEstado(
            $("estadoProcesos"),
            error.message
            ||
            "No se han podido cargar los procesos.",
            "error"
        );
    }

}


/* ==========================================================
   SALUD DE ESTACIONES
   Semáforo, alertas y gráficas (José, 10-11-2026;
   docs/salud-estaciones.md de la API). salud.js solo se importa
   si existe modulo-salud.
   ========================================================== */

let promesaModuloSalud = null;

let moduloSalud = null;

async function cargarModuloSalud(){

    if(!$("modulo-salud")){
        return;
    }

    if(promesaModuloSalud === null){
        promesaModuloSalud = import(
            "./salud.js?v=20261110-salud1"
        );
    }

    try{
        moduloSalud = await promesaModuloSalud;
        moduloSalud.configurarEventosSalud();
        await moduloSalud.cargarSalud();
    }catch(error){
        promesaModuloSalud = null;
        console.error(
            "No se ha podido cargar la salud de las estaciones.",
            error
        );
        mostrarEstado(
            $("estadoSalud"),
            error.message
            ||
            "No se ha podido cargar la salud de las estaciones.",
            "error"
        );
    }

}


/* ==========================================================
   AVISOS (ALERTAS METEOROLÓGICAS)
   Semáforos de la portada y correcciones (José, 11-11-2026;
   docs/alertas-meteorologicas.md de la API). alertas.js solo se
   importa si existe modulo-alertas.
   ========================================================== */

let promesaModuloAlertas = null;

async function cargarModuloAlertas(){

    if(!$("modulo-alertas")){
        return;
    }

    if(promesaModuloAlertas === null){
        promesaModuloAlertas = import(
            "./alertas.js?v=20261116-polen1"
        );
    }

    try{
        const modulo = await promesaModuloAlertas;
        modulo.configurarEventosAlertas();
        await modulo.cargarAlertas();
    }catch(error){
        promesaModuloAlertas = null;
        console.error(
            "No se han podido cargar los avisos.",
            error
        );
        mostrarEstado(
            $("estadoAlertas"),
            error.message
            ||
            "No se han podido cargar los avisos.",
            "error"
        );
    }

}


/* ==========================================================
   SEQUÍA
   Escenario oficial de las unidades del Ministerio (José,
   14-11-2026; docs/agua-sequia.md de la API). sequia.js solo se
   importa si existe modulo-sequia.
   ========================================================== */

let promesaModuloSequia = null;

async function cargarModuloSequia(){

    if(!$("modulo-sequia")){
        return;
    }

    if(promesaModuloSequia === null){
        promesaModuloSequia = import(
            "./sequia.js?v=20261114-sequia2"
        );
    }

    try{
        const modulo = await promesaModuloSequia;
        modulo.configurarEventosSequia();
        await modulo.cargarSequia();
    }catch(error){
        promesaModuloSequia = null;
        console.error(
            "No se ha podido cargar la sequía.",
            error
        );
        mostrarEstado(
            $("estadoSequia"),
            error.message
            ||
            "No se ha podido cargar la sequía.",
            "error"
        );
    }

}


/* ==========================================================
   EMISIÓN DESTACADA
   Qué sale en el componente «Emisión destacada ahora» (José,
   20-11-2026; docs/emision-destacada.md de la API).
   emision-destacada.js solo se importa si existe
   modulo-emision-destacada.
   ========================================================== */

let promesaModuloEmisionDestacada = null;

async function cargarModuloEmisionDestacada(){

    if(!$("modulo-emision-destacada")){
        return;
    }

    if(promesaModuloEmisionDestacada === null){
        promesaModuloEmisionDestacada = import(
            "./emision-destacada.js?v=20261121-franja1"
        );
    }

    try{
        const modulo = await promesaModuloEmisionDestacada;
        modulo.configurarEventosEmisionDestacada();
        await modulo.cargarEmisionDestacada();
    }catch(error){
        promesaModuloEmisionDestacada = null;
        console.error(
            "No se ha podido cargar la emisión destacada.",
            error
        );
        mostrarEstado(
            $("estadoEmisionDestacada"),
            error.message
            ||
            "No se ha podido cargar la emisión destacada.",
            "error"
        );
    }

}


/* ==========================================================
   DIDÁCTICA
   Mantenimiento del Glosario (José, 29-11-2026; docs/didactica.md
   de la API). didactica.js solo se importa si existe
   modulo-didactica.
   ========================================================== */

let promesaModuloDidactica = null;

async function cargarModuloDidactica(){

    if(!$("modulo-didactica")){
        return;
    }

    if(promesaModuloDidactica === null){
        promesaModuloDidactica = import(
            "./didactica.js?v=20261129-glosario1"
        );
    }

    try{
        const modulo = await promesaModuloDidactica;
        modulo.configurarEventosDidactica();
        await modulo.cargarDidactica();
    }catch(error){
        promesaModuloDidactica = null;
        console.error(
            "No se ha podido cargar Didáctica.",
            error
        );
        mostrarEstado(
            $("estadoDidactica"),
            error.message
            ||
            "No se ha podido cargar el glosario.",
            "error"
        );
    }

}


/* ==========================================================
   DASHBOARDS
   Los de MeteoArchidona con el editor común (José, 17-11-2026;
   docs/dashboards.md de la API). dashboards.js solo se importa si
   existe modulo-dashboards.
   ========================================================== */

let promesaModuloDashboards = null;

async function cargarModuloDashboards(){

    if(!$("modulo-dashboards")){
        return;
    }

    if(promesaModuloDashboards === null){
        promesaModuloDashboards = import(
            "./dashboards.js?v=20261201-horizontal2"
        );
    }

    try{
        const modulo = await promesaModuloDashboards;
        modulo.configurarEventosDashboards();
        await modulo.cargarDashboards();
    }catch(error){
        promesaModuloDashboards = null;
        console.error(
            "No se han podido cargar los dashboards.",
            error
        );
        mostrarEstado(
            $("estadoDashboards"),
            error.message
            ||
            "No se han podido cargar los dashboards.",
            "error"
        );
    }

}


/* ==========================================================
   NOVEDADES
   Ventana de novedades de la portada (docs/novedades.md de la
   API). novedades.js solo se importa si existe modulo-novedades.
   ========================================================== */

let promesaModuloNovedades = null;

async function cargarModuloNovedades(){

    if(!$("modulo-novedades")){
        return;
    }

    if(promesaModuloNovedades === null){
        promesaModuloNovedades = import(
            "./novedades.js?v=20261111-avisos1"
        );
    }

    try{
        const modulo = await promesaModuloNovedades;
        modulo.configurarEventosNovedades();
        await modulo.cargarNovedades();
        cargarPanelLanzamientos();
    }catch(error){
        promesaModuloNovedades = null;
        console.error(
            "No se han podido cargar las Novedades.",
            error
        );
        mostrarEstado(
            $("estadoNovedades"),
            error.message
            ||
            "No se han podido cargar las novedades.",
            "error"
        );
    }

}


/*
 * Lanzamientos escalonados (docs/lanzamientos.md de la API; José,
 * 15-11-2026): panel dentro de Novedades y avisos.
 */
async function cargarPanelLanzamientos(){

    if(!$("panelLanzamientos")){
        return;
    }

    try{
        const modulo = await import("./lanzamientos.js?v=20261115-lanzamientos1");
        modulo.configurarEventosLanzamientos();
        await modulo.cargarLanzamientos();
    }catch(error){
        console.error("No se han podido cargar los lanzamientos.", error);
        mostrarEstado(
            $("estadoLanzamientos"),
            error.message || "No se han podido cargar los lanzamientos.",
            "error"
        );
    }

}


async function cargarModuloUsuarios(){

    if(!$("modulo-usuarios")){
        return;
    }

    try{
        const modulo = await obtenerModuloUsuarios();
        if(!modulo){
            return;
        }
        modulo.configurarEventosUsuarios();
        await modulo.cargarUsuarios();
    }catch(error){
        console.error(
            "No se han podido cargar los Usuarios.",
            error
        );
        mostrarEstado(
            $("estadoUsuarios"),
            error.message
            ||
            "No se han podido cargar los usuarios.",
            "error"
        );
    }

}


/* ==========================================================
   IMPORTACIÓN DIFERIDA DE PRODUCTOS TIMELAPSE
   ========================================================== */

async function obtenerModuloProductosTimelapse(){

    /*
     * Los productos utilizan el módulo administrativo
     * de Timelapses, con su propia pestaña y
     * un controlador independiente.
     */

    if(
        !$("modulo-timelapses")
    ){
        return null;
    }

    /*
     * Se reutiliza la importación cuando ya
     * exista una carga anterior del módulo.
     */

    if(
        promesaModuloProductosTimelapse === null
    ){

        promesaModuloProductosTimelapse = import(
            "./timelapses-productos.js?v=20261026-conserva1"
        );

    }

    try{

        moduloProductosTimelapse =
            await promesaModuloProductosTimelapse;

        return moduloProductosTimelapse;

    }catch(error){

        promesaModuloProductosTimelapse = null;

        moduloProductosTimelapse = null;

        throw error;

    }

}


/* ==========================================================
   CARGA ADMINISTRATIVA DE PRODUCTOS TIMELAPSE
   ========================================================== */

async function cargarModuloProductosTimelapse(){

    if(
        !$("modulo-timelapses")
    ){
        return;
    }

    try{

        const modulo =
            await obtenerModuloProductosTimelapse();

        if(!modulo){
            return;
        }

        /*
         * Detectamos si el componente estaba
         * montado antes de iniciar la operación.
         *
         * El propio montaje realiza la primera
         * consulta de productos y cámaras.
         *
         * En las recargas posteriores solamente
         * actualizamos los productos, sin volver
         * a crear el HTML ni los eventos.
         */

        const estabaMontado = Boolean(
            $("panelProductosTimelapse")
        );

        /*
         * El componente se monta exclusivamente
         * dentro de la pestaña Productos.
         *
         * No se inserta directamente dentro
         * del módulo general de Timelapses.
         */

        const montado =
            await modulo.montarProductosTimelapse(
                "contenedorProductosTimelapses"
            );

        if(!montado){
            return;
        }

        if(estabaMontado){

            /*
             * Consulta:
             *
             * GET /admin/timelapses/productos
             *
             * Los filtros y la paginación
             * pertenecen al módulo de productos.
             */

            await modulo.cargarProductosTimelapse();

        }

    }catch(error){

        console.error(
            "No se pudo cargar Administración "
            + "de productos timelapse.",
            error
        );

        /*
         * Un error en los productos MP4 no debe
         * bloquear la administración de cámaras,
         * estaciones ni programaciones.
         */

        mostrarEstado(
            $("estadoTimelapses"),
            error.message
            ||
            "No se pudo cargar la gestión de productos timelapse.",
            "error"
        );

    }

}


/* ==========================================================
   CARGA GENERAL DE ADMINISTRACIÓN
   ========================================================== */

export async function cargarDatosAdministracion(){

    mostrarEstado(
        $("estadoPanel"),
        "Actualizando datos administrativos...",
        "info"
    );

    try{

        await cargarCatalogos();

        await cargarEstaciones();

        actualizarResumenEstaciones();

        renderizarEstaciones();

        actualizarSelectReferenciaGeneral();

        estacionesActualizadas();

        /*
         * Restaurar la estación seleccionada cuando
         * continúe existiendo en el catálogo.
         */

        if(
            estadoAdministracion.codigoEdicion
            &&
            estadoAdministracion
                .estaciones
                .some(
                    estacion=>
                        estacion.codigo
                        ===
                        estadoAdministracion
                            .codigoEdicion
                )
        ){

            await seleccionarEstacion(
                estadoAdministracion
                    .codigoEdicion
            );

        }

        /*
         * Cámaras.
         *
         * Se cargan después de las estaciones
         * para poder mostrar su nombre público.
         */

        await cargarModuloCamaras();

        /*
         * Preparar las dos pestañas de Timelapses
         * antes de cargar sus controladores.
         *
         * La operación es idempotente:
         * no duplica pestañas durante recargas.
         */

        configurarPestanasTimelapses();

        /*
         * Programaciones de timelapse.
         *
         * Conservamos íntegramente su controlador
         * y sus operaciones administrativas.
         *
         * Se muestran en Configuración.
         */

        await cargarModuloTimelapses();

        /*
         * Productos timelapse.
         *
         * Componente independiente dentro de
         * la pestaña Productos.
         *
         * El módulo monta su propia sección HTML,
         * consulta los MP4 y configura sus botones
         * de publicación y retirada.
         *
         * Los errores permanecen aislados.
         */

        await cargarModuloProductosTimelapse();

        await cargarModuloPatrullas();

        await cargarModuloEstadisticas();

        await cargarModuloConfiguracion();

        await cargarModuloUsuarios();

        await cargarModuloNovedades();

        await cargarModuloDashboards();

        await cargarModuloAuditoria();

        await cargarModuloProcesos();

        await cargarModuloSalud();

        await cargarModuloAlertas();

        await cargarModuloSequia();

        await cargarModuloEmisionDestacada();

        await cargarModuloDidactica();

        mostrarEstado(
            $("estadoPanel"),
            "Datos administrativos actualizados.",
            "ok"
        );

        return true;

    }catch(error){

        mostrarEstado(
            $("estadoPanel"),
            error.message
            ||
            "No ha sido posible cargar los datos administrativos.",
            "error"
        );

        throw error;

    }

}


/* ==========================================================
   APERTURA DE SESIÓN
   ========================================================== */

async function alAbrirSesion(){

    await cargarDatosAdministracion();

    // Respeta el apartado pedido en la dirección (#patrullas...).
    seguirDireccion();

}


/* ==========================================================
   CIERRE DE SESIÓN
   ========================================================== */

async function alCerrarSesion(){

    ocultarEditoresReglas();

    limpiarWeatherlink();

    limpiarEumetsat();

    limpiarSql();

    limpiarCamaras();

    /*
     * Limpiamos las programaciones cuando
     * su módulo ya se haya cargado.
     *
     * No importamos el módulo únicamente
     * para cerrar sesión.
     */

    if(
        moduloTimelapses
        &&
        typeof moduloTimelapses.limpiarTimelapses
        ===
        "function"
    ){

        moduloTimelapses.limpiarTimelapses();

    }

    /*
     * Limpiamos también el componente de
     * productos y publicaciones.
     *
     * Esta operación:
     *
     * - invalida las consultas pendientes;
     * - elimina el listado del DOM;
     * - descarta el estado de los productos;
     * - conserva el módulo de programaciones;
     * - no borra ni modifica MP4 reales.
     */

    if(
        moduloProductosTimelapse
        &&
        typeof moduloProductosTimelapse
            .limpiarProductosTimelapse
        ===
        "function"
    ){

        moduloProductosTimelapse
            .limpiarProductosTimelapse();

    }

    if(
        moduloPatrullas
        &&
        typeof moduloPatrullas.limpiarPatrullas
        ===
        "function"
    ){
        moduloPatrullas.limpiarPatrullas();
    }

    if(
        moduloEstadisticas
        &&
        typeof moduloEstadisticas.limpiarEstadisticas
        ===
        "function"
    ){
        moduloEstadisticas.limpiarEstadisticas();
    }

    if(
        moduloConfiguracion
        &&
        typeof moduloConfiguracion.limpiarConfiguracion
        ===
        "function"
    ){
        moduloConfiguracion.limpiarConfiguracion();
    }

    if(
        moduloUsuarios
        &&
        typeof moduloUsuarios.limpiarUsuarios
        ===
        "function"
    ){
        moduloUsuarios.limpiarUsuarios();
    }

    if(
        moduloAuditoria
        &&
        typeof moduloAuditoria.limpiarAuditoria
        ===
        "function"
    ){
        moduloAuditoria.limpiarAuditoria();
    }

    if(
        moduloProcesos
        &&
        typeof moduloProcesos.limpiarProcesos
        ===
        "function"
    ){
        moduloProcesos.limpiarProcesos();
    }

    if(
        moduloSalud
        &&
        typeof moduloSalud.limpiarSalud
        ===
        "function"
    ){
        moduloSalud.limpiarSalud();
    }

    history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`
    );

    activarModulo(
        "resumen",
        {actualizarDireccion: false}
    );

}


/* ==========================================================
   COORDINACIÓN ESTACIONES / SIMULACIÓN
   ========================================================== */

async function alSeleccionarEstacion(
    estacion
){

    await estacionSeleccionada(
        estacion
    );

}


async function alActualizarEstaciones(){

    estacionesActualizadas();

}


/* ==========================================================
   CONFIGURACIÓN DE CALLBACKS
   ========================================================== */

function configurarCallbacks(){

    configurarCallbacksAcceso(
        {
            alAbrirSesion,
            alCerrarSesion
        }
    );

    configurarCallbacksEstaciones(
        {
            alSeleccionarEstacion,
            alActualizarEstaciones
        }
    );

}


/* ==========================================================
   EVENTOS GENERALES
   ========================================================== */

function configurarEventosGenerales(){

    $("botonActualizar")
        ?.addEventListener(
            "click",
            ()=>
                void cargarDatosAdministracion()
        );

    // Los apartados son enlaces (#patrullas...): el cambio de dirección
    // activa el apartado. «Atrás» y «adelante» también.
    window.addEventListener("hashchange", seguirDireccion);
    window.addEventListener("popstate", seguirDireccion);

    // «Resumen» del menú y «← Administración» vuelven al índice.
    document.querySelectorAll(
        'button.modulo-boton[data-modulo="resumen"], #botonVolverAdministracion'
    ).forEach(
        boton=>
            boton.addEventListener(
                "click",
                evento=>{
                    evento.preventDefault();
                    activarModulo("resumen");
                }
            )
    );

    document.querySelectorAll(
        "[data-ir-modulo]"
    ).forEach(
        boton=>
            boton.addEventListener(
                "click",
                ()=>
                    activarModulo(
                        boton.dataset.irModulo
                    )
            )
    );

}


/* ==========================================================
   CONFIGURACIÓN DE TODOS LOS EVENTOS
   ========================================================== */

function configurarEventos(){

    configurarEventosGenerales();

    configurarEventosAcceso();

    configurarEventosEstaciones();

    configurarEventosCamaras();

    configurarEventosSimulacion();

    configurarEventosWeatherlink();

    configurarEventosEumetsat();

    configurarEventosSql();

    /*
     * Los eventos de programaciones se configuran
     * cuando se importa timelapses.js.
     *
     * Los eventos de productos se configuran
     * durante el montaje de su componente HTML.
     *
     * Ambos controladores son independientes.
     */

}


/* ==========================================================
   INICIALIZACIÓN
   ========================================================== */

export async function iniciarAdministracion(){

    configurarCallbacks();

    configurarEventos();

    try{

        await recuperarSesion();

    }catch(error){

        console.error(
            "No ha sido posible iniciar Administración.",
            error
        );

        mostrarEstado(
            $("estadoPanel"),
            error.message
            ||
            "No ha sido posible iniciar Administración.",
            "error"
        );

    }

}


/* ==========================================================
   ARRANQUE
   ========================================================== */

void iniciarAdministracion();


// Fin de fichero: js/administracion/principal.js
