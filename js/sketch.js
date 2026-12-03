// ═══════════════════════════════════════════════════════════════════
//  SIMULACIÓN: CAMBIOS DE ESTADO
//  Física y Química para la ESO
//
//  Prioridad: claridad pedagógica por encima de la exactitud numérica.
//  Las temperaturas de fusión y ebullición son reales; los tiempos y
//  energías están escalados para que cada tramo se vea bien en clase.
// ═══════════════════════════════════════════════════════════════════

// --- LAYOUT DEL CANVAS ---
// El modo «Presión y temperatura» usa un lienzo de 1050 × 700. El modo «Calentar y
// enfriar» es una escena con su propio tamaño (portátil o móvil): ver js/escena.js,
// que fija estas medidas en calcularEscena().
const FASES_W = 1050, FASES_H = 700;
let CV_W = FASES_W, CV_H = FASES_H;

// Recipiente, placa y termómetro; ventana de partículas; gráfica (las fija calcularEscena)
let LENS_CURVA, GRAPH, PLOT;
let LENS;     // ventana de partículas activa (cada modo tiene la suya)

// Partículas: red de 16 × 4 en el sólido. Es ancha y baja, como el líquido que
// forma al fundirse: así, al solidificar, las partículas se ordenan en el fondo,
// donde ya están, sin subir a ocupar huecos por encima del líquido.
let P_COLS = 16;
let P_ROWS = 4, P_N = P_COLS * P_ROWS;
let P_R    = 9;            // radio (en la escena depende del tamaño del modelo)
let K_VEL  = 1;            // escala de las velocidades con el radio (P_R / 9)
// Separación en la red cristalina. En casi todas las sustancias el sólido es
// más compacto que el líquido (partículas tocándose); el agua es la excepción:
// el hielo tiene una red abierta y por eso flota. La lupa lo enseña así.
function sepRed() {
    const abierta = currentMode === 'fases' ? dg === DIAGRAMAS.agua : sus.flota;
    return abierta ? 2 * P_R + 2 : 2 * P_R - 0.5;
}

// --- SUSTANCIAS ---
// tf / teb: temperaturas reales de fusión y ebullición (°C, a 1 atm).
// tMin / tMax: rango del termómetro y de la gráfica. tIni: temperatura inicial.
// tMax deja al gas un margen amplio para que se vea cómo se sigue calentando.
// col: colores de la vista macroscópica. flota: si el sólido flota en su líquido.
const SUSTANCIAS = {
    agua: {
        nombre: 'Agua', molecula: 'h2o', tf: 0, teb: 100, tMin: -40, tMax: 250, tIni: -30,
        nombres: { solid: 'hielo', liquid: 'agua líquida', gas: 'vapor de agua' },
        col: { solid: '#d6ecff', liquid: '#3a8ee6', gas: '#cfe0f0' }, flota: true,
        curiosidad: 'El hielo flota porque es menos denso que el agua líquida: algo muy raro entre los sólidos.',
    },
    alcohol: {
        nombre: 'Alcohol', tf: -114, teb: 78, tMin: -160, tMax: 240, tIni: -150,
        nombres: { solid: 'alcohol sólido', liquid: 'alcohol líquido', gas: 'vapor de alcohol' },
        col: { solid: '#f2eed8', liquid: '#d9c46a', gas: '#efe6c0' }, flota: false,
        curiosidad: 'Hierve antes que el agua: por eso el alcohol de las heridas se evapora tan rápido.',
    },
    nitrogeno: {
        nombre: 'Nitrógeno', molecula: 'n2', tf: -210, teb: -196, tMin: -226, tMax: -150, tIni: -223,
        nombres: { solid: 'nitrógeno sólido', liquid: 'nitrógeno líquido', gas: 'nitrógeno gas' },
        col: { solid: '#eef6ff', liquid: '#9fd4ee', gas: '#d8eef8' }, flota: false,
        curiosidad: 'A temperatura ambiente es un gas: forma el 78 % del aire que respiramos.',
    },
    hierro: {
        nombre: 'Hierro', tf: 1538, teb: 2862, tMin: 1000, tMax: 4200, tIni: 1100,
        nombres: { solid: 'hierro sólido', liquid: 'hierro fundido', gas: 'hierro gas' },
        col: { solid: '#8a6a5a', liquid: '#ff8a2a', gas: '#ffb070' }, flota: false,
        curiosidad: 'Para fundirlo hacen falta hornos a más de 1500 °C, como los altos hornos de las acerías.',
    },
    // Hielo seco: a 1 atm no puede ser líquido y sublima a −78,5 °C
    // (tf = teb = temperatura de sublimación; ver calcularTramos).
    hieloSeco: {
        nombre: 'Hielo seco (CO₂)', molecula: 'co2', sublima: true,
        tf: -78.5, teb: -78.5, tMin: -120, tMax: 20, tIni: -115,
        nombres: { solid: 'hielo seco', liquid: 'CO₂ líquido', gas: 'CO₂ gas' },
        col: { solid: '#eef2f6', liquid: '#cfe0f0', gas: '#e4ecf4' }, flota: false,
        curiosidad: 'Se usa para conservar alimentos congelados y para hacer «niebla» en los escenarios: no deja charco porque no pasa por líquido.',
    },
};

// Cero absoluto: con el modelo clásico de la ESO, a −273,15 °C las partículas
// se quedan quietas y ya no se puede sacar más energía. Todas las sustancias se
// pueden enfriar hasta ahí (reto: descubrir que es la misma temperatura para
// todas). tRef es el antiguo extremo inferior del termómetro: con él se reparte
// la energía, para que el resto de la curva sea igual que antes.
const CERO_ABS = -273.15;
Object.values(SUSTANCIAS).forEach(s => { s.tRef = s.tMin; s.tMin = CERO_ABS; });

// --- MODELO DE ENERGÍA (didáctico) ---
// Energía (unidades escaladas) que absorbe cada tramo de la curva:
//   calentar sólido · fusión · calentar líquido · vaporización · calentar gas
// Las mesetas son iguales para todas las sustancias, y la vaporización absorbe
// más energía que la fusión (como en la realidad). Los tres tramos de
// calentamiento se reparten E_CALOR según ΔT × calor específico relativo:
// el líquido necesita el doble de energía por grado que el sólido y el gas
// (en el agua, 4,18 frente a unos 2 J/g·°C), así que su pendiente es menor.
const E_FUSION = 14, E_VAPOR = 26, E_CALOR = 50;
const C_REL = { solido: 1, liquido: 2, gas: 1 };
// Por debajo del antiguo extremo (tRef), el sólido necesita menos energía por
// grado: muy cerca del cero absoluto la capacidad calorífica cae (como en la
// realidad). Así llegar al cero absoluto lleva unos segundos, no un minuto.
const F_FRIO = 0.3;
const POT_MAX = 1.0;   // unidades de energía por "minuto" con la placa al 100 %

// Energías de los cinco tramos de una sustancia (se calculan una vez).
function calcularTramos(s) {
    const pS = C_REL.solido  * (s.tf  - s.tMin);
    const pL = C_REL.liquido * (s.teb - s.tf);
    const pG = C_REL.gas     * (s.tMax - s.teb);
    // Misma energía por grado que con el termómetro antiguo (de tRef a tMax)
    const tRef = s.tRef ?? s.tMin;
    const k  = E_CALOR / (C_REL.solido * (s.tf - tRef) + pL + pG);
    s.eFrio = k * C_REL.solido * F_FRIO * (tRef - s.tMin);   // de tMin a tRef
    // En la sublimación las partículas se separan del todo de una vez: absorbe
    // la energía de la fusión y la de la vaporización juntas (como en la realidad).
    const eSol = s.eFrio + k * C_REL.solido * (s.tf - tRef);
    s.segE = s.sublima ? [eSol, E_FUSION + E_VAPOR, 0, 0, pG * k]
                       : [eSol, E_FUSION, pL * k, E_VAPOR, pG * k];
    s.eTot = s.segE.reduce((a, b) => a + b, 0);
}
Object.values(SUSTANCIAS).forEach(calcularTramos);

// --- MODOS ---
let currentMode = 'curva';   // 'curva' (calentar y enfriar) | 'fases' (diagrama de fases)

// --- ESTADO DE LA SIMULACIÓN ---
let sus;                 // sustancia actual
let energia = 0;         // energía almacenada (unidades didácticas)
let energiaInicial = 0;  // energía al reiniciar (para contar solo la aportada)
let tiempo  = 0;         // tiempo simulado (min)
let potencia = 0;        // -1 (enfriar al máximo) … +1 (calentar al máximo)
const velocidad = 1.3;   // multiplicador de tiempo: es el ritmo «1» del transporte (pausa, ⏭, ½ y ¼ están en js/escena-comun.js)
// Reloj de la simulación: un paso por fotograma a ritmo 1. A cámara lenta o en pausa
// no avanza, así que los destellos, la vibración del sólido y el equilibrio dinámico
// van con él y no con millis().
let pasosSim = 0;          // pasos de la simulación desde que se abrió la página
let pasosFotograma = 0;    // pasos que toca dar en este fotograma (0 en pausa y entre pasos a ritmo ½ y ¼)
const MS_PASO = 1000 / 60;
function relojSim() { return pasosSim * MS_PASO; }
let estado;              // resultado de estadoDesdeEnergia()
let limite = 0;          // +1 / −1: la placa se apagó sola al llegar al tope / al fondo

// --- ESTADO GLOBAL ---
// THEME (colores del lienzo del tema activo) está en js/escena-comun.js


// ─────────────────────────────────────────────────────────────────
function setup() {
    calcularEscena();
    const canvas = createCanvas(CV_W, CV_H);
    pixelDensity(1);   // fitCanvas() la ajusta a lo que se ve en pantalla
    canvas.parent('canvas-container');
    canvas.elt.setAttribute('role', 'img');
    canvas.elt.setAttribute('aria-label', i18n.t('Simulación de cambios de estado: recipiente, partículas y gráfica. Los mensajes de la simulación se leen en voz alta.'));
    fitCanvas();
    frameRate(60);
    textFont('monospace');
    if (document.fonts) document.fonts.load('600 12px Fredoka');

    document.getElementById('mode-curva').addEventListener('click', () => setMode('curva'));
    document.getElementById('mode-fases').addEventListener('click', () => setMode('fases'));

    setupCurvaControls();
    setupFasesControls();
    iniciarSelectorTema();

    setupEscenaControles();
    cambiarSustancia('agua');

    // Pausa, paso a paso y cámara lenta (barra espaciadora, «.»): js/escena-comun.js.
    // Con ?pausa=1 la escena corre 1,5 s (lo que tardan las partículas en asentarse tras
    // elegir temperatura y presión) y se para.
    iniciarTransporte({ hueco: '#transporte', calentar: 90 });
    // Enlace para clase: los mismos parámetros que ya leen las fichas (ver abajo)
    iniciarEnlaceClase({ ruta: 'cambios-estado', parametros: parametrosClase, nota: notaClase });
    ayudaTeclado();

    // Ajustes de la dirección (fichas del alumnado): ver js/parametros.js.
    // «sustancia», «temperatura» y «presion» (en atm) valen para el modo en el que
    // se abra; la presión del diagrama va en escala logarítmica.
    const pulsar = (sel) => (v) => { const b = document.querySelector(sel(v)); if (b) b.click(); };
    aplicarParametrosUrl({
        tema:        (v) => { const t = { simulaciencia: 'marca', marca: 'marca', claro: 'light', oscuro: 'dark', contraste: 'contrast' }[v];
                                  const b = t && document.querySelector(`.theme-opt[data-theme="${t}"]`); if (b) b.click(); },
        modo:        urlParam.click({ curva: 'mode-curva', fases: 'mode-fases' }),
        sustancia:   (v) => {
            if (currentMode === 'fases') { const b = document.querySelector(`[data-fsus="${v === 'hielo-seco' || v === 'hieloseco' ? 'co2' : v}"]`); if (b) b.click(); return; }
            const clave = { 'hielo-seco': 'hieloSeco', 'hieloseco': 'hieloSeco' }[v] || v;
            const b = document.querySelector(`[data-sus="${clave}"]`); if (b) b.click();
        },
        potencia:    urlParam.range('slider-potencia'),
        placa:       pulsar((v) => `[data-placa="${{ enfriar: -1, apagar: 0, calentar: 1 }[v]}"]`),
        retos:       (v) => { if (['1', 'si', 'sí', 'true'].includes(v)) abrirRetos(true); },
        uniones:     urlParam.toggle('check-uniones', (c) => c.checked),
        estelas:     urlParam.toggle('check-estelas', (c) => c.checked),
        temperatura: urlParam.range('slider-fases-T'),
        presion:     (v) => {
            const pAtm = parseFloat(v.replace(',', '.'));
            if (!(pAtm > 0)) return;
            const pos = 1000 * (Math.log(pAtm) - Math.log(dg.pMin)) / (Math.log(dg.pMax) - Math.log(dg.pMin));
            urlParam.range('slider-fases-P')(String(pos));
        },
        ...TIEMPO.ui.urlParam,
    });
}

// ═════════ ENLACE PARA CLASE (js/escena-comun.js, apartado 11) ═════════
// Los mismos nombres que lee aplicarParametrosUrl en setup(): modo, sustancia,
// potencia y placa (calentar y enfriar); temperatura y presion en atm (diagrama).
function parametrosClase(p) {
    if (currentMode === 'fases') {
        p.set('modo', 'fases');
        if (claveDiagrama() !== 'agua') p.set('sustancia', claveDiagrama());
        p.set('temperatura', String(Math.round(fT)));
        p.set('presion', String(+fP.toPrecision(3)));
        return;
    }
    if (sus.clave !== 'agua') p.set('sustancia', sus.clave === 'hieloSeco' ? 'hielo-seco' : sus.clave);
    if (potencia !== 0) { p.set('potencia', String(Math.round(Math.abs(potencia) * 100))); p.set('placa', potencia > 0 ? 'calentar' : 'enfriar'); }
    if (!verUniones) p.set('uniones', '0');
    if (!verEstelas) p.set('estelas', '0');
}
function notaClase(partes) {
    const minus = (t) => t.charAt(0).toLowerCase() + t.slice(1);
    if (currentMode === 'fases') {
        partes.push(i18n.t('el modo {m} con {s}', { m: i18n.t('Presión y temperatura'), s: i18n.t(dg.nombre) }));
        partes.push(i18n.t('a {T} °C y {P} atm', { T: fmtT(fT), P: fmtP(fP) }));
        return;
    }
    partes.push(i18n.t('el modo {m} con {s}', { m: i18n.t('Calentar y enfriar'), s: minus(i18n.t(sus.nombre)) }));
    if (potencia !== 0) partes.push(i18n.t(potencia > 0 ? 'con la placa calentando al {n} %' : 'con la placa enfriando al {n} %', { n: Math.round(Math.abs(potencia) * 100) }));
}

function draw() {
    vigilarRendimiento();
    updateTheme();
    // Pausa, paso a paso y cámara lenta (js/escena-comun.js, apartado 10)
    pasosFotograma = pasosDelFotograma();
    const dtPaso = TIEMPO.pausa ? 1 / 60 : min(deltaTime / 1000, 0.1);
    if (currentMode === 'curva') {
        clear();
        textFont(THEME.fun ? 'Fredoka' : FUENTE_TEXTO);
        if (!historial.length) registrarMuestra();   // el primer punto de la gráfica, aunque se abra en pausa
        for (let i = 0; i < pasosFotograma; i++) {
            pasosSim++;
            actualizarModelo(dtPaso * velocidad);
            updateParticles(estado, agitacion(estado.T, sus.tMin, sus.tf, sus.teb, sus.tMax));
        }
        drawEscena();
        if (frameCount % 4 === 0) updateCurvaUI();
        return;
    }
    clear();
    textFont(THEME.fun ? 'Fredoka' : FUENTE_TEXTO);
    drawFasesEscena();
}

// Ratón y pantalla táctil (p5 traduce los toques a eventos de ratón)
function mousePressed()  { if (currentMode === 'fases') fasesPressed(); }
function mouseDragged()  { if (currentMode === 'fases') fasesDragged(); }
function mouseReleased() { arrastrando = false; }
// En el móvil el lienzo es largo: solo se bloquea el desplazamiento de la
// página cuando el dedo empieza dentro del diagrama.
function touchStarted(e) {
    if (currentMode !== 'fases' || !e || e.target.tagName !== 'CANVAS') return true;
    if (!dentroDiagrama(mouseX, mouseY)) return true;
    fasesPressed();
    return false;
}
function touchMoved(e) {
    if (currentMode === 'fases' && arrastrando) { fasesDragged(); return false; }
    return true;
}
function touchEnded() { arrastrando = false; return true; }


// ═══════════════════════════════════════════════════════════════════
//  MODELO: ENERGÍA → TEMPERATURA Y ESTADO
// ═══════════════════════════════════════════════════════════════════

// A partir de la energía almacenada devuelve la temperatura, la fracción de
// sustancia en cada estado y el tramo de la curva en el que estamos.
function estadoDesdeEnergia(E, s) {
    const [eS, eF, eL, eV, eG] = s.segE;
    let T, fs = 0, fl = 0, fg = 0, tramo;

    if (E < eS) {
        tramo = 'solido';
        T = E < s.eFrio ? lerp(s.tMin, s.tRef, E / s.eFrio)
                        : lerp(s.tRef, s.tf, (E - s.eFrio) / (eS - s.eFrio));
        fs = 1;
    } else if (E < eS + eF && s.sublima) {
        tramo = 'sublimacion';
        T = s.tf;
        fg = (E - eS) / eF;
        fs = 1 - fg;
    } else if (E < eS + eF) {
        tramo = 'fusion';
        T = s.tf;
        fl = (E - eS) / eF;
        fs = 1 - fl;
    } else if (E < eS + eF + eL) {
        tramo = 'liquido';
        T = lerp(s.tf, s.teb, (E - eS - eF) / eL);
        fl = 1;
    } else if (E < eS + eF + eL + eV) {
        tramo = 'vaporizacion';
        T = s.teb;
        fg = (E - eS - eF - eL) / eV;
        fl = 1 - fg;
    } else {
        tramo = 'gas';
        T = lerp(s.teb, s.tMax, min(1, (E - eS - eF - eL - eV) / eG));
        fg = 1;
    }
    return { T, fs, fl, fg, tramo };
}

// Energía que corresponde a un sólido a temperatura T (para el estado inicial).
function energiaSolido(T, s) {
    if (T < s.tRef) return s.eFrio * constrain((T - s.tMin) / (s.tRef - s.tMin), 0, 1);
    return s.eFrio + (s.segE[0] - s.eFrio) * constrain((T - s.tRef) / (s.tf - s.tRef), 0, 1);
}

function actualizarModelo(dt) {
    // El reloj no arranca hasta que se enciende la placa por primera vez:
    // así la gráfica no se llena de una línea plana mientras nadie toca nada.
    if (tiempo === 0 && potencia === 0) {
        estado = estadoDesdeEnergia(energia, sus);
        if (!historial.length) registrarMuestra();
        return;
    }
    tiempo += dt;
    energia = constrain(energia + potencia * POT_MAX * dt, 0, sus.eTot);
    // Al llegar al extremo del termómetro se apaga la placa: si siguiera
    // encendida, la gráfica pintaría una meseta que no existe.
    if ((potencia > 0 && energia >= sus.eTot) || (potencia < 0 && energia <= 0)) {
        const signo = Math.sign(potencia);
        document.getElementById('slider-potencia').value = 0;
        setPotencia(0);
        limite = signo;
    }
    estado = estadoDesdeEnergia(energia, sus);
    registrarMuestra();
}

function reiniciarYSeguir() { reiniciar(); if (TIEMPO.pausa) TIEMPO.ui.pausar(false); }
function reiniciar() {
    energia = energiaSolido(sus.tIni, sus);
    energiaInicial = energia;
    limite = 0;
    tiempo = 0;
    historial = [];
    burbujasV = [];
    gotasV = [];
    trozosVivos = null;
    initParticles();
    estado = estadoDesdeEnergia(energia, sus);
    if (typeof retosReiniciar === 'function') retosReiniciar();
}

// Marca como activo un botón de un grupo de opciones (role="radio")
function marcarGrupo(selector, activo) {
    document.querySelectorAll(selector).forEach(b => {
        b.classList.toggle('active', b === activo);
        b.setAttribute('aria-checked', String(b === activo));
    });
}

function cambiarSustancia(clave) {
    sus = SUSTANCIAS[clave];
    sus.clave = clave;
    marcarGrupo('[data-sus]', document.querySelector(`[data-sus="${clave}"]`));
    document.getElementById('sustancia-hint').innerHTML =
        i18n.t(sus.sublima
                   ? 'A 1 atm no es líquido: sublima a <strong>{tf} °C</strong><br><em>¿Sabías que…?</em> {c}'
                   : 'Funde a <strong>{tf} °C</strong> · Hierve a <strong>{teb} °C</strong><br><em>¿Sabías que…?</em> {c}',
               { tf: fmtT(sus.tf), teb: fmtT(sus.teb), c: i18n.t(sus.curiosidad) });
    const hint = document.getElementById('sustancia-hint');
    hint.innerHTML = hint.innerHTML.replace('<br>', '<span class="curiosidad"><br>') + '</span>';
    reiniciar();
    updateCurvaUI();
}

// Nombre del estado o del cambio de estado, según el sentido de la energía.
function describirEstado(e) {
    const signo = Math.sign(potencia);
    switch (e.tramo) {
        case 'solido':  return { txt: i18n.t('Sólido'),  cls: 'st-solid' };
        case 'liquido': return { txt: i18n.t('Líquido'), cls: 'st-liquid' };
        case 'gas':     return { txt: i18n.t('Gas'),     cls: 'st-gas' };
        case 'fusion':
            if (signo > 0) return { txt: i18n.t('Fusión  (sólido → líquido)'), cls: 'st-change' };
            if (signo < 0) return { txt: i18n.t('Solidificación  (líquido → sólido)'), cls: 'st-change' };
            return { txt: i18n.t('Sólido y líquido a la vez'), cls: 'st-change' };
        case 'sublimacion':
            if (signo > 0) return { txt: i18n.t('Sublimación  (sólido → gas)'), cls: 'st-change' };
            if (signo < 0) return { txt: i18n.t('Sublimación inversa  (gas → sólido)'), cls: 'st-change' };
            return { txt: i18n.t('Sólido y gas a la vez'), cls: 'st-change' };
        case 'vaporizacion':
            if (signo > 0) return { txt: i18n.t('Vaporización  (líquido → gas)'), cls: 'st-change' };
            if (signo < 0) return { txt: i18n.t('Condensación  (gas → líquido)'), cls: 'st-change' };
            return { txt: i18n.t('Líquido y gas a la vez'), cls: 'st-change' };
    }
}


// ═══════════════════════════════════════════════════════════════════
//  CONTROLES DEL MODO CURVA
// ═══════════════════════════════════════════════════════════════════
function setupCurvaControls() {
    document.querySelectorAll('[data-sus]').forEach(btn => {
        btn.addEventListener('click', () => cambiarSustancia(btn.dataset.sus));
    });

    const slPot = document.getElementById('slider-potencia');
    slPot.addEventListener('input', () => setPotencia(parseInt(slPot.value, 10)));
    setPotencia(parseInt(slPot.value, 10));


    // Botones rápidos de la placa: cambian el sentido y conservan la intensidad
    // elegida en el deslizador (al encender desde «Apagar», al 50 %).
    document.querySelectorAll('[data-placa]').forEach(btn => {
        btn.addEventListener('click', () => {
            const signo = parseInt(btn.dataset.placa, 10);
            const mag = Math.abs(parseInt(slPot.value, 10)) || 50;
            slPot.value = signo * mag;
            setPotencia(signo * mag);
        });
    });

    // En los grupos de opciones, las flechas pasan a la opción vecina (como en un grupo de radio)
    document.querySelectorAll('.carril[role="radiogroup"], .carril[role="tablist"]').forEach(grupo => {
        grupo.addEventListener('keydown', (e) => {
            const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
            if (!paso) return;
            e.preventDefault();
            const btns = [...grupo.querySelectorAll('button')];
            const i = btns.indexOf(document.activeElement);
            const sig = btns[(i + paso + btns.length) % btns.length];
            sig.focus();
            sig.click();
        });
    });

    document.getElementById('btn-reiniciar').addEventListener('click', reiniciarYSeguir);

    // Atajo de teclado: R (reiniciar).
    // No actúan si el foco está en un control, que ya usa esas teclas.
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (currentMode !== 'curva') return;
        if (e.target.closest('button, input, select, textarea, summary, a')) return;
        if (e.key === 'r' || e.key === 'R') reiniciarYSeguir();
    });

    const chkUniones = document.getElementById('check-uniones');
    const chkEstelas = document.getElementById('check-estelas');
    chkUniones.addEventListener('change', () => { verUniones = chkUniones.checked; });
    chkEstelas.addEventListener('change', () => { verEstelas = chkEstelas.checked; });
}

function setPotencia(v) {
    potencia = v / 100;
    limite = 0;
    const sl = document.getElementById('slider-potencia');
    const from = v >= 0 ? 50 : 50 + v / 2;
    const to   = v >= 0 ? 50 + v / 2 : 50;
    sl.style.setProperty('--from', from + '%');
    sl.style.setProperty('--to', to + '%');
    sl.style.setProperty('--pc', v >= 0 ? '#ff5a5acc' : '#3a8ee6cc');
    document.getElementById('val-potencia').textContent =
        v === 0 ? '0 %' : (v > 0 ? '+' : '−') + Math.abs(v) + ' %';

    const signo = Math.sign(v);
    marcarGrupo('[data-placa]', document.querySelector('[data-placa="' + signo + '"]'));

}

function updateCurvaUI() {
    if (!estado) return;
    anunciar(mensajeDidactico());
    if (typeof retosComprobar === 'function') retosComprobar();
}

// Reparte la energía almacenada entre la que subió la temperatura (tramos con
// pendiente) y la que separó las partículas (mesetas de cambio de estado).
function repartoEnergia(E) {
    let sensible = 0, latente = 0, acum = 0;
    sus.segE.forEach((e, i) => {
        const parte = constrain(E - acum, 0, e);
        if (i === 1 || i === 3) latente += parte; else sensible += parte;
        acum += e;
    });
    return { sensible, latente };
}

// ═══════════════════════════════════════════════════════════════════
//  FRANJA DE MENSAJES: explica qué está pasando y por qué
// ═══════════════════════════════════════════════════════════════════
const BANNER = { x: 20, y: 12, w: 1010, h: 50 };

function mensajeDidactico() {
    const s = Math.sign(potencia);
    const tf = fmtT(sus.tf) + ' °C', teb = fmtT(sus.teb) + ' °C';
    const N = { solid: i18n.t(sus.nombres.solid), liquid: i18n.t(sus.nombres.liquid), gas: i18n.t(sus.nombres.gas) };

    if (limite < 0 || energia <= 0) return { tag: i18n.t('CERO ABSOLUTO'), col: THEME.accent,
        txt: i18n.t('Las partículas se han quedado quietas: ya no se les puede quitar más energía. Es la temperatura más baja posible y la placa se ha apagado sola. Calienta para seguir.') };
    if (limite > 0) return { tag: i18n.t('LÍMITE'), col: THEME.textDim,
        txt: i18n.t('El termómetro ha llegado a su máximo y la placa se ha apagado sola. Sin energía que entre, la temperatura ya no sube. Enfría para seguir.') };

    switch (estado.tramo) {
        case 'solido':
            if (s > 0) return { tag: i18n.t('SÓLIDO'), col: THEME.solid,
                txt: i18n.t('El {s} se calienta: sus partículas vibran cada vez más deprisa y la temperatura sube.', { s: N.solid }) };
            if (s < 0) return { tag: i18n.t('SÓLIDO'), col: THEME.solid,
                txt: i18n.t('El {s} se enfría: sus partículas vibran cada vez más despacio y la temperatura baja.', { s: N.solid }) };
            return { tag: i18n.t('SÓLIDO'), col: THEME.solid,
                txt: i18n.t('Placa apagada: no entra ni sale energía y nada cambia. Mueve la potencia para calentar o enfriar.') };
        case 'fusion':
            if (s > 0) return { tag: i18n.t('FUSIÓN'), col: THEME.change,
                txt: i18n.t('La energía se usa para romper las uniones entre partículas, no para subir la temperatura. Por eso se queda en {tf} hasta que todo se funde.', { tf }) };
            if (s < 0) return { tag: i18n.t('SOLIDIFICACIÓN'), col: THEME.change,
                txt: i18n.t('Las partículas del líquido pierden energía y vuelven a ordenarse. La temperatura se mantiene en {tf} hasta que todo es sólido.', { tf }) };
            return { tag: i18n.t('EQUILIBRIO'), col: THEME.change,
                txt: i18n.t('Sólido y líquido conviven a {tf}. Mientras no entre ni salga energía, la proporción no cambia.', { tf }) };
        case 'sublimacion':
            if (s > 0) return { tag: i18n.t('SUBLIMACIÓN'), col: THEME.change,
                txt: i18n.t('Las partículas escapan del sólido directamente como gas, sin pasar por líquido. La energía se gasta en separarlas: la temperatura se queda en {tf}.', { tf }) };
            if (s < 0) return { tag: i18n.t('SUBLIMACIÓN INVERSA'), col: THEME.change,
                txt: i18n.t('Las partículas del gas pierden energía y se ordenan directamente en el sólido, sin pasar por líquido. La temperatura se mantiene en {tf}.', { tf }) };
            return { tag: i18n.t('EQUILIBRIO'), col: THEME.change,
                txt: i18n.t('Sólido y gas conviven a {tf}. Mientras no entre ni salga energía, la proporción no cambia.', { tf }) };
        case 'liquido':
            if (s > 0) return { tag: i18n.t('LÍQUIDO'), col: THEME.liquid,
                txt: i18n.t('El {s} se calienta: sus partículas se mueven y se deslizan cada vez más rápido.', { s: N.liquid }) };
            if (s < 0) return { tag: i18n.t('LÍQUIDO'), col: THEME.liquid,
                txt: i18n.t('El {s} se enfría: sus partículas se mueven cada vez más despacio.', { s: N.liquid }) };
            return { tag: i18n.t('LÍQUIDO'), col: THEME.liquid,
                txt: i18n.t('Placa apagada: no entra ni sale energía y nada cambia. Mueve la potencia para calentar o enfriar.') };
        case 'vaporizacion':
            if (s > 0) return { tag: i18n.t('EBULLICIÓN'), col: THEME.change,
                txt: i18n.t('Las partículas se separan del todo y escapan como gas (por eso salen burbujas). La energía se gasta en separarlas: la temperatura no pasa de {teb}.', { teb }) };
            if (s < 0) return { tag: i18n.t('CONDENSACIÓN'), col: THEME.change,
                txt: i18n.t('Las partículas del gas pierden energía, se juntan y vuelven a ser líquido (gotas en la tapa). La temperatura se mantiene en {teb}.', { teb }) };
            return { tag: i18n.t('EQUILIBRIO'), col: THEME.change,
                txt: i18n.t('Líquido y gas conviven a {teb}. Mientras no entre ni salga energía, la proporción no cambia.', { teb }) };
        case 'gas':
            if (s > 0) return { tag: i18n.t('GAS'), col: THEME.gas,
                txt: i18n.t('El {s} se calienta: sus partículas se mueven cada vez más rápido y ocupan todo el recipiente.', { s: N.gas }) };
            if (s < 0) return { tag: i18n.t('GAS'), col: THEME.gas,
                txt: i18n.t('El {s} se enfría: sus partículas se mueven cada vez más despacio.', { s: N.gas }) };
            return { tag: i18n.t('GAS'), col: THEME.gas,
                txt: i18n.t('Placa apagada: no entra ni sale energía y nada cambia. Mueve la potencia para calentar o enfriar.') };
    }
}

// FUENTE_TEXTO, MOV_REDUCIDO, salto() y estrella() están en js/escena-comun.js.

// ═══════════════════════════════════════════════════════════════════
//  VISTA MICROSCÓPICA: "LO QUE NO VEMOS" (modelo de partículas)
//
//  Todas las partículas son iguales y tienen el mismo color en cualquier
//  estado: lo que cambia es su orden, su separación y su movimiento.
//  Cuántas hay en cada estado lo decide el modelo de energía.
// ═══════════════════════════════════════════════════════════════════
let particulas = [];
let sitios = [];          // huecos de la red cristalina
let sitiosPorOrden = [];  // ordenados: los primeros se funden antes (los de fuera)
let verUniones = true;
let verEstelas = true;
let flotacion = 0;        // cuánto ha subido la red del sólido que flota (hielo)

function initParticles() {
    const P_SEP = sepRed();
    const x0 = LENS.x + LENS.w / 2 - (P_COLS - 1) * P_SEP / 2;
    const yb = LENS.y + LENS.h - P_R - 4;
    sitios = [];
    for (let i = 0; i < P_N; i++) {
        const fila = Math.floor(i / P_COLS), col = i % P_COLS;   // fila 0 = abajo
        // Se funden antes las partículas de arriba y de los bordes
        // (si el sólido flota, como el hielo, se funde antes por abajo, donde toca el líquido)
        const flota = currentMode === 'curva' && sus.flota;
        const orden = (flota ? P_ROWS - 1 - fila : fila) + abs(col - (P_COLS - 1) / 2) * 0.45 + ((i * 7919) % 13) / 40;
        // ang: orientación de la molécula en la red (alterna, como en un cristal)
        sitios.push({ x: x0 + col * P_SEP, y: yb - fila * P_SEP, y0: yb - fila * P_SEP, fila, col, orden, ocupa: i, ang: HALF_PI * ((fila + col) % 4) });
    }
    sitiosPorOrden = [...sitios].sort((a, b) => b.orden - a.orden);
    flotacion = 0;

    particulas = sitios.map((s, i) => ({
        x: s.x, y: s.y, vx: 0, vy: 0, st: 'solid', sitio: s,
        f1: random(TWO_PI), f2: random(TWO_PI), ang: s.ang, w: 0,
    }));
}

// Coloca todas las partículas directamente en un estado (al cambiar de modo),
// sin mostrar una transición que en realidad no ha ocurrido.
function colocarParticulas(st) {
    initParticles();
    if (st === 'solid') return;
    sitios.forEach(s => { s.ocupa = -1; });
    const porFila = Math.floor((LENS.w - 6) / (2 * P_R));
    particulas.forEach((p, i) => {
        p.st = st; p.sitio = null;
        if (st === 'liquid') {
            p.x = LENS.x + 3 + P_R + (i % porFila) * 2 * P_R + random(-1, 1);
            p.y = LENS.y + LENS.h - 3 - P_R - Math.floor(i / porFila) * 2 * P_R;
            p.vx = random(-1, 1); p.vy = 0;
        } else {
            p.x = random(LENS.x + P_R, LENS.x + LENS.w - P_R);
            p.y = random(LENS.y + P_R, LENS.y + LENS.h - P_R);
            const a = random(TWO_PI);
            p.vx = 3.5 * cos(a); p.vy = 3.5 * sin(a);
        }
    });
}

// Equilibrio dinámico: una partícula pasa del estado a al b y otra del b al a
// a la vez, así que las cantidades no cambian. Ambas se resaltan un momento.
function intercambiarEstados(a, b) {
    const tiene = (st) => particulas.some(p => p.st === st);
    if (!tiene(a) || !tiene(b)) return;
    const par = [a, b].sort().join('+');     // 'gas+liquid', 'liquid+solid', 'gas+solid'
    const ahora = relojSim();

    if (par === 'gas+liquid') {
        const liq = particulas.filter(p => p.st === 'liquid').reduce((m, p) => (p.y < m.y ? p : m));
        const gas = particulas.filter(p => p.st === 'gas').reduce((m, p) => (p.y > m.y ? p : m));
        liq.st = 'gas'; liq.vy = -3; liq.vx = random(-2, 2);
        gas.st = 'liquid';
        liq.flash = gas.flash = ahora;
        return;
    }
    // Con sólido: se suelta la partícula más exterior de la red y la partícula
    // libre (líquido o gas) más cercana ocupa su hueco
    const otro = par === 'liquid+solid' ? 'liquid' : 'gas';
    const cS = particulas.filter(p => p.st === 'solid').length;
    const s = sitiosPorOrden[P_N - cS];
    const sale = particulas[s.ocupa];
    let entra = null, dMin = Infinity;
    for (const p of particulas) {
        if (p.st !== otro) continue;
        const d = dist(p.x, p.y, s.x, s.y);
        if (d < dMin) { dMin = d; entra = p; }
    }
    sale.st = otro; sale.sitio = null;
    if (otro === 'gas') { sale.vy = -3; sale.vx = random(-2, 2); }
    else                { sale.vy = -0.8; sale.vx = random(-0.8, 0.8); }
    entra.st = 'solid'; entra.sitio = s; s.ocupa = particulas.indexOf(entra);
    sale.flash = entra.flash = ahora;
}

// Ajusta cuántas partículas hay en cada estado según las fracciones del modelo.
function asignarEstados(est) {
    const nS = Math.round(est.fs * P_N);
    const nG = Math.round(est.fg * P_N);
    let cS = particulas.filter(p => p.st === 'solid').length;
    let cG = particulas.filter(p => p.st === 'gas').length;

    // Fusión: se suelta la partícula sólida más exterior
    while (cS > nS) {
        const s = sitiosPorOrden[P_N - cS];
        const p = particulas[s.ocupa];
        p.st = 'liquid'; p.sitio = null; s.ocupa = -1;
        p.vy = -0.8 * K_VEL; p.vx = random(-0.8, 0.8) * K_VEL;
        p.flash = relojSim();
        cS--;
    }
    // Solidificación: la partícula libre más cercana ocupa el siguiente hueco de la red
    while (cS < nS) {
        const s = sitiosPorOrden[P_N - cS - 1];
        let mejor = -1, dMin = Infinity;
        particulas.forEach((p, i) => {
            if (p.st === 'solid') return;
            const d = dist(p.x, p.y, s.x, s.y) + (p.st === 'gas' ? 1000 : 0);
            if (d < dMin) { dMin = d; mejor = i; }
        });
        if (mejor < 0) break;
        const p = particulas[mejor];
        if (p.st === 'gas') cG--;
        p.st = 'solid'; p.sitio = s; s.ocupa = mejor;
        cS++;
    }
    // Vaporización: escapa la partícula de líquido más alta (la de la superficie)
    while (cG < nG) {
        const liq = particulas.filter(p => p.st === 'liquid');
        if (liq.length === 0) break;
        const p = liq.reduce((a, b) => (b.y < a.y ? b : a));
        p.st = 'gas'; p.vy = -3 * K_VEL; p.vx = random(-2, 2) * K_VEL;
        p.flash = relojSim();
        cG++;
    }
    // Condensación: la partícula de gas más baja vuelve al líquido
    while (cG > nG) {
        const gas = particulas.filter(p => p.st === 'gas');
        const p = gas.reduce((a, b) => (b.y > a.y ? b : a));
        p.st = 'liquid';
        cG--;
    }
}

// Agitación de las partículas según la temperatura, dentro del rango de cada
// estado (así se ve igual en todas las sustancias): amplitud de vibración del
// sólido y rapidez del líquido y del gas.
function agitacion(T, tMin, tFus, tEb, tMax) {
    return {
        // Hasta el cero absoluto (modo Calentar y enfriar), la vibración del sólido
        // baja hasta cero: las partículas se quedan quietas (modelo clásico).
        ampSol: tMin <= CERO_ABS ? constrain(map(T, tMin, tFus, 0, 3.2), 0, 3.2)
                                 : constrain(map(T, tMin, tFus, 0.8, 3.2), 0.8, 3.2),
        vLiq:   constrain(map(T, tFus, tEb, 0.9, 1.9), 0.9, 1.9),
        vGas:   constrain(map(T, tEb, tMax, 3.2, 4.6), 3.2, 4.6),
    };
}

// est: fracciones { fs, fl, fg } · ag: agitación · activo: si se mueven
function updateParticles(est, ag) {
    asignarEstados(est);

    const ampSol = ag.ampSol * K_VEL, vLiq = ag.vLiq * K_VEL, vGas = ag.vGas * K_VEL;
    const t = relojSim() * 0.02;
    flotar();

    for (const p of particulas) {
        if (p.st === 'solid') {
            // Muelle hacia su hueco de la red + vibración
            const tx = p.sitio.x + ampSol * sin(t * 1.7 + p.f1);
            const ty = p.sitio.y + ampSol * cos(t * 1.3 + p.f2);
            p.vx = p.vx * 0.7 + (tx - p.x) * 0.12;
            p.vy = p.vy * 0.7 + (ty - p.y) * 0.12;
            const v = Math.hypot(p.vx, p.vy);
            if (v > 3 * K_VEL) { p.vx *= 3 * K_VEL / v; p.vy *= 3 * K_VEL / v; }
        } else if (p.st === 'liquid') {
            p.vy += 0.16 * K_VEL;                       // se quedan abajo
            p.vx += random(-0.25, 0.25) * K_VEL; p.vy += random(-0.25, 0.25) * K_VEL;
            termostato(p, vLiq);
        } else {
            p.vx += random(-0.05, 0.05) * K_VEL; p.vy += random(-0.05, 0.05) * K_VEL;
            termostato(p, vGas);
        }
        p.x += p.vx; p.y += p.vy;
        girar(p, ag.ampSol, ag.vLiq, ag.vGas, t);
    }

    for (let k = 0; k < 2; k++) colisiones();
    paredes();
}

// El sólido que flota (el hielo) descansa sobre su líquido: la red sube o baja
// para que su fila más baja toque la superficie del líquido, sin hueco entre ambos.
function flotar() {
    if (currentMode !== 'curva' || !sus.flota) return;
    let j0 = P_ROWS;
    for (const st of sitios) if (st.ocupa >= 0 && particulas[st.ocupa].st === 'solid') j0 = Math.min(j0, st.fila);
    if (j0 >= P_ROWS) return;
    const nL = particulas.filter(p => p.st === 'liquid').length;
    const porFila = Math.floor((LENS.w - 6) / (2 * P_R));
    const hLiq = nL / porFila * 2 * P_R * 0.9;
    const objetivo = hLiq - j0 * sepRed();
    flotacion += (objetivo - flotacion) * 0.06;
    for (const st of sitios) st.y = st.y0 - flotacion;
}

// Giro de las moléculas: en el sólido oscilan alrededor de su orientación en la
// red; en el líquido giran despacio y en el gas, más deprisa.
function girar(p, ampSol, vLiq, vGas, t) {
    if (p.st === 'solid') {
        const obj = p.sitio.ang + ampSol * 0.07 * sin(t * 1.1 + p.f1);
        p.ang += Math.atan2(Math.sin(obj - p.ang), Math.cos(obj - p.ang)) * 0.15;
        p.w = 0;
        return;
    }
    const wMax = p.st === 'liquid' ? 0.035 * vLiq : 0.03 * vGas;
    p.w = constrain(p.w * 0.98 + random(-0.012, 0.012), -wMax, wMax);
    p.ang += p.w;
}

// Lleva poco a poco la rapidez de la partícula hacia la que marca la temperatura.
function termostato(p, objetivo) {
    const v = Math.hypot(p.vx, p.vy);
    if (v < 1e-4) { p.vx = random(-1, 1) * objetivo; p.vy = random(-1, 1) * objetivo; return; }
    const f = lerp(1, objetivo / v, 0.08);
    p.vx *= f; p.vy *= f;
}

function colisiones() {
    const dMin = 2 * P_R, dAlcance2 = (dMin * 1.35) * (dMin * 1.35);
    for (let i = 0; i < P_N; i++) {
        const a = particulas[i];
        for (let j = i + 1; j < P_N; j++) {
            const b = particulas[j];
            if (a.st === 'solid' && b.st === 'solid') continue;
            const dx = b.x - a.x, dy = b.y - a.y;
            const d2 = dx * dx + dy * dy;
            if (d2 === 0 || d2 > dAlcance2) continue;   // la raíz solo si están cerca
            const d = Math.sqrt(d2);
            const nx = dx / d, ny = dy / d;

            if (d < dMin) {
                const solape = dMin - d;
                // Las partículas del sólido no se desplazan
                const wa = a.st === 'solid' ? 0 : (b.st === 'solid' ? 1 : 0.5);
                const wb = 1 - wa;
                a.x -= nx * solape * wa; a.y -= ny * solape * wa;
                b.x += nx * solape * wb; b.y += ny * solape * wb;

                const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                if (rel < 0) {
                    if (wa > 0 && wb > 0) {           // choque elástico entre iguales
                        a.vx += rel * nx; a.vy += rel * ny;
                        b.vx -= rel * nx; b.vy -= rel * ny;
                    } else {                          // rebote contra el sólido
                        const p = wa > 0 ? a : b, s = wa > 0 ? -1 : 1;
                        const vn = (p.vx * nx + p.vy * ny) * s;
                        if (vn < 0) { p.vx -= 2 * vn * nx * s; p.vy -= 2 * vn * ny * s; }
                    }
                }
            } else if (a.st === 'liquid' && b.st === 'liquid') {
                // Atracción débil entre partículas del líquido: se mantienen juntas
                a.vx += nx * 0.05; a.vy += ny * 0.05;
                b.vx -= nx * 0.05; b.vy -= ny * 0.05;
            }
        }
    }
}

function paredes() {
    const x0 = LENS.x + P_R + 2, x1 = LENS.x + LENS.w - P_R - 2;
    const y0 = LENS.y + P_R + 2, y1 = LENS.y + LENS.h - P_R - 2;
    for (const p of particulas) {
        if (p.st === 'solid') continue;
        if (p.x < x0) { p.x = x0; p.vx = abs(p.vx); }
        if (p.x > x1) { p.x = x1; p.vx = -abs(p.vx); }
        if (p.y < y0) { p.y = y0; p.vy = abs(p.vy); }
        if (p.y > y1) { p.y = y1; p.vy = -abs(p.vy) * (p.st === 'liquid' ? 0.5 : 1); }
    }
}

// Estados (los usa también el diagrama de fases)
const LEYENDA = [
    { st: 'solid',  f: 'fs', titulo: 'SÓLIDO',  txt: 'Partículas muy juntas y ordenadas. Solo vibran en su sitio.' },
    { st: 'liquid', f: 'fl', titulo: 'LÍQUIDO', txt: 'Partículas juntas pero desordenadas. Se deslizan unas sobre otras.' },
    { st: 'gas',    f: 'fg', titulo: 'GAS',     txt: 'Partículas muy separadas. Se mueven libres y rápidas en todas direcciones.' },
];

// Forma de las partículas: el agua, el nitrógeno, el CO₂ y el yodo se dibujan como
// moléculas (átomos con sus colores habituales: O rojo, H blanco, N azul, C gris, I violeta);
// el resto, como esferas.
const COL_ATOMO = { O: '#e5484d', H: '#f4f6f8', N: '#5b84ff', C: '#8a929c', I: '#9b5bd6' };
function tipoMolecula() {
    if (currentMode === 'fases') return dg.molecula;
    return sus.molecula || 'esfera';
}

// Las partículas se dibujan con «sprites»: cada molécula se pinta una vez
// (con su borde) en un lienzo pequeño, para unos 48 giros posibles, y cada
// fotograma solo se estampa con drawImage. Antes eran ~300 círculos con borde
// por fotograma, lo más caro de la escena en un ordenador lento.
const N_GIROS = 48;
let spritesMol = null, spritesClave = '';
function pintarMolecula(ctx, tipo, ang) {
    const R = P_R, col = (c) => color(c).toString();
    const circ = (x, y, d, rell, borde) => {
        ctx.beginPath(); ctx.arc(x, y, d / 2, 0, TWO_PI);
        if (rell) { ctx.fillStyle = rell; ctx.fill(); }
        if (borde) ctx.stroke();
    };
    ctx.save();
    ctx.rotate(ang);
    ctx.lineWidth = THEME.fun ? 1.8 : 1.2; ctx.strokeStyle = col(THEME.particleEdge);
    if (tipo === 'h2o') {
        const a = radians(52), d = R * 0.74, yO = -R * 0.2;
        circ(0, yO, R * 1.3, col(COL_ATOMO.O), true);
        circ(-d * sin(a), yO + d * cos(a), R * 0.82, col(COL_ATOMO.H), true);
        circ( d * sin(a), yO + d * cos(a), R * 0.82, col(COL_ATOMO.H), true);
    } else if (tipo === 'n2') {
        circ(-R * 0.42, 0, R * 1.1, col(COL_ATOMO.N), true); circ(R * 0.42, 0, R * 1.1, col(COL_ATOMO.N), true);
    } else if (tipo === 'i2') {
        circ(-R * 0.4, 0, R * 1.15, col(COL_ATOMO.I), true); circ(R * 0.4, 0, R * 1.15, col(COL_ATOMO.I), true);
    } else if (tipo === 'co2') {
        circ(-R * 0.72, 0, R * 0.9, col(COL_ATOMO.O), true); circ(R * 0.72, 0, R * 0.9, col(COL_ATOMO.O), true);
        circ(0, 0, R * 0.95, col(COL_ATOMO.C), true);
    } else {   // esfera (con brillo)
        const fun = currentMode === 'curva' && THEME.fun;
        ctx.lineWidth = fun ? 2 : 1.5; ctx.strokeStyle = col(fun ? THEME.ink : THEME.particleEdge);
        circ(0, 0, R * 2 - 3, col(fun ? '#b9c2cc' : THEME.particle), true);
        circ(-R * 0.3, -R * 0.3, R * 0.55, 'rgba(255,255,255,0.55)', false);
    }
    ctx.restore();
}
function prepararSprites(tipo) {
    const pd = pixelDensity();
    const clave = [tipo, pd, P_R, currentMode, THEME.fun, THEME.particle, THEME.particleEdge, THEME.ink].join('|');
    if (spritesMol && clave === spritesClave) return;
    spritesClave = clave;
    const lado = Math.ceil(P_R * 3.4 + 6), n = tipo === 'esfera' ? 1 : N_GIROS;
    spritesMol = { lado, giros: n, lista: [] };
    for (let i = 0; i < n; i++) {
        const cv = document.createElement('canvas');
        cv.width = cv.height = Math.ceil(lado * pd);
        const c = cv.getContext('2d');
        c.scale(pd, pd); c.translate(lado / 2, lado / 2);
        pintarMolecula(c, tipo, i * TWO_PI / n);
        spritesMol.lista.push(cv);
    }
}
function dibujarParticulas() {
    const tipo = tipoMolecula();
    prepararSprites(tipo);
    const ctx = drawingContext, { lado, giros, lista } = spritesMol, m = lado / 2, pd = pixelDensity();
    for (const p of particulas) {
        let i = 0;
        if (giros > 1) { i = Math.round(p.ang / TWO_PI * giros) % giros; if (i < 0) i += giros; if (!(i >= 0)) i = 0; }
        // a píxel entero: estampar en posiciones fraccionarias obliga a interpolar
        ctx.drawImage(lista[i], Math.round((p.x - m) * pd) / pd, Math.round((p.y - m) * pd) / pd, lado, lado);
    }
}

function drawParticleWindow() {
    // A cámara lenta, entre dos pasos las partículas se dibujan donde van a estar
    // (así a ritmo ¼ el movimiento no va a saltos); se devuelven a su sitio al acabar.
    const fr = TIEMPO.pausa ? 0 : TIEMPO.fraccion;
    if (fr > 0) for (const p of particulas) { p.x += p.vx * fr; p.y += p.vy * fr; }
    dibujarVentanaParticulas();
    if (fr > 0) for (const p of particulas) { p.x -= p.vx * fr; p.y -= p.vy * fr; }
}
function dibujarVentanaParticulas() {
    const circulo = true;   // en los dos modos, el modelo es un círculo
    drawingContext.save();
    if (circulo) {
        noStroke(); fill(THEME.modelBg || THEME.lensBg);
        circle(MODELO.cx, MODELO.cy, MODELO.r * 2);
        drawingContext.beginPath();
        drawingContext.arc(MODELO.cx, MODELO.cy, MODELO.r, 0, TWO_PI);
        drawingContext.clip();
    } else {
        stroke(THEME.border); strokeWeight(1); fill(THEME.lensBg);
        rect(LENS.x, LENS.y, LENS.w, LENS.h, THEME.fun ? 14 : 8);
        drawingContext.beginPath();
        drawingContext.rect(LENS.x, LENS.y, LENS.w, LENS.h);
        drawingContext.clip();
    }

    if (THEME.fun && !circulo) {
        stroke(THEME.grid); strokeWeight(1);
        for (let gx = LENS.x + 20; gx < LENS.x + LENS.w; gx += 20) line(gx, LENS.y, gx, LENS.y + LENS.h);
        for (let gy = LENS.y + 20; gy < LENS.y + LENS.h; gy += 20) line(LENS.x, gy, LENS.x + LENS.w, gy);
    }
    if (verUniones) drawUniones();

    if (verEstelas) {
        const c = color(THEME.particle); c.setAlpha(60);
        stroke(c); strokeWeight(P_R * 0.8);
        const ctx = drawingContext;
        ctx.beginPath();
        for (const p of particulas) {
            if (p.st === 'solid') continue;
            ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 4, p.y - p.vy * 4);
        }
        ctx.stroke();
    }

    dibujarParticulas();

    // Contorno suave en las partículas que acaban de cambiar de estado
    noFill(); strokeWeight(1.6);
    drawingContext.setLineDash([3, 4]);
    const ahora = relojSim();
    for (const p of particulas) {
        const edad = ahora - (p.flash || -1e9);
        if (edad > 1400) continue;
        const c = color(THEME.text); c.setAlpha(200 * (1 - edad / 1400));
        stroke(c);
        circle(p.x, p.y, P_R * 2 + 8);
    }
    drawingContext.setLineDash([]);

    drawingContext.restore();
}

// Atracciones: fuertes y ordenadas en el sólido, débiles en el líquido, nulas en el gas.
function drawUniones() {
    // Una partícula que se está solidificando solo se une a la red al llegar a su hueco
    const enSitio = (s) => s && s.ocupa >= 0 &&
        dist(particulas[s.ocupa].x, particulas[s.ocupa].y, s.x, s.y) < 6;
    const ctx = drawingContext;
    // Cada familia de uniones es un solo trazado (un único stroke)
    stroke(THEME.bond); strokeWeight(3);
    ctx.beginPath();
    for (const s of sitios) {
        if (!enSitio(s)) continue;
        const a = particulas[s.ocupa];
        for (const vecino of [s.col < P_COLS - 1 ? sitios[s.fila * P_COLS + s.col + 1] : null,
                              s.fila < P_ROWS - 1 ? sitios[(s.fila + 1) * P_COLS + s.col] : null]) {
            if (enSitio(vecino)) {
                const b = particulas[vecino.ocupa];
                ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
            }
        }
    }
    ctx.stroke();
    const c = color(THEME.bond); c.setAlpha(110);
    stroke(c); strokeWeight(1.3);
    const dMax = 2 * P_R * 1.3;
    ctx.beginPath();
    for (let i = 0; i < P_N; i++) {
        const a = particulas[i];
        if (a.st !== 'liquid') continue;
        for (let j = i + 1; j < P_N; j++) {
            const b = particulas[j];
            if (b.st !== 'liquid') continue;
            if (abs(a.x - b.x) < dMax && abs(a.y - b.y) < dMax && dist(a.x, a.y, b.x, b.y) < dMax) {
                ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
            }
        }
    }
    ctx.stroke();
}

// ═══════════════════════════════════════════════════════════════════
//  GRÁFICA TEMPERATURA–TIEMPO
// ═══════════════════════════════════════════════════════════════════
let historial = [];             // muestras { t, T, tramo, signo }
const MUESTRA_DT = 0.1;         // min entre muestras
const MAX_MUESTRAS = 2400;

function registrarMuestra() {
    const ult = historial[historial.length - 1];
    if (ult && tiempo - ult.t < MUESTRA_DT) return;
    historial.push({ t: tiempo, T: estado.T, tramo: estado.tramo, signo: Math.sign(potencia) });
    if (historial.length > MAX_MUESTRAS) historial = historial.filter((_, i) => i % 2 === 0);
}

// Eje de tiempo que crece a saltos para que la gráfica no "baile".
function ejeTiempoMax() {
    const tUlt = historial.length ? historial[historial.length - 1].t : 0;
    const saltos = [20, 40, 60, 80, 100, 150, 200, 300, 400, 600, 800, 1200];
    return saltos.find(s => s >= tUlt * 1.08) || Math.ceil(tUlt * 1.1 / 100) * 100;
}

// Agrupa las muestras en tramos seguidos del mismo estado (y mismo sentido en las mesetas).
function tramosHistorial() {
    const tramos = [];
    historial.forEach((m, i) => {
        const meseta = m.tramo === 'fusion' || m.tramo === 'vaporizacion' || m.tramo === 'sublimacion';
        const clave = meseta ? m.tramo + m.signo : m.tramo;
        const ult = tramos[tramos.length - 1];
        if (ult && ult.clave === clave) { ult.fin = m; ult.iFin = i; }
        else tramos.push({ clave, tramo: m.tramo, signo: m.signo, ini: m, fin: m, iIni: i, iFin: i, meseta });
    });
    return tramos;
}

function colorTramo(tramo) {
    return { solido: THEME.solid, liquido: THEME.liquid, gas: THEME.gas,
             fusion: THEME.change, vaporizacion: THEME.change, sublimacion: THEME.change }[tramo];
}

function nombreMeseta(tr) {
    if (tr.tramo === 'sublimacion') {
        return i18n.t(tr.signo > 0 ? 'SUBLIMACIÓN' : tr.signo < 0 ? 'SUBLIMACIÓN INVERSA' : 'SÓLIDO + GAS');
    }
    if (tr.tramo === 'fusion') {
        return i18n.t(tr.signo > 0 ? 'FUSIÓN' : tr.signo < 0 ? 'SOLIDIFICACIÓN' : 'SÓLIDO + LÍQUIDO');
    }
    return i18n.t(tr.signo > 0 ? 'VAPORIZACIÓN' : tr.signo < 0 ? 'CONDENSACIÓN' : 'LÍQUIDO + GAS');
}

// Paso "redondo" para las marcas de una escala de amplitud dada.
function escalaPaso(rango) {
    const pasos = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
    return pasos.find(p => rango / p <= 8) || 1000;
}

// Temperatura redondeada con signo menos tipográfico.
function fmtT(t) {
    if (Math.abs(t - CERO_ABS) < 0.005) return '−' + i18n.num(273.15, 2);
    const r = Math.round(t);
    return (r < 0 ? '−' : '') + Math.abs(r);
}


// Partir un texto en líneas mide cada palabra (textWidth) y se repetía en
// cada fotograma con el mismo texto: se guarda el resultado por texto, ancho y
// fuente. (partirLineas y partirRico son de js/escena-comun.js.)
function memorizarPartir(f, clave, estiloNormal) {
    const cache = new Map();
    return function (a, w) {
        const k = clave(a) + '|' + w + '|' + drawingContext.font;
        let r = cache.get(k);
        if (r && estiloNormal) textStyle(NORMAL);   // como al terminar la función original
        if (!r) { if (cache.size > 300) cache.clear(); r = f(a, w); cache.set(k, r); }
        return r;
    };
}
partirLineas = memorizarPartir(partirLineas, (t) => t);
partirRico = memorizarPartir(partirRico, (t) => JSON.stringify(t), true);

// ── Capas estáticas en caché ─────────────────────────────────────
// Lo que no se mueve (paneles de texto, gráfica parada, placa…) se dibuja una
// vez y se guarda una copia de ese rectángulo del lienzo; mientras no cambie
// su «clave» (contenido, tema, idioma, tamaño, densidad) solo se estampa la
// copia. Solo vale para zonas que, en el momento de dibujarlas, no tienen
// debajo nada que se mueva (se copia lo que haya en el lienzo).
const CAPAS = {};
let capasActivas = true;        // false: dibuja siempre (para comparar en pruebas)
let claveGenFrame = -1, claveGenVal = '';
function claveGeneral() {
    if (claveGenFrame === frameCount) return claveGenVal;   // una vez por fotograma
    claveGenFrame = frameCount;
    return claveGenVal = [pixelDensity(), CV_W, CV_H, currentMode, ESC_MOVIL, ZOOM, i18n.lang, document.body.className,
            THEME.panelBg, THEME.ink, THEME.text, THEME.border, THEME.accent,
            document.fonts && document.fonts.check('600 12px Fredoka')].join('|');
}
// (x, y, w, h) en coordenadas del lienzo, medidos con la transformación actual
// ya resuelta por quien llama. Devuelve true si estampó la copia.
function conCapa(id, clave, x, y, w, h, dibujar) {
    const cv = drawingContext.canvas, pd = pixelDensity();
    const X = Math.max(0, Math.floor(x * pd)), Y = Math.max(0, Math.floor(y * pd));
    const W = Math.min(cv.width - X, Math.ceil(w * pd) + 2), H = Math.min(cv.height - Y, Math.ceil(h * pd) + 2);
    const k = clave + '#' + claveGeneral() + '#' + [X, Y, W, H].join(',');
    const c = CAPAS[id];
    if (capasActivas && c && c.k === k && W > 0 && H > 0) {
        drawingContext.save();
        drawingContext.setTransform(1, 0, 0, 1, 0, 0);
        drawingContext.drawImage(c.cv, X, Y);
        drawingContext.restore();
        return true;
    }
    dibujar();
    // Copiar el rectángulo obliga a terminar de pintar lo que hay en el lienzo: solo se
    // hace cuando la clave lleva 3 fotogramas seguidos igual (si cambia a cada rato,
    // como la gráfica mientras se calienta, cachearla costaría más que dibujarla).
    const e = ESTABLE[id] || (ESTABLE[id] = { k: '', n: 0 });
    if (e.k === k) e.n++; else { e.k = k; e.n = 1; }
    if (e.n >= 3 && W > 0 && H > 0) {
        const copia = c ? c.cv : document.createElement('canvas');
        copia.width = W; copia.height = H;      // (también la vacía)
        copia.getContext('2d').drawImage(cv, X, Y, W, H, 0, 0, W, H);
        CAPAS[id] = { k, cv: copia };
    }
    return false;
}
const ESTABLE = {};

// ═══════════════════════════════════════════════════════════════════
//  TAMAÑO DEL CANVAS Y ACCESIBILIDAD
// ═══════════════════════════════════════════════════════════════════

// Ajusta el canvas al hueco disponible sin deformarlo (proporción 3:2).
// En pantallas estrechas el panel va encima y el canvas ocupa todo el ancho.
function fitCanvas() {
    const cont = document.getElementById('canvas-container');
    const cv = cont.querySelector('canvas');
    if (!cv) return;
    ajustarEscena(cv);
    // Resolución del lienzo: la que se ve en pantalla, ni más ni menos (entre 1 y 2).
    const d = densidadAdecuada(cv);
    if (Math.abs(d - pixelDensity()) > 0.01) { pixelDensity(d); ajustarEscena(cv); }
}
let topeDensidad = 2;           // baja sola si el ordenador no llega a unos 40 fotogramas por segundo
function densidadAdecuada(cv) {
    const visto = cv.getBoundingClientRect().width / CV_W * displayDensity();
    return constrain(Math.ceil(visto * 4) / 4, 1, topeDensidad);
}
// Cada 3 s: si van menos de 40 fps, se baja la resolución un escalón (hasta 1)
let fpsMarca = { t: 0, f: 0 };
function vigilarRendimiento() {
    const ahora = performance.now();
    if (!fpsMarca.t) { fpsMarca = { t: ahora, f: frameCount }; return; }
    if (ahora - fpsMarca.t < 3000) return;
    if (ahora - fpsMarca.t > 4500) { fpsMarca = { t: ahora, f: frameCount }; return; }   // pestaña oculta o lienzo fuera de la vista: no cuenta
    const fps = (frameCount - fpsMarca.f) * 1000 / (ahora - fpsMarca.t);
    fpsMarca = { t: ahora, f: frameCount };
    if (document.hidden || fps >= 40 || pixelDensity() <= 1) return;
    topeDensidad = Math.max(1, pixelDensity() - 0.25);
    fitCanvas();
}

function windowResized() {
    if (currentMode === 'fases') {
        const antes = ESC_MOVIL;
        calcularFases();
        if (ESC_MOVIL !== antes) { resizeCanvas(CV_W, CV_H); colocarParticulas(situacion().fases[0]); embY = null; }
    } else if (currentMode === 'curva' && calcularEscena()) {
        resizeCanvas(CV_W, CV_H);
        LENS = LENS_CURVA;
        colocarParticulas(estado.fs === 1 ? 'solid' : estado.fl === 1 ? 'liquid' : estado.fg === 1 ? 'gas' : 'solid');
        asignarEstados(estado);
    }
    fitCanvas();
}

// anunciar() (mensajes para lectores de pantalla) está en js/escena-comun.js.


// ═══════════════════════════════════════════════════════════════════
//  MODOS
// ═══════════════════════════════════════════════════════════════════
function setMode(mode) {
    if (typeof cerrarZoom === 'function') cerrarZoom();   // la gráfica ampliada vuelve a su sitio
    currentMode = mode;
    document.body.classList.remove('mode-curva', 'mode-fases');
    document.body.classList.add('mode-' + mode);
    ['curva', 'fases'].forEach(m => {
        const btn = document.getElementById('mode-' + m);
        btn.classList.toggle('active', m === mode);
        btn.setAttribute('aria-selected', String(m === mode));
    });
    cursor(ARROW);
    // El grupo de pausa y el enlace pasan a la fila de contexto del modo activo
    const antes = document.getElementById(mode === 'fases' ? 'btn-leer' : 'btn-reiniciar');
    for (const id of ['transporte', 'btn-enlace']) antes.parentNode.insertBefore(document.getElementById(id), antes);

    // Cada modo tiene su lienzo y su ventana de partículas
    if (mode === 'fases') {
        calcularFases();
        embY = null;
        entrarFases();
    } else {
        calcularEscena();
        LENS = LENS_CURVA;
        trozosVivos = null;
        colocarParticulas(estado.fs === 1 ? 'solid' : estado.fl === 1 ? 'liquid' : estado.fg === 1 ? 'gas' : 'solid');
        asignarEstados(estado);
    }
    // resizeCanvas vuelve a dibujar al momento: las partículas ya deben
    // corresponder al modo nuevo (si no, draw() falla y el lienzo queda vacío)
    resizeCanvas(CV_W, CV_H);
    if (typeof pintarRetos === 'function') pintarRetos();
    fitCanvas();
    // En el diagrama se arrastra el punto: en la pantalla grande el lienzo no
    // desplaza la página; en el móvil sí (touchStarted lo bloquea solo en el diagrama)
    document.querySelector('#canvas-container canvas').style.touchAction = mode === 'fases' && !ESC_MOVIL ? 'none' : '';
}


// ═══════════════════════════════════════════════════════════════════
//  TEMAS
//  Los colores comunes (estados, tarjetas, papel, partículas…) y el
//  selector de temas están en js/escena-comun.js. Aquí solo van los de los
//  objetos propios de esta simulación: termómetro, vaso y placa.
// ═══════════════════════════════════════════════════════════════════
const TEMA_PROPIO = {
    pizarra: {
        thermoGlass: '#b5d3ec', thermoTube: '#0b2236', thermoTick: '#b5d3ec', thermoFill: '#ff5d73',
        jarWall: '#e6f4ff', jarLid: '#2d6996', jarShine: 'rgba(255,255,255,0.35)', jarInside: '#0e2a44',
        plateBody: '#071a2b', plateTop: '#2d6996', plateText: '#eef7ff',
    },
    dia: {
        thermoGlass: '#3f5f7a', thermoTube: '#ffffff', thermoTick: '#5d5280', thermoFill: '#e53950',
        jarWall: '#13304a', jarLid: '#bfe3f7', jarShine: 'rgba(255,255,255,0.8)', jarInside: '#dbe8f3',
        plateBody: '#13304a', plateTop: '#6f8ba3', plateText: '#f7fbff',
    },
    marca: {
        thermoGlass: '#cbd5e1', thermoTube: '#ffffff', thermoTick: '#64748b', thermoFill: '#dc2626',
        jarWall: '#475569', jarLid: '#cbd5e1', jarShine: 'rgba(255,255,255,0.7)',
        plateBody: '#334155', plateTop: '#64748b', plateText: '#f8fafc',
    },
    contraste: {
        thermoGlass: '#ffffff', thermoTube: '#000000', thermoTick: '#ffffff', thermoFill: '#ff3333',
        jarWall: '#ffffff', jarLid: '#333333', jarShine: 'rgba(255,255,255,0.5)',
        plateBody: '#222222', plateTop: '#888888', plateText: '#ffffff',
    },
};
function updateTheme() { actualizarTema(TEMA_PROPIO); }
