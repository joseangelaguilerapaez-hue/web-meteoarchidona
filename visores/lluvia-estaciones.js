/* Lluvia de las estaciones propias sobre el mapa de Seguimiento.
 *
 * El radar no ve la lluvia muy débil o muy baja (el 21-12-2026 llovía en
 * Archidona y AEMET no pintaba nada), así que cada estación se dibuja en su
 * sitio con lo que está midiendo:
 *
 *     GET /estaciones                          (con latitud y longitud)
 *     GET /condiciones-actuales/{codigo}
 *
 * Es siempre el dato de ahora, no el del paso que se esté viendo en la línea
 * de tiempo; por eso la ficha dice la hora de la medición.
 *
 * Uso:
 *     const capa = LluviaEstaciones.crear(mapa, {panel, alCambiar});
 *     capa.activar(true);
 */

window.LluviaEstaciones=(function(){

"use strict";

const REFRESCO_MS=120000;

/* Un pluviómetro de balancín puede tardar minutos en volcar con llovizna:
 * sigue lloviendo aunque la intensidad ya marque cero. */
const MINUTOS_LLUEVE=15;

const MINUTOS_CADUCA=30;

/* A menos de estos píxeles, los puntos se pisan: la ficha los junta. */
const PIXELES_JUNTAS=22;

const ESTADOS={
    llueve:{texto:"Llueve ahora",radio:9,relleno:"#36d5ff",borde:"#ffffff",orden:3},
    llovio:{texto:"Hoy ha llovido",radio:7,relleno:"#2563eb",borde:"#ffffff",orden:2},
    seco:{texto:"Hoy sin lluvia",radio:6,relleno:"#e5edf5",borde:"#071019",orden:1},
    sinDatos:{texto:"Sin datos recientes",radio:6,relleno:"#64748b",borde:"#071019",orden:0}
};

const FORMATO_MADRID=new Intl.DateTimeFormat("en-GB",{
    timeZone:"Europe/Madrid",
    year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"
});


function numero(valor){
    return typeof valor==="number"&&Number.isFinite(valor)?valor:null;
}


/* Minutos desde la medición. La API da fecha y hora de Madrid sin huso:
 * se compara con el reloj de Madrid leído igual. */
function minutosDesdeMedicion(datos,ahora){
    const leer=(fecha,hora)=>{
        const f=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fecha||"");
        const h=/^(\d{2}):(\d{2})/.exec(hora||"");
        return f&&h?Date.UTC(+f[3],f[2]-1,+f[1],+h[1],+h[2]):null;
    };

    const medida=leer(
        datos?.fecha_observacion_exterior||datos?.fecha_observacion,
        datos?.hora_observacion_exterior||datos?.hora_observacion
    );

    const [fecha,hora]=FORMATO_MADRID.format(ahora).split(", ");

    return medida===null?null:(leer(fecha,hora)-medida)/60000;
}


function clasificar(datos,ahora=new Date()){
    const minutos=minutosDesdeMedicion(datos,ahora);
    const lluviaDia=numero(datos?.lluvia_dia_mm);

    if(minutos===null||minutos>MINUTOS_CADUCA||lluviaDia===null){
        return"sinDatos";
    }

    const ultima=Date.parse(datos.episodio_lluvia?.ultima_lluvia||"");

    if(
        numero(datos.tasa_lluvia_mm_h)>0||
        ahora.getTime()-ultima<=MINUTOS_LLUEVE*60000
    ){
        return"llueve";
    }

    return lluviaDia>0?"llovio":"seco";
}


function milimetros(valor){
    return numero(valor)===null
        ?"--"
        :valor.toLocaleString("es-ES",{maximumFractionDigits:1});
}


function linea(clase,contenido){
    const nodo=document.createElement("div");
    nodo.className=clase;
    nodo.textContent=contenido;
    return nodo;
}


function ficha(estaciones){
    const caja=document.createElement("div");

    estaciones.forEach(({nombre,simulada,datos,estado})=>{
        const bloque=document.createElement("div");
        bloque.className=`lluvia-estacion lluvia-estacion-${estado}`;

        const partes=[ESTADOS[estado].texto];

        if(estado!=="sinDatos"){
            partes.push(`${milimetros(datos.lluvia_dia_mm)} mm hoy`);

            if(numero(datos.tasa_lluvia_mm_h)>0){
                partes.push(`${milimetros(datos.tasa_lluvia_mm_h)} mm/h`);
            }
        }

        bloque.append(
            linea("lluvia-estacion-nombre",simulada?`${nombre} (simulada)`:nombre),
            linea("lluvia-estacion-estado",partes.join(" · "))
        );

        if(datos){
            bloque.append(linea(
                "lluvia-estacion-hora",
                `Medido el ${datos.fecha_observacion_exterior||datos.fecha_observacion||"--"} a las ${datos.hora_observacion_exterior||datos.hora_observacion||"--"}`
            ));
        }

        caja.append(bloque);
    });

    return caja;
}


async function pedir(ruta){
    const respuesta=await fetch(`${window.API_BASE}${ruta}`,{cache:"no-store"});

    if(!respuesta.ok){
        throw new Error(`HTTP ${respuesta.status}`);
    }

    return respuesta.json();
}


function crear(mapa,{panel,alCambiar=()=>{}}){
    const capa=L.layerGroup();
    /* Arriba, sitio para la franja de hora y capas que cubre el mapa. */
    const emergente=L.popup({
        maxWidth:230,
        autoPanPaddingTopLeft:[12,48],
        autoPanPaddingBottomRight:[12,12]
    });

    let activa=false;
    let temporizador=null;
    let cargando=false;
    let marcas=[];


    function abrir(marca){
        const punto=mapa.latLngToLayerPoint(marca.posicion);

        const juntas=marcas.filter(
            otra=>mapa.latLngToLayerPoint(otra.posicion).distanceTo(punto)<=PIXELES_JUNTAS
        );

        emergente
            .setLatLng(marca.posicion)
            .setContent(ficha(juntas))
            .openOn(mapa);
    }


    function dibujar(){
        capa.clearLayers();

        /* Las que llueven, las últimas: quedan encima. */
        [...marcas]
            .sort((a,b)=>ESTADOS[a.estado].orden-ESTADOS[b.estado].orden)
            .forEach(marca=>{
                const {radio,relleno,borde}=ESTADOS[marca.estado];

                L.circleMarker(marca.posicion,{
                    pane:panel,
                    radius:radio,
                    color:borde,
                    weight:2,
                    fillColor:relleno,
                    fillOpacity:.95,
                    bubblingMouseEvents:false,
                    className:`marca-estacion marca-estacion-${marca.estado}`
                })
                    .on("click",()=>abrir(marca))
                    .addTo(capa);
            });
    }


    async function cargar(){
        if(cargando||!activa||document.visibilityState==="hidden"){
            return;
        }

        cargando=true;

        try{
            const {estaciones=[]}=await pedir("/estaciones");

            const situadas=estaciones.filter(
                e=>numero(e.latitud)!==null&&numero(e.longitud)!==null
            );

            marcas=await Promise.all(situadas.map(async e=>{
                let datos=null;

                try{
                    datos=await pedir(`/condiciones-actuales/${encodeURIComponent(e.codigo)}`);
                }catch(error){
                    console.warn(`Sin condiciones de ${e.codigo}:`,error);
                }

                return{
                    nombre:e.nombre_publico,
                    simulada:e.estado==="DATOS_SIMULADOS",
                    posicion:L.latLng(e.latitud,e.longitud),
                    datos,
                    estado:clasificar(datos)
                };
            }));
        }catch(error){
            /* Sin red se conservan los puntos, pero no como lluvia de ahora
             * si el dato ya ha caducado. */
            console.warn("No se ha podido cargar la lluvia de las estaciones:",error);
            marcas.forEach(marca=>{marca.estado=clasificar(marca.datos);});
        }finally{
            cargando=false;
        }

        dibujar();
        alCambiar();
    }


    function activar(valor){
        activa=valor;
        clearInterval(temporizador);
        temporizador=null;

        if(activa){
            capa.addTo(mapa);
            temporizador=setInterval(cargar,REFRESCO_MS);
            void cargar();
        }else{
            mapa.closePopup(emergente);
            capa.remove();
        }

        alCambiar();
    }


    document.addEventListener("visibilitychange",()=>void cargar());

    return{
        activar,
        estaActiva:()=>activa
    };
}


return{crear,clasificar};

})();


// Fin de fichero: visores/lluvia-estaciones.js
