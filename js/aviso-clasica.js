// Aviso discreto de la versión anterior (clasica/): se puede cerrar y no vuelve a salir.
// Juanra (2026-12-02): la versión clásica convive con la nueva hasta el 1 de marzo de 2027
// solo en Cambios de estado, Densidad y Espectros; GoatCounter mide sus visitas aparte.
(function () {
    function iniciar() {
        var a = document.getElementById('aviso-clasica'); if (!a) return;
        var clave = 'sim-' + (a.getAttribute('data-sim') || '') + '-aviso-clasica', visto = false;
        try { visto = localStorage.getItem(clave) === '1'; } catch (e) { /* nada */ }
        // El enlace a la versión anterior conserva el idioma y los parámetros de la dirección
        var enlace = a.querySelector('a'); if (enlace && location.search) enlace.href = 'clasica/' + location.search;
        a.hidden = visto;
        document.getElementById('aviso-cerrar').addEventListener('click', function () {
            a.hidden = true;
            try { localStorage.setItem(clave, '1'); } catch (e) { /* nada */ }
            window.dispatchEvent(new Event('resize'));
        });
        if (!visto) setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
