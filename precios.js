/*
  AutoArte: conserva los importes originales en USD y calcula su equivalente
  en CUP con la tasa USD/CUP publicada en tasa.json por GitHub Actions.
  El respaldo local (980 CUP/USD) permite ver las columnas al abrir HTML
  directamente en Windows; la tasa en línea reemplaza ese respaldo al cargar.
*/
(function () {
  'use strict';

  var TASA_RESPALDO = 980;
  var REDONDEO_CUP = 10;
  var tasaActual = TASA_RESPALDO;

  function numero(texto) {
    var limpio = String(texto).replace(/\s/g, '').replace(/,/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(limpio)) return null;
    var n = Number(limpio);
    return Number.isFinite(n) ? n : null;
  }

  function formato(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  // Los totales originales usan a veces puntos como separadores de miles
  // (por ejemplo 1.128.5); normaliza solo ese formato de total.
  function numeroTotal(texto) {
    var limpio = String(texto).replace(/\s/g, '').replace(/,/g, '');
    if ((limpio.match(/\./g) || []).length > 1) {
      var partes = limpio.split('.');
      limpio = partes.slice(0, -1).join('') + '.' + partes[partes.length - 1];
    }
    var n = Number(limpio);
    return Number.isFinite(n) ? n : null;
  }

  function aCUP(usd, tasa) {
    return Math.round((usd * tasa) / REDONDEO_CUP) * REDONDEO_CUP;
  }

  function celdaCUP(usd, tasa) {
    var td = document.createElement('td');
    td.className = 'columna-cup';
    if (usd === null) {
      td.textContent = '—';
    } else {
      td.textContent = formato(aCUP(usd, tasa));
      td.setAttribute('data-usd', String(usd));
    }
    return td;
  }

  function prepararTabla(tabla, tasa) {
    var encabezados = Array.prototype.slice.call(tabla.querySelectorAll('thead th'));
    if (!encabezados.length || tabla.dataset.cupPreparado === 'si') return;

    var indicesUsd = [];
    encabezados.forEach(function (th, i) {
      if (/\(USD\)/i.test(th.textContent) || /Importe\s*\(USD\)/i.test(th.textContent)) {
        indicesUsd.push(i);
      }
    });
    if (!indicesUsd.length) return;

    var filaHead = tabla.querySelector('thead tr');
    var esMateriales = /Importe\s*\(USD\)/i.test(encabezados[indicesUsd[0]].textContent);
    var nuevosTitulos = esMateriales
      ? ['Importe (CUP)']
      : ['Sintético (CUP)', 'Monocapa (CUP)', 'Bicapa (CUP)'];

    nuevosTitulos.forEach(function (titulo) {
      var th = document.createElement('th');
      th.textContent = titulo;
      th.className = 'columna-cup';
      filaHead.appendChild(th);
    });

    Array.prototype.forEach.call(tabla.querySelectorAll('tbody tr'), function (fila) {
      indicesUsd.forEach(function (indice) {
        var celdaUsd = fila.children[indice];
        var valor = celdaUsd ? numero(celdaUsd.textContent) : null;
        fila.appendChild(celdaCUP(valor, tasa));
      });
    });
    tabla.dataset.cupPreparado = 'si';
  }

  function actualizarTotales(tasa) {
    document.querySelectorAll('.totales').forEach(function (contenedor) {
      var spans = Array.prototype.slice.call(contenedor.querySelectorAll('span'));
      spans.forEach(function (span) {
        if (span.dataset.cupTotal === 'si') return;
        var m = span.textContent.match(/^\s*(Sintético|Monocapa|Bicapa)\s*:\s*([\d,.]+)\s*USD\s*$/i);
        if (!m) return;
        var usd = numeroTotal(m[2]);
        if (usd === null) return;
        var nuevo = document.createElement('span');
        nuevo.className = 'total-cup';
        nuevo.textContent = m[1] + ': ' + formato(aCUP(usd, tasa)) + ' CUP';
        nuevo.dataset.cupTotal = 'si';
        contenedor.appendChild(nuevo);
      });
    });
  }

  function notaTasa(tasa, datosEnLinea) {
    var pie = document.querySelector('footer');
    if (!pie) return;
    var anterior = pie.querySelector('.nota-tasa');
    if (anterior) anterior.remove();
    var p = document.createElement('p');
    p.className = 'nota-tasa';
    p.textContent = 'Conversión de referencia: 1 USD = ' + formato(tasa) + ' CUP' +
      (datosEnLinea ? ' · tasa consultada desde elTOQUE.' :
      ' · valor de respaldo para vista local; al publicar se consultará la tasa automática de elTOQUE.') ;
    pie.appendChild(p);
  }

  function renderizar(tasa, enLinea) {
    tasaActual = tasa;
    document.querySelectorAll('table').forEach(function (tabla) {
      prepararTabla(tabla, tasa);
      // Recalcular columnas ya creadas si se recibió una tasa en línea.
      if (tabla.dataset.cupPreparado === 'si') {
        var indicesUsd = [];
        Array.prototype.forEach.call(tabla.querySelectorAll('thead th'), function (th, i) {
          if (/\(USD\)/i.test(th.textContent) || /Importe\s*\(USD\)/i.test(th.textContent)) indicesUsd.push(i);
        });
        Array.prototype.forEach.call(tabla.querySelectorAll('tbody tr'), function (fila) {
          indicesUsd.forEach(function (indice, j) {
            var origen = fila.children[indice];
            var destino = fila.children[fila.children.length - indicesUsd.length + j];
            if (!origen || !destino) return;
            var usd = numero(origen.textContent);
            destino.textContent = usd === null ? '—' : formato(aCUP(usd, tasa));
            destino.className = 'columna-cup';
          });
        });
      }
    });
    actualizarTotales(tasa);
    notaTasa(tasa, enLinea);
  }

  // Render inmediato: las columnas CUP aparecen incluso con file:// sin fetch.
  renderizar(TASA_RESPALDO, false);

  // En GitHub Pages / servidor local, la tasa automática sustituye el respaldo.
  fetch('tasa.json?v=' + Date.now(), { cache: 'no-store' })
    .then(function (respuesta) {
      if (!respuesta.ok) throw new Error('No se pudo leer tasa.json');
      return respuesta.json();
    })
    .then(function (datos) {
      var tasa = Number(datos && datos.usd_cup);
      if (!Number.isFinite(tasa) || tasa <= 0) return;
      renderizar(tasa, true);
    })
    .catch(function () {
      // file:// bloquea fetch en algunos navegadores; el respaldo sigue visible.
    });
})();
