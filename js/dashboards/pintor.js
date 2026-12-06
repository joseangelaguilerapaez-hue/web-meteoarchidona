/*
 * MeteoArchidona · Dashboards · pintor
 *
 * Monta un dashboard (docs/dashboards.md de la API) en un contenedor: una
 * fila por cada fila de la rejilla, de una o dos columnas, y en cada
 * recuadro su componente con sus parámetros como atributos data-*. Es el
 * mismo para Actualidad y para las pestañas de «Mi web» (José, 5-11-2026).
 *
 *     import {pintarDashboard} from "/js/dashboards/pintor.js?v=…";
 *     await pintarDashboard(contenedor, dashboard);
 *
 * `dashboard` es lo que devuelve la API (GET /dashboards/actualidad,
 * /dashboards/{id}…): {titulo, descripcion, formato, filas: [{orden,
 * columnas, primera: {etiqueta, parametros}, segunda}]}.
 *
 * Cada componente se carga solo cuando hace falta (import dinámico) y con
 * la misma versión que en su página, para aprovechar la caché. Un
 * componente que falla no tira el resto: deja un aviso en su recuadro.
 * Un recuadro vacío (el «+» del editor) no se pinta, pero guarda su sitio
 * en una fila de dos.
 *
 * Lanzamientos escalonados (José, 15-11-2026; js/lanzamientos.js): los
 * componentes de una sección que todavía no ha salido no se pintan (salvo
 * para los administradores); una fila que se queda sin nada no ocupa sitio.
 */

import {componenteOculto} from "../lanzamientos.js?v=20261115-lanzamientos1";

/* data-componente → [módulo, función de montaje] */
const COMPONENTES = {
    // Comunes
    "contador-visitas": ["/js/componentes/contador-visitas.js?v=20261106-contador5", "montarContadorVisitas"],
    // Actualidad
    "condiciones-actuales": ["/js/componentes/condiciones-actuales.js?v=20261113-episodio1", "montarCondicionesActuales"],
    "comparacion-visual": ["/js/componentes/comparacion-visual.js?v=20261118-pantalla1", "montarComparacionVisual"],
    "vistazo-general": ["/js/componentes/vistazo-general.js?v=20261118-pantalla1", "montarVistazoGeneral"],
    "sol-luna": ["/js/componentes/tarjeta-sol-luna.js?v=20261104-componentes1", "montarSolLuna"],
    "prediccion-breve": ["/js/componentes/prediccion-breve.js?v=20261104-componentes1", "montarPrediccionBreve"],
    "accesos": ["/js/componentes/accesos.js?v=20261104-componentes1", "montarAccesos"],
    "ficha-estacion": ["/js/componentes/ficha-estacion.js?v=20261113-episodio1", "montarFichaEstacion"],
    "timelapses": ["/js/componentes/timelapses.js?v=20261104-componentes1", "montarComponenteTimelapses"],
    "emision-destacada": ["/js/componentes/emision-destacada.js?v=20261121-llenar1", "montarEmisionDestacada"],
    "estadistica": ["/js/componentes/estadistica.js?v=20261105-componente1", "montarComponenteEstadistica"],
    // En vivo y Estadísticas
    "camaras-en-vivo": ["/js/componentes/camaras-en-vivo.js?v=20261120-destacada1", "montarCamarasEnVivo"],
    "catalogo-estadisticas": ["/js/componentes/catalogo-estadisticas.js?v=20261104-componentes1", "montarCatalogoEstadisticas"],
    // Predicción
    "prediccion-avisos": ["/js/prediccion/avisos.js?v=20261104-componentes1", "montarAvisos"],
    "prediccion-ahora": ["/js/prediccion/ahora.js?v=20261104-componentes1", "montarAhora"],
    "prediccion-presentador": ["/js/prediccion/presentador.js?v=20261201-horizontal2", "montarPresentador"],
    "prediccion-video": ["/js/componentes/video-presentador.js?v=20261201-horizontal2", "montarVideoPresentador"],
    "prediccion-hoy": ["/js/prediccion/hoy.js?v=20261104-componentes1", "montarHoy"],
    "prediccion-horas": ["/js/prediccion/horas.js?v=20261104-componentes1", "montarHoras"],
    "prediccion-dias": ["/js/prediccion/dias.js?v=20261104-componentes1", "montarDias"],
    "prediccion-aemet": ["/js/prediccion-aemet.js?v=20261104-componentes1", "montarPrediccionAemet"],
    "modelos-numericos": ["/js/modelos-numericos.js?v=20261201-horizontal2", "montarModelosNumericos"],
    "mapas-modelos": ["/js/mapas-modelos.js?v=20261110-t2m1", "montarMapasModelos"],
    "prediccion-estacional": ["/js/estacional/pestana.js?v=20261115-estacional1", "montarPrediccionEstacional"],
    "estacional-trimestre": ["/js/estacional/trimestre.js?v=20261115-estacional1", "montarEstacionalTrimestre"],
    "estacional-meses": ["/js/estacional/meses.js?v=20261115-estacional1", "montarEstacionalMeses"],
    "estacional-modelos": ["/js/estacional/modelos.js?v=20261115-estacional1", "montarEstacionalModelos"],
    "estacional-texto": ["/js/estacional/texto.js?v=20261115-estacional1", "montarEstacionalTexto"],
    "estacional-nota": ["/js/estacional/nota.js?v=20261115-estacional1", "montarEstacionalNota"],
    // Sol
    "sol-tiempo-espacial": ["/js/sol/tiempo-espacial.js?v=20261104-componentes2", "montarTiempoEspacial"],
    "sol-alertas": ["/js/sol/alertas-solares.js?v=20261104-componentes2", "montarAlertasSolares"],
    "sol-directo": ["/js/sol/sol-directo.js?v=20261104-componentes2", "montarSolDirecto"],
    "sol-indice-kp": ["/js/sol/indice-kp.js?v=20261104-componentes2", "montarIndiceKp"],
    "sol-prevision-noaa": ["/js/sol/prevision-noaa.js?v=20261104-componentes2", "montarPrevisionNoaa"],
    "sol-fulguraciones": ["/js/sol/fulguraciones.js?v=20261104-componentes2", "montarFulguraciones"],
    "sol-coronografos": ["/js/sol/coronografos.js?v=20261104-componentes2", "montarCoronografos"],
    "sol-auroras": ["/js/sol/auroras.js?v=20261111-auroras1", "montarAuroras"],
    // Embalses
    "embalses-resumen": ["/js/embalses/resumen.js?v=20261206-contraste2", "montarResumenEmbalses"],
    "embalses-cuencas": ["/js/embalses/cuencas.js?v=20261206-contraste2", "montarCuencasEmbalses"],
    "embalses-anio-hidrologico": ["/js/embalses/anio-hidrologico.js?v=20261206-contraste2", "montarAnioHidrologico"],
    "embalses-lista": ["/js/embalses/lista.js?v=20261206-contraste2", "montarListaEmbalses"],
    "embalses-ficha": ["/js/embalses/ficha.js?v=20261206-contraste2", "montarFichaEmbalse"],
    "embalses-comarca": ["/js/embalses/comarca.js?v=20261206-contraste2", "montarComarcaEmbalses"],
    // Agua y sequía · Sequía (14-11-2026)
    "sequia-suelo": ["/js/sequia/suelo.js?v=20261206-contraste2", "montarSueloSequia"],
    "sequia-lluvia-anio": ["/js/sequia/lluvia-anio.js?v=20261206-contraste2", "montarLluviaAnioSequia"],
    "sequia-indices": ["/js/sequia/indices.js?v=20261206-contraste2", "montarIndicesSequia"],
    "sequia-mapa": ["/js/sequia/mapa.js?v=20261206-contraste2", "montarMapaSequia"],
    "sequia-oficial": ["/js/sequia/oficial.js?v=20261206-contraste2", "montarOficialSequia"],
    "rios-resumen": ["/js/rios/resumen.js?v=20261206-contraste2", "montarResumenRios"],
    "rios-caudal": ["/js/rios/caudal.js?v=20261206-contraste2", "montarCaudalRios"],
    "rios-prevision": ["/js/rios/prevision.js?v=20261206-contraste2", "montarPrevisionRios"],
    // Polen
    "polen-hoy": ["/js/polen/hoy.js?v=20261206-contraste2", "montarPolenHoy"],
    "polen-prevision": ["/js/polen/prevision.js?v=20261206-contraste2", "montarPolenPrevision"],
    "polen-semana": ["/js/polen/semana.js?v=20261206-contraste2", "montarPolenSemana"],
    "polen-serie": ["/js/polen/serie.js?v=20261206-contraste2", "montarPolenSerie"],
    "polen-calendario": ["/js/polen/calendario.js?v=20261206-contraste2", "montarPolenCalendario"],
    // Calidad del aire y calima
    "calima-aviso": ["/js/calidad-aire/aviso-calima.js?v=20261206-contraste2", "montarAvisoCalima"],
    "aire-indice": ["/js/calidad-aire/indice.js?v=20261206-contraste2", "montarAireIndice"],
    "aire-dias": ["/js/calidad-aire/dias.js?v=20261206-contraste2", "montarAireDias"],
    "aire-horas": ["/js/calidad-aire/horas.js?v=20261206-contraste2", "montarAireHoras"],
    "aire-particulas": ["/js/calidad-aire/particulas.js?v=20261206-contraste2", "montarAireParticulas"],
    "calima-episodios": ["/js/calidad-aire/episodios.js?v=20261206-contraste2", "montarEpisodiosCalima"],
    "aire-divulgacion": ["/js/calidad-aire/divulgacion.js?v=20261206-contraste2", "montarAireDivulgacion"],
    // Sismología
    "sismologia-aviso": ["/js/sismologia/aviso.js?v=20261206-contraste2", "montarAvisoTerremoto"],
    "sismologia-ultimo": ["/js/sismologia/ultimo.js?v=20261206-contraste2", "montarUltimoTerremoto"],
    "sismologia-resumen": ["/js/sismologia/resumen.js?v=20261206-contraste2", "montarResumenSismico"],
    "sismologia-mapa": ["/js/sismologia/mapa.js?v=20261206-contraste2", "montarMapaTerremotos"],
    "sismologia-lista": ["/js/sismologia/lista.js?v=20261206-contraste2", "montarListaTerremotos"],
    "sismologia-estadisticas": ["/js/sismologia/estadisticas.js?v=20261206-contraste2", "montarEstadisticasSismicas"],
    "sismologia-helicorder": ["/js/sismologia/helicorder.js?v=20261206-contraste2", "montarHelicorder"],
    // El Olivar
    "olivar-aviso": ["/js/olivar/aviso.js?v=20261206-contraste2", "montarAvisoOlivar"],
    "olivar-resumen": ["/js/olivar/resumen.js?v=20261206-contraste2", "montarResumenOlivar"],
    "olivar-frio": ["/js/olivar/frio.js?v=20261206-contraste2", "montarFrioOlivar"],
    "olivar-heladas": ["/js/olivar/heladas.js?v=20261206-contraste2", "montarHeladasOlivar"],
    "olivar-grados-dia": ["/js/olivar/grados-dia.js?v=20261206-contraste2", "montarGradosDiaOlivar"],
    "olivar-balance": ["/js/olivar/balance.js?v=20261206-contraste2", "montarBalanceOlivar"],
    // Climatología
    "clima-climograma": ["/js/climatologia/climograma.js?v=20261206-contraste2", "montarClimograma"],
    "clima-normales": ["/js/climatologia/normales.js?v=20261206-contraste2", "montarNormalesClima"],
    "clima-metodo": ["/js/climatologia/metodo.js?v=20261206-contraste2", "montarMetodoClima"],
    // Incendios
    "incendios-resumen": ["/js/incendios/resumen.js?v=20261206-contraste2", "montarResumenIncendios"],
    "incendios-epoca": ["/js/incendios/epoca.js?v=20261206-contraste2", "montarEpocaIncendios"],
    "incendios-comarca": ["/js/incendios/comarca.js?v=20261206-contraste2", "montarComarcaIncendios"],
    "incendios-pueblo": ["/js/incendios/pueblo.js?v=20261206-contraste2", "montarPuebloIncendios"],
    "incendios-mapa": ["/js/incendios/mapa.js?v=20261206-contraste2", "montarMapaIncendios"],
    "incendios-temporada": ["/js/incendios/temporada.js?v=20261206-contraste2", "montarTemporadaIncendios"],
    "incendios-divulgacion": ["/js/incendios/divulgacion.js?v=20261206-contraste2", "montarDivulgacionIncendios"],
    "costas-resumen": ["/js/costas/resumen.js?v=20261206-contraste2", "montarResumenCostas"],
    "costas-mapa": ["/js/costas/mapa.js?v=20261206-contraste2", "montarMapaCostas"],
    "costas-playa": ["/js/costas/playa.js?v=20261206-contraste2", "montarPlayaCostas"],
    "costas-mareas": ["/js/costas/mareas.js?v=20261206-contraste2", "montarMareasCostas"],
    "costas-boya": ["/js/costas/boya.js?v=20261206-contraste2", "montarBoyaCostas"],
    // Didáctica (29-11-2026)
    "glosario": ["/js/didactica/glosario.js?v=20261129-glosario1", "montarGlosario"],
    "glosario-termino": ["/js/didactica/termino.js?v=20261129-glosario1", "montarTerminoGlosario"],
    "glosario-del-dia": ["/js/didactica/del-dia.js?v=20261129-glosario1", "montarTerminoDelDia"],
    // Alertas meteorológicas
    "alertas-semaforos": ["/js/alertas/semaforos.js?v=20261116-polen1", "montarSemaforosAlertas"],
    // Avisos de la web (17-11-2026)
    "avisos-franja": ["/js/novedades.js?v=20261117-componente1", "montarFranjaAvisos"],
    // Luna (astronomía)
    "luna-ahora": ["/js/luna/luna-ahora.js?v=20261206-contraste2", "montarLunaAhora"],
    "luna-horario": ["/js/luna/horario.js?v=20261206-contraste2", "montarHorarioLuna"],
    "luna-calendario": ["/js/luna/calendario.js?v=20261206-contraste2", "montarCalendarioLuna"],
    "luna-distancia": ["/js/luna/distancia.js?v=20261206-contraste2", "montarDistanciaLuna"],
    "luna-crepusculos": ["/js/luna/crepusculos.js?v=20261206-contraste2", "montarCrepusculos"],
    "luna-planetas-noche": ["/js/luna/planetas-noche.js?v=20261206-contraste2", "montarPlanetasNoche"],
    "luna-planetas-ahora": ["/js/luna/planetas-ahora.js?v=20261206-contraste2", "montarPlanetasAhora"],
    "luna-pasos": ["/js/luna/pasos.js?v=20261206-contraste2", "montarPasos"],
    "luna-observacion": ["/js/luna/observacion.js?v=20261206-contraste2", "montarObservacion"],
    "luna-aviso": ["/js/luna/aviso.js?v=20261206-contraste2", "montarAvisoCielo"],
    "luna-eventos": ["/js/luna/eventos.js?v=20261206-contraste2", "montarEventos"],
    "luna-eclipse": ["/js/luna/eclipse.js?v=20261206-contraste2", "montarEclipse"],
    "luna-lluvias": ["/js/luna/lluvias.js?v=20261206-contraste2", "montarLluvias"],
    "luna-campo": ["/js/luna/campo.js?v=20261206-contraste2", "montarCampo"],
    "luna-mapa-cielo": ["/js/luna/mapa-cielo.js?v=20261206-contraste2", "montarMapaCielo"],
    "luna-cielo-oscuro": ["/js/luna/cielo-oscuro.js?v=20261206-contraste2", "montarCieloOscuro"],
    "luna-directos": ["/js/luna/directos.js?v=20261206-contraste2", "montarDirectos"]
};

const HOJA = "/css/dashboards.css?v=20261105-dashboards1";


export function componentesConocidos() {
    return Object.keys(COMPONENTES);
}


function asegurarHoja() {
    if (document.querySelector('link[rel="stylesheet"][href*="dashboards.css"]')) {
        return;
    }
    const enlace = document.createElement("link");
    enlace.rel = "stylesheet";
    enlace.href = HOJA;
    document.head.appendChild(enlace);
}


function avisar(recuadro, texto) {
    recuadro.textContent = "";
    const aviso = document.createElement("p");
    aviso.className = "dash-aviso";
    aviso.textContent = texto;
    recuadro.appendChild(aviso);
}


async function montarRecuadro(recuadro, datos) {

    const definicion = COMPONENTES[datos.etiqueta];

    if (!definicion) {
        avisar(recuadro, "Este componente no se puede mostrar aquí.");
        return;
    }

    const hueco = document.createElement("div");
    hueco.dataset.componente = datos.etiqueta;

    for (const [nombre, valor] of Object.entries(datos.parametros || {})) {
        if (nombre.startsWith("data-")) {
            hueco.setAttribute(nombre, String(valor));
        }
    }

    recuadro.appendChild(hueco);

    try {
        const [ruta, funcion] = definicion;
        const modulo = await import(ruta);
        await modulo[funcion](hueco);
    } catch (error) {
        console.error(`Dashboard: no se pudo montar ${datos.etiqueta}`, error);
        avisar(recuadro, "No se ha podido cargar este componente.");
    }
}


async function quitarOcultos(datos) {
    if (!datos || !datos.etiqueta) {
        return datos;
    }
    try {
        return (await componenteOculto(datos.etiqueta)) ? null : datos;
    } catch (error) {
        return datos;
    }
}


export async function pintarDashboard(contenedor, dashboard) {

    asegurarHoja();

    const rejilla = document.createElement("div");
    rejilla.className = "dash-rejilla";
    rejilla.dataset.formato = dashboard.formato || "";

    // En la página antes de montar nada: hay componentes que buscan o miden
    // sus elementos al arrancar.
    contenedor.appendChild(rejilla);

    const pendientes = [];

    for (const fila of dashboard.filas || []) {
        const recuadros = await Promise.all(
            (fila.columnas === 2 ? [fila.primera, fila.segunda] : [fila.primera]).map(quitarOcultos)
        );

        // Una fila sin ningún componente no ocupa sitio.
        if (!recuadros.some(datos => datos && datos.etiqueta)) {
            continue;
        }

        const elemento = document.createElement("div");
        elemento.className = `dash-fila dash-fila-${fila.columnas === 2 ? 2 : 1}`;
        rejilla.appendChild(elemento);

        for (const datos of recuadros) {
            const recuadro = document.createElement("div");
            recuadro.className = "dash-recuadro";
            elemento.appendChild(recuadro);

            if (datos && datos.etiqueta) {
                pendientes.push(montarRecuadro(recuadro, datos));
            } else {
                recuadro.classList.add("dash-recuadro-vacio");
            }
        }
    }

    await Promise.allSettled(pendientes);

    return rejilla;
}


/* Fin de fichero: js/dashboards/pintor.js */
