// Aviso discreto en la versión clásica: enlace para volver a la versión renovada (../).
// Juanra (2026-12-03): la clásica convive con la nueva hasta el 1 de marzo de 2027 solo en
// Cambios de estado, Densidad y Espectros; desde la clásica se debe poder volver a la nueva.
// - Conserva el idioma y los parámetros de la dirección (?lang=…, estado inicial…).
// - Se puede cerrar, pero solo durante esta visita (vuelve a salir la próxima vez).
// - Cuenta los clics en GoatCounter como evento «volver-a-nueva/<sim>».
// Atributos: data-sim (nombre de la escena), data-contenedor (selector, por defecto
// main.simulation-panel) y data-abajo (distancia al borde inferior, por defecto 12px).
(function () {
  var cfg = document.currentScript.dataset;
  var sim = cfg.sim || 'escena';
  var TEXTOS = {
    es: ['Versión anterior, disponible hasta el 1 de marzo de 2027', 'Volver a la versión renovada', 'Cerrar el aviso'],
    en: ['Previous version, available until 1 March 2027', 'Back to the redesigned version', 'Close the notice'],
    ca: ['Versió anterior, disponible fins a l’1 de març de 2027', 'Torna a la versió renovada', 'Tanca l’avís'],
    eu: ['Aurreko bertsioa, 2027ko martxoaren 1era arte', 'Itzuli bertsio berritura', 'Itxi oharra'],
    gl: ['Versión anterior, dispoñible ata o 1 de marzo de 2027', 'Volver á versión renovada', 'Pechar o aviso']
  };
  var lang = new URLSearchParams(location.search).get('lang');
  var t = TEXTOS[lang] || TEXTOS.es;
  var clave = 'sim-' + sim + '-aviso-nueva-cerrado';

  var css =
    '.sc-aviso-nueva{position:absolute;z-index:41;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;' +
    'max-width:calc(100% - 24px);padding:3px 4px 3px 14px;border-radius:999px;background:rgba(15,23,42,.88);' +
    'border:1.5px solid rgba(125,211,252,.55);color:#e2e8f0;font:500 15px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;' +
    'box-shadow:0 2px 10px rgba(0,0,0,.3);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);white-space:nowrap}' +
    '.sc-aviso-nueva .sc-av-txt{color:#cbd5e1}' +
    '.sc-aviso-nueva a{color:#7dd3fc;font-weight:700;text-decoration:underline;text-underline-offset:2px}' +
    '.sc-aviso-nueva a:hover{color:#bae6fd}' +
    '.sc-aviso-nueva a:focus-visible,.sc-aviso-nueva button:focus-visible{outline:2px solid #fde047;outline-offset:2px;border-radius:4px}' +
    '.sc-aviso-nueva button{flex:none;width:26px;height:26px;min-width:0;padding:0;margin:0;border:0;border-radius:50%;' +
    'background:rgba(148,163,184,.18);color:#e2e8f0;font:600 13px/1 system-ui,sans-serif;cursor:pointer}' +
    '.sc-aviso-nueva button:hover{background:rgba(148,163,184,.35)}' +
    '@media (max-width:760px){.sc-aviso-nueva{position:static;transform:none;margin:8px auto 4px;width:fit-content;font-size:13px;gap:6px;padding:2px 3px 2px 10px}' +
    '.sc-aviso-nueva .sc-av-txt{display:none}.sc-aviso-nueva button{width:24px;height:24px}}';

  // Registra el clic en GoatCounter y después navega (máximo 700 ms de espera)
  function contarYSalir(url) {
    var hecho = false;
    function ir() { if (!hecho) { hecho = true; location.href = url; } }
    setTimeout(ir, 700);
    function contar() {
      try {
        window.goatcounter.count({ path: 'volver-a-nueva/' + sim, title: 'Clásica → nueva: ' + sim, event: true });
      } catch (e) { /* nada */ }
      setTimeout(ir, 150);
    }
    if (window.goatcounter && window.goatcounter.count) { contar(); return; }
    var gc = document.createElement('script');
    gc.async = true;
    gc.src = 'https://gc.zgo.at/count.js';
    gc.dataset.goatcounter = 'https://jrgrijota.goatcounter.com/count';
    gc.dataset.goatcounterSettings = '{"no_onload": true, "allow_frame": true}';
    gc.onload = contar;
    gc.onerror = ir;
    document.head.appendChild(gc);
  }

  function iniciar() {
    try { if (sessionStorage.getItem(clave) === '1') return; } catch (e) { /* nada */ }
    var cont = document.querySelector(cfg.contenedor || 'main.simulation-panel') || document.body;
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    if (cont !== document.body && getComputedStyle(cont).position === 'static') cont.style.position = 'relative';

    var caja = document.createElement('div');
    caja.className = 'sc-aviso-nueva';
    caja.setAttribute('role', 'note');
    caja.style.bottom = cfg.abajo || '12px';
    if (cont === document.body) caja.style.position = 'fixed';

    var txt = document.createElement('span');
    txt.className = 'sc-av-txt';
    txt.textContent = t[0] + ' ·';
    var a = document.createElement('a');
    a.href = '../' + location.search + location.hash;
    a.textContent = t[1] + ' →';
    a.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
      e.preventDefault();
      contarYSalir(a.href);
    });
    var cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.textContent = '✕';
    cerrar.title = t[2];
    cerrar.setAttribute('aria-label', t[2]);
    cerrar.addEventListener('click', function () {
      caja.remove();
      try { sessionStorage.setItem(clave, '1'); } catch (e) { /* nada */ }
    });
    caja.appendChild(txt);
    caja.appendChild(a);
    caja.appendChild(cerrar);
    // En el móvil va justo debajo de la zona de simulación (en el flujo), sin tapar el sello
    var movil = window.matchMedia('(max-width:760px)');
    function colocar() {
      if (movil.matches && cont !== document.body) {
        caja.style.order = getComputedStyle(cont).order;   // mismo orden que la zona (rejilla del móvil)
        cont.parentNode.insertBefore(caja, cont.nextSibling);
      } else { caja.style.order = ''; cont.appendChild(caja); }
    }
    colocar();
    if (movil.addEventListener) movil.addEventListener('change', colocar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
