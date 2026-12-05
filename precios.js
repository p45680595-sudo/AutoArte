/*
  Precios fijos en USD; el valor en CUP se ajusta con la tasa del día.

  - Los precios que están escritos en las páginas (en CUP) son los precios base,
    válidos para la tasa "tasa_base" de tasa.json.
  - USD (fijo)  = precio base en CUP / tasa_base
  - CUP (hoy)   = precio base en CUP * (usd_cup / tasa_base), redondeado a 10 CUP
  - usd_cup se actualiza solo desde GitHub Actions con la tasa de elTOQUE.

  Si tasa.json no tiene una tasa válida, la página queda tal como está escrita.
*/
(function () {
  'use strict';

  var REDONDEO = 10; // los CUP se redondean a múltiplos de 10

  function aNumero(texto) {
    var t = String(texto).replace(/\s/g, '');
    if (!/^\d[\d,]*$/.test(t)) return null;
    return parseInt(t.replace(/,/g, ''), 10);
  }

  function miles(n) {
    return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  }

  function formatoUsd(usd) {
    return usd.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + ' USD';
  }

  function aCup(base, factor) {
    return Math.round(base * factor / REDONDEO) * REDONDEO;
  }

  function etiquetaUsd(usd) {
    var el = document.createElement('small');
    el.className = 'usd';
    el.textContent = formatoUsd(usd);
    return el;
  }

  function precios(tasa, base) {
    var factor = tasa / base;

    document.querySelectorAll('table').forEach(function (tabla) {
      var columnas = [];
      tabla.querySelectorAll('thead th').forEach(function (th, i) {
        if (/\(CUP\)/i.test(th.textContent)) {
          columnas.push({ i: i, nombre: th.textContent.replace(/\(CUP\)/i, '').trim(), cup: 0, base: 0 });
        }
      });
      if (!columnas.length) return;

      tabla.querySelectorAll('tbody tr').forEach(function (fila) {
        columnas.forEach(function (col) {
          var celda = fila.children[col.i];
          if (!celda || celda.querySelector('.usd')) return;
          var precioBase = aNumero(celda.textContent);
          if (precioBase === null) return;
          var cup = aCup(precioBase, factor);
          celda.firstChild.nodeValue = miles(cup);
          celda.appendChild(etiquetaUsd(precioBase / base));
          col.cup += cup;
          col.base += precioBase;
        });
      });

      // Totales de esta tabla: suma de lo que se ve en cada columna
      document.querySelectorAll('.totales span').forEach(function (span) {
        if (span.querySelector('.usd')) return;
        var m = span.textContent.match(/^(.*?):\s*[\d,]+\s*CUP\s*$/);
        if (!m) return;
        var etiqueta = m[1].trim().toLowerCase();
        var col = columnas.filter(function (c) {
          return c.nombre.toLowerCase().indexOf(etiqueta) === 0;
        })[0];
        if (!col || !col.base) return;
        span.firstChild.nodeValue = m[1] + ': ' + miles(col.cup) + ' CUP';
        span.appendChild(etiquetaUsd(col.base / base));
      });
    });
  }

  function nota(datos, tasa) {
    var pie = document.querySelector('footer');
    if (!pie || pie.querySelector('.nota-tasa')) return;
    var p = document.createElement('p');
    p.className = 'nota-tasa';
    var texto = 'Precios fijos en USD; el valor en CUP se ajusta con la tasa de referencia de elTOQUE · 1 USD = ' +
      tasa.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' CUP';
    var fecha = datos.actualizado ? new Date(datos.actualizado) : null;
    if (fecha && !isNaN(fecha.getTime())) {
      texto += ' · actualizada ' + fecha.toLocaleString('es', {
        timeZone: 'America/Havana',
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    }
    p.textContent = texto + '.';
    pie.appendChild(p);
  }

  function valido(n) {
    return typeof n === 'number' && isFinite(n) && n > 0;
  }

  fetch('tasa.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (datos) {
      if (!datos || !valido(datos.usd_cup) || !valido(datos.tasa_base)) return;
      precios(datos.usd_cup, datos.tasa_base);
      nota(datos, datos.usd_cup);
    })
    .catch(function () { /* sin tasa: la página queda igual */ });
})();
