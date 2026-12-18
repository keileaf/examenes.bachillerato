/* Página del alumno: acceso con código, datos, reglas y examen con candados de seguridad. */
(function () {
  'use strict';
  const { inciso: verInciso, llamar, Reloj, esc, formato, bloqueCodigo, renderMate, latex, leerNumero, leerConjunto, avisar, cargando, formatoTiempo } = window.Comun;
  const $ = (id) => document.getElementById(id);
  const CLAVE_SESION = 'examenSeguro.sesion';
  const CLAVE_RESP = 'examenSeguro.respuestas.';

  const E = {
    codigo: '', token: '', info: null, datos: null, situacion: '',
    examen: null, grupos: [], items: [], respuestas: {}, limite: 0,
    advertencias: 0, max: 3, requierePin: false, bloqueado: false,
    grupoActual: 0, activo: false, terminado: false, enviando: false,
    sucio: false, guardando: false, enInfraccion: false, ultimaInfraccion: 0, ultimasLeves: {}
  };

  // ───────────── Navegación entre pantallas ─────────────
  function mostrar(id) {
    ['p-codigo', 'p-datos', 'p-reglas', 'p-examen', 'p-fin', 'p-prueba'].forEach((p) => { $(p).hidden = p !== id; });
    document.body.classList.toggle('en-examen', id === 'p-examen');
    window.scrollTo(0, 0);
  }
  function mensaje(id, texto, tipo) { $(id).innerHTML = texto ? '<div class="mensaje ' + (tipo || 'error') + '">' + esc(texto) + '</div>' : ''; }

  function leerSesion() { try { return JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null'); } catch (e) { return null; } }
  function guardarSesion() { try { localStorage.setItem(CLAVE_SESION, JSON.stringify({ codigo: E.codigo, token: E.token })); } catch (e) { /* */ } }
  function respaldoLocal() { try { localStorage.setItem(CLAVE_RESP + E.codigo, JSON.stringify(E.respuestas)); } catch (e) { /* */ } }
  function leerRespaldo(codigo) { try { return JSON.parse(localStorage.getItem(CLAVE_RESP + codigo) || '{}') || {}; } catch (e) { return {}; } }
  function borrarSesion() { try { localStorage.removeItem(CLAVE_SESION); localStorage.removeItem(CLAVE_RESP + E.codigo); } catch (e) { /* */ } }

  // ───────────── 1. Código ─────────────
  $('in-codigo').addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });
  $('form-codigo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const codigo = $('in-codigo').value.trim().toUpperCase();
    if (codigo.length < 4) { mensaje('msg-codigo', 'Escribe tu código completo.'); return; }
    const btn = $('btn-codigo');
    cargando(btn, true, 'Verificando…');
    mensaje('msg-codigo', '');
    try {
      const ses = leerSesion();
      const token = ses && ses.codigo === codigo ? ses.token : '';
      const r = await llamar('validarCodigo', { codigo, token });
      E.codigo = codigo; E.token = token; E.info = r.examen; E.situacion = r.situacion;
      if (r.situacion === 'NUEVO') {
        $('datos-examen-titulo').textContent = [r.examen.titulo, r.examen.nivel, r.examen.grupo ? 'Grupo ' + r.examen.grupo : ''].filter(Boolean).join(' · ');
        $('datos-admision').hidden = !r.examen.esAdmision;
        $('datos-correo').hidden = !!r.examen.esAdmision || r.examen.pideCorreo === false;
        mostrar('p-datos');
        setTimeout(() => $('in-nombre').focus(), 50);
      } else {
        prepararReglas(r.alumno);
        mostrar('p-reglas');
      }
    } catch (err) {
      mensaje('msg-codigo', err.message);
    } finally { cargando(btn, false); }
  });

  // ───────────── 2. Datos ─────────────
  $('btn-datos-atras').addEventListener('click', () => mostrar('p-codigo'));
  $('in-promedio').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/[^0-9.,]/g, ''); });
  // La confirmación del correo se escribe a mano (no se pega), para detectar errores de dedo
  $('in-correo2').addEventListener('paste', (e) => e.preventDefault());
  // Botón «@» para quien no encuentra la arroba en el teclado: la escribe donde está el cursor
  document.querySelectorAll('[data-arroba]').forEach((b) => b.addEventListener('click', () => {
    const c = $(b.dataset.arroba);
    const ini = c.selectionStart == null ? c.value.length : c.selectionStart, fin = c.selectionEnd == null ? ini : c.selectionEnd;
    c.value = c.value.slice(0, ini) + '@' + c.value.slice(fin);
    c.focus();
    try { c.setSelectionRange(ini + 1, ini + 1); } catch (e) { /* type=email no siempre deja mover el cursor */ }
    c.classList.remove('error');
  }));
  const correoValido = (c) => /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(c) && c.indexOf('..') < 0;
  $('form-datos').addEventListener('submit', (e) => {
    e.preventDefault();
    const campos = { nombre: $('in-nombre'), apellidos: $('in-apellidos'), escuela: $('in-escuela'), promedio: $('in-promedio'), correo: $('in-correo'), correo2: $('in-correo2') };
    Object.values(campos).forEach((c) => c.classList.remove('error'));
    const d = {};
    for (const k in campos) d[k] = campos[k].value.replace(/\s+/g, ' ').trim();
    const faltan = [];
    if (d.nombre.length < 2) faltan.push('nombre');
    if (d.apellidos.length < 2) faltan.push('apellidos');
    if (E.info.esAdmision) {
      if (d.escuela.length < 2) faltan.push('escuela');
      const prom = Number(d.promedio.replace(',', '.'));
      if (!d.promedio || !isFinite(prom) || prom < 5 || prom > 10) faltan.push('promedio');
      delete d.correo; delete d.correo2;
    } else if (E.info.pideCorreo === false) {
      delete d.escuela; delete d.promedio; delete d.correo; delete d.correo2;
    } else {
      delete d.escuela; delete d.promedio;
      d.correo = d.correo.replace(/\s+/g, '').toLowerCase(); d.correo2 = d.correo2.replace(/\s+/g, '').toLowerCase();
      if (!correoValido(d.correo)) faltan.push('correo');
      else if (d.correo !== d.correo2) faltan.push('correo2');
    }
    if (faltan.length) {
      faltan.forEach((k) => campos[k].classList.add('error'));
      campos[faltan[0]].focus();
      const solo = faltan.length === 1 ? faltan[0] : '';
      mensaje('msg-datos', solo === 'promedio' ? 'Escribe tu promedio aproximado entre 5.0 y 10.0.'
        : solo === 'correo' && d.nombre && d.apellidos ? 'Revisa tu correo: debe ser como nombre@gmail.com.'
        : solo === 'correo2' ? 'Los dos correos no coinciden. Escríbelos otra vez con cuidado.'
        : 'Todos los campos son obligatorios.');
      return;
    }
    delete d.correo2;
    mensaje('msg-datos', '');
    E.datos = d;
    prepararReglas({ nombre: d.nombre });
    mostrar('p-reglas');
  });

  // ───────────── 3. Reglas ─────────────
  function prepararReglas(alumno) {
    const ex = E.info;
    const reanudar = E.situacion === 'REANUDAR';
    $('reglas-titulo').textContent = reanudar ? 'Continuar examen' : 'Antes de empezar';
    $('reglas-sub').textContent = (alumno && alumno.nombre ? alumno.nombre + ', ' : '') +
      (reanudar ? 'tu examen sigue en curso y tus respuestas están guardadas. El reloj no se detuvo.' : 'lee con atención las reglas del examen.');
    $('reglas-ficha').innerHTML = fichaExamen(ex);
    $('reglas-pastillas').innerHTML = [
      '📘 ' + esc(ex.titulo), '📝 ' + ex.totalPreguntas + ' preguntas', '⚠ ' + ex.maxAdvertencias + ' advertencias máximo'
    ].map((t) => '<span class="pastilla">' + t + '</span>').join('');
    const libre = ex.seguridad === 'LIBRE';
    const reglas = libre ? [
      ['💻', 'En este examen <b>sí puedes usar otros programas</b> de la computadora (por ejemplo, <b>Visual Studio Code</b>) y copiar y pegar tu código.', true],
      ['🚫', 'No uses internet, chats ni inteligencia artificial, salvo que tu profesor lo indique.', false],
      ['⏱', 'Tienes <b>' + ex.duracionMin + ' minutos</b>. Al terminar el tiempo, el examen se envía automáticamente con lo que hayas contestado.', false],
      ['✓', 'Tus respuestas se guardan solas mientras contestas. Regresa a esta pestaña para seguir contestando.', false]
    ] : [
      ['⛶', 'El examen se presenta en <b>pantalla completa</b>. No salgas de ella.', false],
      ['⇆', 'No cambies de pestaña ni de ventana, ni abras otros programas. Cada salida se registra con la hora y el aplicador la ve en ese momento.', true],
      ['!', 'Cada salida es una <b>advertencia</b>' + (ex.requierePin ? ' y el examen se bloquea hasta que el aplicador lo desbloquee' : '') + '. Al llegar a <b>' + ex.maxAdvertencias + '</b>, tu examen se envía solo.', true],
      ['⏱', 'Tienes <b>' + ex.duracionMin + ' minutos</b>. Al terminar el tiempo, el examen se envía automáticamente con lo que hayas contestado.', false],
      ['✎', 'Haz tus procedimientos en la hoja que te dieron. No se permite calculadora ni celular.', false],
      ['✓', 'Tus respuestas se guardan solas mientras contestas.', false]
    ];
    $('lista-reglas').innerHTML = reglas.map((r) => '<li class="' + (r[2] ? 'fuerte' : '') + '"><span class="ico">' + r[0] + '</span><span>' + r[1] + '</span></li>').join('');
    $('reglas-instrucciones').innerHTML = ex.instrucciones ? '<div class="mensaje info">' + esc(ex.instrucciones) + '</div>' : '';
    $('chk-reglas').checked = false;
    $('btn-comenzar').disabled = true;
    $('btn-comenzar').textContent = libre ? (reanudar ? 'Continuar examen' : 'Comenzar examen') : (reanudar ? 'Continuar en pantalla completa' : 'Comenzar en pantalla completa');
    $('reglas-pastillas').innerHTML += libre ? '<span class="pastilla">🔓 Sin candados: puedes usar otros programas</span>' : '';
    mensaje('msg-reglas', '');
  }
  function fechaLarga(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '';
    const [a, m, d] = iso.split('-').map(Number);
    return new Date(a, m - 1, d).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  /** Ficha con los datos del examen que capturó el docente. */
  function fichaExamen(ex) {
    const d = ex.datos || {};
    const filas = [
      ['Materia', d.materia], ['Docente', d.docente], ['Periodo', d.periodo], ['Semestre', d.semestre],
      ['Fecha de aplicación', fechaLarga(d.fecha_aplicacion)], ['Grupo', ex.grupo],
      ['Valor del examen', d.valor_porcentaje !== '' && d.valor_porcentaje != null ? d.valor_porcentaje + '% de la calificación' : ''],
      ['Duración', d.duracion_min ? d.duracion_min + ' minutos' : '']
    ].filter((f) => f[1]);
    return filas.length ? '<dl class="ficha-examen">' + filas.map((f) => '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>').join('') + '</dl>' : '';
  }

  $('chk-reglas').addEventListener('change', (e) => { $('btn-comenzar').disabled = !e.target.checked; });

  $('btn-comenzar').addEventListener('click', async () => {
    const btn = $('btn-comenzar');
    if (!E.info || E.info.seguridad !== 'LIBRE') await entrarPantallaCompleta(); // debe ocurrir dentro del clic
    cargando(btn, true, 'Preparando tu examen…');
    try {
      const datos = Object.assign({ codigo: E.codigo, token: E.token, navegador: navigator.userAgent }, E.datos || {});
      const r = await llamar('iniciar', datos, { reintentos: 2 });
      if (r.enviado) { terminar('ADVERTENCIAS'); return; }
      E.token = r.token;
      guardarSesion();
      arrancarExamen(r);
    } catch (err) {
      salirPantallaCompleta();
      mensaje('msg-reglas', err.message);
      cargando(btn, false);
    }
  });

  // ───────────── 4. Examen ─────────────
  function arrancarExamen(r) {
    E.examen = r.examen; E.grupos = r.grupos; E.limite = r.limite;
    E.advertencias = r.advertencias; E.max = r.examen.maxAdvertencias; E.requierePin = r.examen.requierePin;
    // Respuestas: lo del servidor + respaldo local (por si se perdió conexión)
    E.respuestas = Object.assign({}, r.respuestas || {}, leerRespaldo(E.codigo));
    E.items = [];
    E.grupos.forEach((g, gi) => g.items.forEach((it) => { it.n = E.items.length + 1; it.g = gi; E.items.push(it); }));
    $('ex-titulo').textContent = E.examen.titulo;
    const dx = E.examen.datos || {};
    const totalPts = E.items.reduce((s, it) => s + Number(it.puntos || 0), 0);
    $('ex-datos').textContent = [dx.materia, dx.periodo, dx.semestre ? 'Semestre ' + dx.semestre : '', dx.docente,
      dx.valor_porcentaje !== '' && dx.valor_porcentaje != null ? 'Vale ' + dx.valor_porcentaje + '%' : '', totalPts + ' puntos'].filter(Boolean).join(' · ');
    $('ex-alumno').textContent = r.alumno.nombre + ' ' + r.alumno.apellidos + ' · Código ' + E.codigo;
    marcaDeAgua(r.alumno.nombre + ' ' + r.alumno.apellidos + ' · ' + E.codigo);
    construirNavegador();
    irAGrupo(0);
    pintarAdvertencias();
    mostrar('p-examen');
    E.activo = true;
    E.seguridad = r.seguridad === 'LIBRE' ? 'LIBRE' : 'COMPLETA';
    pintarAdvertencias();
    if (E.seguridad === 'COMPLETA') activarGuardias();
    iniciarReloj();
    iniciarAutoguardado();
    if (E.seguridad === 'COMPLETA') {
      if (window.screen && window.screen.isExtended) leve('PANTALLA_EXTENDIDA', 'El equipo tiene más de una pantalla conectada.');
      if (r.bloqueado) { E.enInfraccion = true; mostrarBloqueo('Tu examen está bloqueado.'); }
      else if (!enPantallaCompleta() && soportaPantallaCompleta()) { E.enInfraccion = true; mostrarBloqueo('Activa la pantalla completa para continuar.', true); }
    }
    E.sucio = Object.keys(r.respuestas || {}).length !== Object.keys(E.respuestas).length;
    if (E.situacion === 'REANUDAR' && !r.bloqueado && r.advertencias > 0) {
      avisar('Recargar o cerrar la página cuenta como advertencia (' + r.advertencias + ' de ' + E.max + ').', 'peligro', 7000);
    }
  }

  function marcaDeAgua(texto) {
    const t = esc(texto);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="220"><text x="20" y="130" transform="rotate(-20 210 110)" font-family="Arial" font-size="18" font-weight="700" fill="#1f2a44">' + t + '</text></svg>';
    $('marca-agua').style.backgroundImage = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")';
  }

  function construirNavegador() {
    let html = '';
    let seccion = null;
    E.grupos.forEach((g) => {
      if (g.seccion !== seccion) {
        if (seccion !== null) html += '</div>';
        seccion = g.seccion;
        html += '<h3>' + esc(g.seccion.split('.')[0] ? 'Sección ' + g.seccion.split('.')[0] : g.seccion) + '</h3><div class="chips">';
      }
      g.items.forEach((it) => { html += '<button class="chip" data-n="' + it.n + '" title="Pregunta ' + it.n + '">' + it.n + '</button>'; });
    });
    html += '</div><div class="progreso"><span id="nav-prog"></span><div class="barra-prog"><i id="nav-barra"></i></div></div>';
    html += '<button class="btn ok bloque" style="margin-top:14px" id="btn-nav-enviar">Revisar y enviar</button>';
    $('ex-nav').innerHTML = html;
    $('ex-nav').querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
      const it = E.items[Number(b.dataset.n) - 1];
      irAGrupo(it.g, it.id);
    }));
    $('btn-nav-enviar').addEventListener('click', abrirEnviar);
    actualizarProgreso();
  }

  function contestada(id) { return !esVacia(E.respuestas[id]); }
  /** Las respuestas de completar, relacionar y crucigrama son JSON: cuentan si tienen algo escrito. */
  function esVacia(v) {
    const t = String(v == null ? '' : v).trim();
    if (!t) return true;
    if (t.charAt(0) === '[' || t.charAt(0) === '{') {
      try { const o = JSON.parse(t); return !Object.keys(o).some((k) => String(o[k] == null ? '' : o[k]).replace(/,/g, '').trim()); } catch (e) { return false; }
    }
    return false;
  }
  function leerValor(id, porDefecto) {
    try { const o = JSON.parse(E.respuestas[id]); return o && typeof o === 'object' ? o : porDefecto; } catch (e) { return porDefecto; }
  }

  function actualizarProgreso() {
    const total = E.items.length;
    const hechas = E.items.filter((it) => contestada(it.id)).length;
    const prog = $('nav-prog');
    if (prog) prog.textContent = hechas + ' de ' + total + ' contestadas';
    const barra = $('nav-barra');
    if (barra) barra.style.width = (total ? (hechas / total) * 100 : 0) + '%';
    $('ex-nav').querySelectorAll('.chip').forEach((b) => {
      const it = E.items[Number(b.dataset.n) - 1];
      b.classList.toggle('contestada', contestada(it.id));
      b.classList.toggle('actual', it.g === E.grupoActual);
    });
  }

  function irAGrupo(gi, idPregunta) {
    E.grupoActual = Math.max(0, Math.min(E.grupos.length - 1, gi));
    const g = E.grupos[E.grupoActual];
    let html = '<div class="seccion">' + esc(g.seccion) + '</div>' +
      '<div class="grupo">' + esc(g.grupo) + '</div>' +
      '<div class="valor">Valor: ' + g.puntos + ' punto' + (g.puntos === 1 ? '' : 's') + '</div>';
    g.items.forEach((it) => { html += htmlPregunta(it); });
    const hoja = $('ex-hoja');
    hoja.innerHTML = html;
    renderMate(hoja);
    conectarPregunta(hoja);
    $('btn-anterior').disabled = E.grupoActual === 0;
    const ultimo = E.grupoActual === E.grupos.length - 1;
    $('btn-siguiente').textContent = ultimo ? 'Revisar y enviar' : 'Siguiente →';
    $('btn-siguiente').classList.toggle('ok', ultimo);
    $('ex-donde').textContent = 'Parte ' + (E.grupoActual + 1) + ' de ' + E.grupos.length;
    actualizarProgreso();
    if (idPregunta) {
      const el = hoja.querySelector('[data-id="' + CSS.escape(idPregunta) + '"]');
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
    } else window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('btn-anterior').addEventListener('click', () => irAGrupo(E.grupoActual - 1));
  $('btn-siguiente').addEventListener('click', () => {
    if (E.grupoActual === E.grupos.length - 1) abrirEnviar(); else irAGrupo(E.grupoActual + 1);
  });

  function htmlPregunta(it) {
    const valor = E.respuestas[it.id] == null ? '' : String(E.respuestas[it.id]);
    let cuerpo = '';
    const etiqueta = verInciso(it.inciso) ? esc(verInciso(it.inciso)) + ' ' : '';
    if (it.tipo === 'opcion') {
      cuerpo = '<div class="opciones" role="radiogroup">' + it.opciones.map((o, i) => {
        const sel = valor === o.id;
        return '<label class="opcion' + (sel ? ' sel' : '') + '"><input type="radio" name="op-' + esc(it.id) + '" value="' + esc(o.id) + '"' + (sel ? ' checked' : '') + '>' +
          '<span class="letra">' + String.fromCharCode(97 + i) + '</span><span>' + formato(o.texto) + '</span></label>';
      }).join('') + '</div>';
    } else if (it.tipo === 'completar') {
      cuerpo = htmlCompletar(it);
    } else if (it.tipo === 'relacionar') {
      cuerpo = htmlRelacionar(it);
    } else if (it.tipo === 'crucigrama') {
      cuerpo = htmlCrucigrama(it);
    } else if (it.tipo === 'clasificar') {
      cuerpo = htmlClasificar(it);
    } else if (it.tipo === 'lista') {
      cuerpo = htmlLista(it);
    } else if (it.tipo === 'ordenar') {
      cuerpo = htmlOrdenar(it);
    } else if (it.tipo === 'pseint') {
      cuerpo = htmlEditor(it, valor, 'pseint');
    } else if (it.tipo === 'codigo') {
      cuerpo = htmlEditor(it, valor, it.lenguaje || '');
    } else if (it.tipo === 'abierta') {
      cuerpo = '<textarea class="entrada" data-resp maxlength="2000" spellcheck="false" autocomplete="off" placeholder="Escribe tu respuesta…">' + esc(valor) + '</textarea>';
    } else {
      const ph = it.tipo === 'conjunto' ? 'Ej. -2, 0, 5' : 'Tu resultado';
      cuerpo = '<div class="resp-corta"><input class="entrada" data-resp maxlength="120" spellcheck="false" autocomplete="one-time-code" name="r-' + Math.random().toString(36).slice(2, 8) + '" autocorrect="off" autocapitalize="off" placeholder="' + ph + '" value="' + esc(valor) + '">' +
        '<div class="vista" data-vista></div></div>';
    }
    const ayudaTipo = { completar: it.modo === 'banco' ? 'Arrastra cada palabra a su espacio (o tócala para ponerla en el siguiente espacio vacío). Toca una palabra colocada para regresarla.' : 'Escribe la palabra que falta en cada espacio.',
      relacionar: 'Elige, para cada elemento de la izquierda, la letra que le corresponde de la derecha.', crucigrama: 'Escribe una letra por casilla. Toca una pista para ir a su palabra.' }[it.tipo];
    return '<div class="pregunta' + (!esVacia(valor) ? ' contestada' : '') + '" data-id="' + esc(it.id) + '" data-tipo="' + esc(it.tipo) + '">' +
      '<div class="enc"><span class="num">' + it.n + '</span><div class="texto">' + etiqueta + (it.enunciado ? formato(it.enunciado) : '') + '</div>' +
      '<span class="pts">' + it.puntos + ' pt' + (it.puntos === 1 ? '' : 's') + '</span></div>' +
      (it.imagen ? '<img class="figura" src="' + esc(it.imagen) + '" alt="Figura de la pregunta ' + it.n + '" draggable="false">' : '') +
      cuerpo + (it.ayuda ? '<div class="ayuda">' + esc(it.ayuda) + '</div>' : (ayudaTipo ? '<div class="ayuda">' + ayudaTipo + '</div>' : '')) + '</div>';
  }

  // ───────────── Completar espacios ─────────────
  function htmlCompletar(it) {
    const dadas = leerValor(it.id, []);
    const banco = it.modo === 'banco';
    let h = (it.estricto ? '<div class="nota-estricto">✍ En este ejercicio <b>sí cuentan los acentos</b>: escribe cada palabra con su ortografía correcta.</div>' : '') +
      '<div class="completar">' + it.partes.map((p) => {
      if (p.t != null) return '<span class="cp-texto">' + esc(p.t).replace(/\n/g, '<br>') + '</span>';
      const v = dadas[p.h] || '';
      if (!banco) return '<input class="hueco" data-h="' + p.h + '" value="' + esc(v) + '" maxlength="80" autocomplete="one-time-code" name="r-' + Math.random().toString(36).slice(2, 8) + '" spellcheck="false" aria-label="Espacio ' + (p.h + 1) + '" style="width:' + Math.max(7, Math.min(22, v.length + 3)) + 'ch">';
      return '<span class="hueco-drop' + (v ? ' lleno' : '') + '" data-h="' + p.h + '" tabindex="0" role="button" aria-label="Espacio ' + (p.h + 1) + '">' + (v ? esc(v) : '&nbsp;') + '</span>';
    }).join('') + '</div>';
    if (banco) {
      const usadas = {};
      Object.values(dadas).forEach((w) => { if (w) usadas[w] = (usadas[w] || 0) + 1; });
      h += '<div class="banco" aria-label="Banco de palabras">' + it.banco.map((w, i) => {
        const usada = usadas[w] > 0;
        if (usada) usadas[w]--;
        return '<button type="button" class="palabra' + (usada ? ' usada' : '') + '" draggable="true" data-w="' + i + '"' + (usada ? ' disabled' : '') + '>' + esc(w) + '</button>';
      }).join('') + '</div>';
      // Con muchas palabras, el banco va a la derecha y se queda visible al bajar (pantallas anchas)
      if (it.banco.length >= 8) h = '<div class="cp-lado">' + h.replace('<div class="banco"', '<div class="banco banco-lado" data-tit="Banco de palabras"') + '</div>';
    }
    return h;
  }

  function conectarCompletar(caja, it) {
    const id = it.id;
    const total = it.huecos;
    const leer = () => { const a = leerValor(id, []); while (a.length < total) a.push(''); return a; };
    const guardarYPintar = (a) => {
      responder(id, a.some((x) => x) ? JSON.stringify(a) : '', caja);
      if (it.modo === 'banco') {
        const nueva = document.createElement('div');
        nueva.innerHTML = htmlCompletar(it);
        caja.querySelector('.completar').replaceWith(nueva.querySelector('.completar'));
        caja.querySelector('.banco').replaceWith(nueva.querySelector('.banco'));
        renderMate(caja.querySelector('.completar'));
        conectarCompletar(caja, it);
      }
    };
    if (it.modo !== 'banco') {
      caja.querySelectorAll('input.hueco').forEach((inp) => inp.addEventListener('input', () => {
        const a = leer();
        a[Number(inp.dataset.h)] = inp.value;
        inp.style.width = Math.max(7, Math.min(22, inp.value.length + 3)) + 'ch';
        responder(id, a.some((x) => x.trim()) ? JSON.stringify(a) : '', caja);
      }));
      return;
    }
    let activo = caja.dataset.activo != null ? Number(caja.dataset.activo) : -1;
    const colocar = (palabra, h) => {
      const a = leer();
      if (h < 0) h = a.findIndex((x) => !x);
      if (h < 0) { avisar('Todos los espacios están llenos. Toca uno para vaciarlo.', '', 3000); return; }
      a[h] = palabra;
      delete caja.dataset.activo;
      guardarYPintar(a);
    };
    caja.querySelectorAll('.palabra').forEach((b) => {
      b.addEventListener('click', () => colocar(it.banco[Number(b.dataset.w)], activo));
      b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', b.dataset.w); e.dataTransfer.effectAllowed = 'move'; });
    });
    caja.querySelectorAll('.hueco-drop').forEach((hz) => {
      const h = Number(hz.dataset.h);
      hz.addEventListener('click', () => {
        const a = leer();
        if (a[h]) { a[h] = ''; caja.dataset.activo = h; guardarYPintar(a); return; }
        caja.dataset.activo = h; activo = h;
        caja.querySelectorAll('.hueco-drop').forEach((x) => x.classList.toggle('activo', x === hz));
      });
      hz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hz.click(); } });
      hz.addEventListener('dragover', (e) => { e.preventDefault(); hz.classList.add('sobre'); });
      hz.addEventListener('dragleave', () => hz.classList.remove('sobre'));
      hz.addEventListener('drop', (e) => {
        e.preventDefault();
        const w = Number(e.dataTransfer.getData('text/plain'));
        if (!isNaN(w) && it.banco[w] != null) colocar(it.banco[w], h);
      });
    });
    if (activo >= 0) { const x = caja.querySelector('.hueco-drop[data-h="' + activo + '"]'); if (x) x.classList.add('activo'); }
  }

  // ───────────── Relacionar columnas ─────────────
  function htmlRelacionar(it) {
    const dadas = leerValor(it.id, {});
    const letras = it.derecha.map((d) => d.id);
    return '<div class="relacionar"><div class="rel-col"><div class="rel-tit">Columna A</div>' + it.izquierda.map((x) =>
      '<div class="rel-item"><select class="entrada rel-sel" data-rel="' + x.i + '" aria-label="Letra para ' + esc(x.texto) + '"><option value="">—</option>' +
      letras.map((l) => '<option value="' + l + '"' + (dadas[x.i] === l ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
      '<span class="rel-num">' + (x.i + 1) + '.</span><span class="rel-texto">' + esc(x.texto) + '</span></div>').join('') + '</div>' +
      '<div class="rel-col"><div class="rel-tit">Columna B</div>' + it.derecha.map((d) =>
        '<div class="rel-item der"><span class="rel-letra">' + d.id + '</span><span class="rel-texto">' + esc(d.texto) + '</span></div>').join('') + '</div></div>';
  }
  function conectarRelacionar(caja, it) {
    caja.querySelectorAll('.rel-sel').forEach((sel) => sel.addEventListener('change', () => {
      const a = leerValor(it.id, {});
      if (sel.value) a[sel.dataset.rel] = sel.value; else delete a[sel.dataset.rel];
      responder(it.id, Object.keys(a).length ? JSON.stringify(a) : '', caja);
    }));
  }

  // ───────────── Editor de código (PSeInt, HTML y CSS, JavaScript, Processing, Python) ─────────────
  const PALETAS = {
    pseint: {
      ins: [
        ['Algoritmo', 'Algoritmo mi_algoritmo\n    ¦\nFinAlgoritmo', 'Inicio y fin del algoritmo'],
        ['Definir', 'Definir ¦ Como Real', 'Declarar variables (Entero, Real, Caracter, Logico)'],
        ['Escribir', 'Escribir "¦"', 'Mostrar un mensaje o un valor'],
        ['Leer', 'Leer ¦', 'Pedir un dato al usuario'],
        ['Asignar  <-', ' <- ¦', 'Guardar un valor: suma <- a + b'],
        ['Si-Entonces', 'Si ¦ Entonces\n    \nSiNo\n    \nFinSi', 'Decisión con SiNo y FinSi'],
        ['Si (sin SiNo)', 'Si ¦ Entonces\n    \nFinSi', 'Decisión simple'],
        ['Mientras', 'Mientras ¦ Hacer\n    \nFinMientras', 'Repite mientras se cumpla'],
        ['Repetir', 'Repetir\n    ¦\nHasta Que ', 'Repite hasta que se cumpla'],
        ['Para', 'Para i <- 1 Hasta ¦ Hacer\n    \nFinPara', 'Repite un número de veces'],
        ['Según', 'Segun ¦ Hacer\n    1:\n        \n    De Otro Modo:\n        \nFinSegun', 'Varias opciones']
      ],
      ops: [['RC( )', 'RC(¦)', 'Raíz cuadrada'], ['^', ' ^ ¦', 'Potencia'], ['MOD', ' MOD ¦', 'Residuo'], ['=', ' = ¦'], ['<>', ' <> ¦', 'Diferente'],
        ['<=', ' <= ¦'], ['>=', ' >= ¦'], ['Y', ' Y ¦'], ['O', ' O ¦'], ['NO', 'NO ¦'], ['" "', '"¦"', 'Texto']],
      opsTit: 'Operadores y funciones', inicial: 'Algoritmo mi_algoritmo\n    \nFinAlgoritmo', corre: true
    },
    html: {
      ins: [
        ['Página HTML', '<!DOCTYPE html>\n<html>\n<head>\n    <meta charset="UTF-8">\n    <title>¦</title>\n    <style>\n        \n    </style>\n</head>\n<body>\n    \n</body>\n</html>', 'Estructura completa con <style>'],
        ['Título <h1>', '<h1>¦</h1>'], ['Párrafo <p>', '<p>¦</p>'], ['Enlace <a>', '<a href="¦"></a>'], ['Imagen <img>', '<img src="¦" alt="">'],
        ['Lista <ul>', '<ul>\n    <li>¦</li>\n    <li></li>\n</ul>'], ['Tabla', '<table>\n    <tr>\n        <th>¦</th>\n        <th></th>\n    </tr>\n    <tr>\n        <td></td>\n        <td></td>\n    </tr>\n</table>'],
        ['<div>', '<div class="¦">\n    \n</div>'], ['Botón', '<button>¦</button>'], ['Formulario', '<form>\n    <label>¦</label>\n    <input type="text">\n    <button>Enviar</button>\n</form>'],
        ['<script>', '<script>\n    ¦\n</script>']
      ],
      ops: [['Regla CSS', '¦ {\n    \n}'], ['color', 'color: ¦;'], ['fondo', 'background-color: ¦;'], ['letra', 'font-size: ¦px;'], ['fuente', 'font-family: ¦;'],
        ['margin', 'margin: ¦px;'], ['padding', 'padding: ¦px;'], ['borde', 'border: 1px solid ¦;'], ['centrar', 'text-align: center;¦'], ['flex', 'display: flex;\ngap: ¦px;'],
        [':hover', '¦:hover {\n    \n}'], ['.clase', '.¦ {\n    \n}'], ['#id', '#¦ {\n    \n}']],
      opsTit: 'CSS', inicial: '', corre: true
    },
    javascript: {
      ins: [
        ['let', 'let ¦ = ;'], ['const', 'const ¦ = ;'], ['console.log', 'console.log(¦);', 'Mostrar en la consola'], ['prompt', 'let dato = prompt("¦");', 'Pedir un texto'],
        ['prompt número', 'let n = Number(prompt("¦"));', 'Pedir un número'], ['if / else', 'if (¦) {\n    \n} else {\n    \n}'], ['for', 'for (let i = 0; i < ¦; i++) {\n    \n}'],
        ['while', 'while (¦) {\n    \n}'], ['function', 'function ¦() {\n    \n}'], ['arreglo', 'let lista = [¦];'], ['alert', 'alert(¦);']
      ],
      ops: [['===', ' === ¦'], ['!==', ' !== ¦'], ['&&', ' && ¦'], ['||', ' || ¦'], ['%', ' % ¦'], ['**', ' ** ¦'], ['++', '++¦'],
        ['Math.sqrt', 'Math.sqrt(¦)'], ['Math.round', 'Math.round(¦)'], ['Math.random', 'Math.random()¦'], ['.length', '.length¦'], ['` ${} `', '`¦ ${}`']],
      opsTit: 'Operadores y funciones', inicial: '', corre: true
    },
    processing: {
      ins: [
        ['void setup()', 'void setup() {\n    size(400, 400);\n    ¦\n}', 'Se ejecuta una vez al inicio'],
        ['void draw()', 'void draw() {\n    background(255);\n    ¦\n}', 'Se repite muchas veces por segundo'],
        ['size', 'size(¦400, 400);', 'Tamaño de la ventana'], ['background', 'background(¦);', 'Color de fondo'],
        ['if', 'if (¦) {\n    \n}'], ['if / else', 'if (¦) {\n    \n} else {\n    \n}'], ['else if', ' else if (¦) {\n    \n}'],
        ['for', 'for (int i = 0; i < ¦; i++) {\n    \n}'], ['while', 'while (¦) {\n    \n}'],
        ['int', 'int ¦ = 0;'], ['float', 'float ¦ = 0;'], ['boolean', 'boolean ¦ = false;'], ['String', 'String ¦ = "";'], ['color', 'color ¦ = color(255, 0, 0);'],
        ['arreglo', 'int[] ¦ = new int[10];'], ['función', 'void ¦() {\n    \n}'],
        ['mousePressed()', 'void mousePressed() {\n    ¦\n}', 'Se ejecuta al hacer clic'], ['keyPressed()', 'void keyPressed() {\n    ¦\n}', 'Se ejecuta al presionar una tecla'],
        ['println', 'println(¦);', 'Muestra un texto en la consola']
      ],
      ops: [['ellipse', 'ellipse(¦, , 50, 50);'], ['circle', 'circle(¦, , 50);'], ['rect', 'rect(¦, , 50, 50);'], ['line', 'line(¦, , , );'], ['point', 'point(¦, );'],
        ['triangle', 'triangle(¦, , , , , );'], ['arc', 'arc(¦, , 80, 80, 0, PI);'], ['text', 'text("¦", 20, 20);'], ['textSize', 'textSize(¦);'],
        ['fill', 'fill(¦);'], ['stroke', 'stroke(¦);'], ['noFill', 'noFill();¦'], ['noStroke', 'noStroke();¦'], ['strokeWeight', 'strokeWeight(¦);'],
        ['random', 'random(¦)'], ['map', 'map(¦, 0, width, 0, 255)'], ['dist', 'dist(¦, , , )'], ['mouseX', 'mouseX¦'], ['mouseY', 'mouseY¦'],
        ['width', 'width¦'], ['height', 'height¦'], ['frameCount', 'frameCount¦'], ['key', 'key¦'], ['keyCode', 'keyCode¦'],
        ['translate', 'translate(¦, );'], ['rotate', 'rotate(¦);'], ['pushMatrix', 'pushMatrix();\n¦\npopMatrix();']],
      opsTit: 'Figuras, color y variables',
      extra: { tit: 'ControlP5 (interfaz)', items: [
        ['import + ControlP5', 'import controlP5.*;\nControlP5 cp5;\n¦', 'Va hasta arriba del programa'],
        ['new ControlP5', 'cp5 = new ControlP5(this);¦', 'Dentro de setup()'],
        ['addButton', 'cp5.addButton("¦")\n    .setPosition(20, 20)\n    .setSize(100, 30);'],
        ['addSlider', 'cp5.addSlider("¦")\n    .setPosition(20, 60)\n    .setSize(200, 20)\n    .setRange(0, 255)\n    .setValue(128);'],
        ['addToggle', 'cp5.addToggle("¦")\n    .setPosition(20, 100)\n    .setSize(50, 20);'],
        ['addTextfield', 'cp5.addTextfield("¦")\n    .setPosition(20, 150)\n    .setSize(200, 30)\n    .setAutoClear(false);'],
        ['addKnob', 'cp5.addKnob("¦")\n    .setPosition(20, 200)\n    .setRadius(40)\n    .setRange(0, 100);'],
        ['addTextlabel', 'cp5.addTextlabel("¦")\n    .setText("Hola")\n    .setPosition(20, 20);'],
        ['addRadioButton', 'cp5.addRadioButton("¦")\n    .setPosition(20, 20)\n    .setSize(20, 20)\n    .addItem("uno", 1)\n    .addItem("dos", 2);'],
        ['addScrollableList', 'cp5.addScrollableList("¦")\n    .setPosition(20, 20)\n    .setSize(150, 120)\n    .addItem("Opción 1", 0)\n    .addItem("Opción 2", 1);'],
        ['controlEvent()', 'void controlEvent(ControlEvent e) {\n    if (e.isFrom("¦")) {\n        \n    }\n}', 'Se ejecuta al usar cualquier control'],
        ['getValue()', 'cp5.getController("¦").getValue()'],
        ['getText()', 'cp5.get(Textfield.class, "¦").getText()'],
        ['setColor…', '.setColorBackground(color(¦0, 0, 100))\n    .setColorForeground(color(0, 150, 255))\n    .setColorActive(color(0, 200, 255))']
      ] },
      inicial: '', corre: true
    },
    python: {
      ins: [
        ['print', 'print(¦)'], ['input', 'dato = input("¦")'], ['input número', 'n = float(input("¦"))'], ['if / else', 'if ¦:\n    \nelse:\n    '], ['elif', 'elif ¦:\n    '],
        ['for range', 'for i in range(¦):\n    '], ['while', 'while ¦:\n    '], ['def', 'def ¦():\n    '], ['lista', 'lista = [¦]'], ['import math', 'import math\n¦']
      ],
      ops: [['==', ' == ¦'], ['!=', ' != ¦'], ['and', ' and ¦'], ['or', ' or ¦'], ['not', 'not ¦'], ['%', ' % ¦'], ['**', ' ** ¦'], ['//', ' // ¦'],
        ['math.sqrt', 'math.sqrt(¦)'], ['len', 'len(¦)'], ['int()', 'int(¦)'], ['f" "', 'f"¦ {}"']],
      opsTit: 'Operadores y funciones', inicial: '', corre: false
    }
  };
  const NOMBRE_LENG = { pseint: 'PSeInt', html: 'HTML y CSS', javascript: 'JavaScript', processing: 'Processing', python: 'Python' };
  const ABRE_BLOQUE = {
    pseint: /^\s*(algoritmo|proceso|si|sino|mientras|para|repetir|segun|subproceso|funcion|de\s+otro\s+modo)\b|\b(entonces|hacer)\s*$|:\s*$/i,
    python: /:\s*$/,
    html: /\{\s*$|<(?!\/|!|br|img|input|meta|link|hr)[a-z][\w-]*[^>]*>\s*$/i
  };

  function htmlEditor(it, valor, lang) {
    const pal = PALETAS[lang];
    const codigo = valor !== '' ? valor : (it.plantilla || (pal ? pal.inicial : ''));
    const btn = (b, cls) => '<button type="button" class="' + cls + '" data-ins="' + esc(b[1]) + '"' + (b[2] ? ' title="' + esc(b[2]) + '"' : '') + '>' + esc(b[0]) + '</button>';
    const corre = pal && pal.corre;
    const ayuda = lang === 'pseint'
      ? 'Escribe tu algoritmo (o usa los botones de la derecha) y pruébalo con ▶ Ejecutar las veces que quieras.' + (it.casos ? ' Al calificar se ejecuta con ' + it.casos + ' prueba' + (it.casos === 1 ? '' : 's') + ' con datos distintos.' : '')
      : lang === 'html' ? 'Escribe tu página (HTML con su &lt;style&gt;) y presiona ▶ Ejecutar para verla abajo.'
        : lang === 'processing' ? 'Escribe tu programa de Processing (puedes usar ControlP5) y presiona ▶ Ejecutar: se dibuja abajo y puedes usar el mouse y el teclado. Lo que escribas con println sale debajo.'
        : lang === 'javascript' ? 'Escribe tu programa y presiona ▶ Ejecutar. Lo que muestres con console.log o alert aparece en la consola; si usa prompt(), ahí mismo escribes el dato.'
          : 'Escribe tu código (la tecla Tab pone sangría).' + (pal ? ' Los botones de la derecha insertan las instrucciones.' : '');
    return '<div class="ps' + (pal ? '' : ' sin-paleta') + '" data-lang="' + esc(lang) + '">' +
      '<div class="ps-izq">' +
      (lang && NOMBRE_LENG[lang] ? '<div class="ps-leng">' + NOMBRE_LENG[lang] + '</div>' : '') +
      '<div class="ps-editor"><div class="ps-gutter" aria-hidden="true"></div><div class="ps-area"><pre class="ps-res" aria-hidden="true"></pre>' +
      '<textarea class="ps-codigo" data-resp maxlength="8000" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" wrap="off" placeholder="Escribe aquí tu código…" aria-label="Tu código">' + esc(codigo) + '</textarea></div></div>' +
      (corre ? (lang === 'html' || lang === 'processing' ? '<div class="ps-consola-cab"><span>' + (lang === 'html' ? 'Vista de tu página' : 'Ventana de tu programa') + '</span><span class="ps-estado"></span></div><div class="ps-vista"><div class="ps-ayuda">Presiona ▶ Ejecutar para ' + (lang === 'html' ? 'ver tu página' : 'ver tu programa funcionando') + ' aquí.</div></div>' +
        '<div class="ps-consola ps-consola-chica" hidden aria-live="polite"></div>'
        : '<div class="ps-consola-cab"><span>Consola</span><span class="ps-estado"></span></div>' +
        '<div class="ps-consola" aria-live="polite"><div class="ps-ayuda">Presiona <b>▶ Ejecutar</b> para probar tu ' + (lang === 'pseint' ? 'algoritmo. Si usa <b>Leer</b>' : 'programa. Si usa <b>prompt()</b>') + ', aquí escribes el dato y presionas Enter.</div></div>') : '') +
      '</div>' +
      (pal ? '<div class="ps-der">' +
        (corre ? '<button type="button" class="btn ps-ejecutar">▶ Ejecutar</button><button type="button" class="btn secundario ps-detener" hidden>■ Detener</button>' : '') +
        (FORMATEA[lang] ? '<button type="button" class="btn secundario ps-formato" title="Acomoda la sangría de todo tu código (como Ctrl+T en Processing)">{ } Acomodar código <kbd>Ctrl+T</kbd></button>' : '') +
        '<div class="ps-tit">Instrucciones</div><div class="ps-paleta">' + pal.ins.map((b) => btn(b, 'ps-ins')).join('') + '</div>' +
        '<div class="ps-tit">' + esc(pal.opsTit) + '</div><div class="ps-ops">' + pal.ops.map((b) => btn(b, 'ps-op')).join('') + '</div>' +
        (pal.extra ? '<div class="ps-tit">' + esc(pal.extra.tit) + '</div><div class="ps-ops ps-extra">' + pal.extra.items.map((b) => btn(b, 'ps-op ps-cp5')).join('') + '</div>' : '') +
        '</div>' : '') +
      '</div><div class="ayuda-tipo">' + ayuda + '</div>';
  }

  /** Evita que un ciclo infinito congele la página: corta los ciclos que tardan más de 3 s. */
  function protegerCiclos(js) {
    return String(js).replace(/\b(for|while)\s*\(((?:[^()]|\([^()]*\))*)\)\s*\{/g, (m) => m + ' if (__lp()) break;')
      .replace(/\bdo\s*\{/g, (m) => m + ' if (__lp()) break;');
  }
  const SHIM_JS = 'const __s=Date.now();const __f=(v)=>{try{return typeof v==="string"?v:(v&&typeof v==="object"?JSON.stringify(v):String(v))}catch(e){return String(v)}};' +
    'const __lp=()=>{if(Date.now()-__s>3000)throw new Error("El programa tardó demasiado: ¿un ciclo que nunca termina?");return false;};';

  // ── Acomodar código (Ctrl+T, como en Processing): rehace la sangría según las llaves { } ──
  const FORMATEA = { processing: 2, javascript: 4, java: 4, c: 4, cpp: 4, csharp: 4 };
  function acomodarCodigo(texto, lang) {
    const unidad = ' '.repeat(FORMATEA[lang] || 4);
    let nivel = 0, enComentario = false;
    return String(texto).replace(/\t/g, '    ').split('\n').map((lineaOrig) => {
      const l = lineaOrig.trim();
      if (!l) return '';
      // Quita textos, caracteres y comentarios para contar solo las llaves de código
      let limpio = '', i = 0;
      while (i < l.length) {
        if (enComentario) { const f = l.indexOf('*/', i); if (f < 0) { i = l.length; } else { enComentario = false; i = f + 2; } continue; }
        const c = l[i];
        if (c === '/' && l[i + 1] === '/') break;
        if (c === '/' && l[i + 1] === '*') { enComentario = true; i += 2; continue; }
        if (c === '"' || c === "'" || c === '`') { const q = c; i++; while (i < l.length && l[i] !== q) i += l[i] === '\\' ? 2 : 1; i++; continue; }
        limpio += c; i++;
      }
      const cierraAlInicio = (limpio.match(/^[}\])]+/) || [''])[0].length;
      const esta = Math.max(0, nivel - cierraAlInicio);
      for (const c of limpio) { if (c === '{' || c === '(' || c === '[') nivel++; else if (c === '}' || c === ')' || c === ']') nivel = Math.max(0, nivel - 1); }
      return unidad.repeat(esta) + l;
    }).join('\n');
  }

  // Chrome a veces rellena un campo de respuesta con un usuario guardado (p. ej. «keileaf»). Si lo detectamos, lo vaciamos.
  setInterval(() => {
    ['.pregunta input:autofill', '.pregunta input:-webkit-autofill'].forEach((sel) => {
      let lista = [];
      try { lista = document.querySelectorAll(sel); } catch (e) { return; }
      lista.forEach((el) => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); });
    });
  }, 700);

  function conectarEditor(caja, it, lang) {
    const ta = caja.querySelector('.ps-codigo'), res = caja.querySelector('.ps-res'), gut = caja.querySelector('.ps-gutter');
    const con = caja.querySelector('.ps-consola'), estado = caja.querySelector('.ps-estado');
    const bEj = caja.querySelector('.ps-ejecutar'), bDet = caja.querySelector('.ps-detener');
    const vista = caja.querySelector('.ps-vista');
    const lengResaltar = lang === 'otro' ? '' : lang;
    let lineaErr = 0;
    const pintar = () => {
      res.innerHTML = Comun.resaltarCodigo(ta.value + '\n', lengResaltar);
      const n = ta.value.split('\n').length;
      let h = '';
      for (let i = 1; i <= n; i++) h += '<span' + (i === lineaErr ? ' class="err"' : '') + '>' + i + '</span>';
      gut.innerHTML = h;
      sincronizar();
    };
    const sincronizar = () => { res.scrollTop = ta.scrollTop; res.scrollLeft = ta.scrollLeft; gut.scrollTop = ta.scrollTop; };
    const cambio = () => { lineaErr = 0; responder(it.id, ta.value, caja); pintar(); };
    ta.addEventListener('scroll', sincronizar);
    ta.addEventListener('input', cambio);
    const poner = (antes, despues, nuevo, cursor) => {
      ta.value = antes + nuevo + despues;
      ta.selectionStart = ta.selectionEnd = cursor;
      cambio();
    };
    const abre = ABRE_BLOQUE[lang] || /[{(\[]\s*$/;
    ta.addEventListener('keydown', (e) => {
      const i = ta.selectionStart, j = ta.selectionEnd, v = ta.value;
      if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (e.shiftKey) {
          const ini = v.lastIndexOf('\n', i - 1) + 1;
          const quitar = (v.slice(ini, ini + 4).match(/^ {1,4}/) || [''])[0].length;
          if (quitar) poner(v.slice(0, ini), v.slice(ini + quitar), '', Math.max(ini, i - quitar));
        } else poner(v.slice(0, i), v.slice(j), '    ', i + 4);
      } else if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        // Sangría automática: igual que la línea actual, y un nivel más al abrir un bloque
        e.preventDefault();
        const ini = v.lastIndexOf('\n', i - 1) + 1;
        const linea = v.slice(ini, i);
        let sang = (linea.match(/^\s*/) || [''])[0];
        if (abre.test(linea.replace(/\/\/.*$/, ''))) sang += '    ';
        poner(v.slice(0, i), v.slice(j), '\n' + sang, i + 1 + sang.length);
      }
    });
    const acomodar = () => {
      if (!FORMATEA[lang]) return;
      const nuevo = acomodarCodigo(ta.value, lang);
      if (nuevo === ta.value) return;
      const lin = ta.value.slice(0, ta.selectionStart).split('\n').length;
      ta.value = nuevo;
      const pos = nuevo.split('\n').slice(0, lin).join('\n').length;
      ta.selectionStart = ta.selectionEnd = pos;
      cambio();
    };
    ta.addEventListener('acomodar', acomodar);
    const bFmt = caja.querySelector('.ps-formato');
    if (bFmt) bFmt.addEventListener('click', () => { ta.focus(); acomodar(); });
    // Código del enunciado → botón para pasarlo al editor (sin copiar y pegar)
    const preg = caja.closest('.pregunta');
    if (preg) preg.querySelectorAll('.enc .texto pre.codigo').forEach((pre) => {
      if (pre.nextElementSibling && pre.nextElementSibling.classList.contains('pasar-editor')) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn secundario pasar-editor';
      b.textContent = '⤵ Pasar este código a mi editor';
      b.addEventListener('click', () => {
        const lineas = pre.querySelectorAll('.ln');
        const codigo = lineas.length ? Array.from(lineas, (x) => x.textContent.replace(/\n$/, '')).join('\n') : pre.textContent.replace(/\n$/, '');
        const actual = ta.value.trim();
        const pal = PALETAS[lang];
        if (!actual || actual === String(it.plantilla || '').trim() || (pal && actual === String(pal.inicial || '').trim())) {
          ta.value = codigo; ta.selectionStart = ta.selectionEnd = 0;
        } else {
          const i = ta.selectionEnd, v = ta.value;
          const ins = (i > 0 && v[i - 1] !== '\n' ? '\n' : '') + codigo + '\n';
          ta.value = v.slice(0, i) + ins + v.slice(i);
          ta.selectionStart = ta.selectionEnd = i + ins.length;
        }
        cambio();
        ta.focus();
        caja.scrollIntoView({ behavior: 'smooth', block: 'start' });
        avisar('Listo: el código quedó en tu editor.', 'ok', 3000);
      });
      pre.insertAdjacentElement('afterend', b);
    });
    caja.querySelectorAll('[data-ins]').forEach((b) => b.addEventListener('click', () => {
      const i = ta.selectionStart, j = ta.selectionEnd, v = ta.value;
      const ini = v.lastIndexOf('\n', i - 1) + 1;
      const sang = (v.slice(ini, i).match(/^\s*/) || [''])[0];
      let t = b.dataset.ins.replace(/\n/g, '\n' + sang);
      const k = t.indexOf('¦');
      t = t.replace('¦', '');
      ta.focus();
      poner(v.slice(0, i), v.slice(j), t, i + (k >= 0 ? k : t.length));
    }));
    pintar();
    if (!bEj) return;

    // ── Consola compartida ──
    let lineaAct = null, detener = null;
    const escribirTexto = (t, clase, destino) => {
      const c = destino || con;
      const partes = String(t).split('\n');
      partes.forEach((parte, k) => {
        if (k === partes.length - 1 && k > 0 && parte === '') return;
        if (k > 0 || !lineaAct || clase) { lineaAct = document.createElement('div'); lineaAct.className = 'ps-l' + (clase ? ' ' + clase : ''); c.appendChild(lineaAct); }
        lineaAct.appendChild(document.createTextNode(parte));
      });
      if (String(t).endsWith('\n') || clase) lineaAct = null;
      c.scrollTop = c.scrollHeight;
    };
    const marcarError = (linea) => { if (linea > 0) { lineaErr = linea; pintar(); } };
    const terminar = (msg, clase, destino) => {
      if (detener) { const d = detener; detener = null; d(); }
      lineaAct = null;
      if (msg) escribirTexto(msg + '\n', clase, destino);
      if (estado) estado.textContent = '';
      bEj.hidden = false; bDet.hidden = true;
      caja.querySelectorAll('.ps-in').forEach((x) => x.remove());
    };
    const pedirDato = (nombre, seguir) => {
      estado.textContent = 'Esperando un dato…';
      const inp = document.createElement('input');
      inp.className = 'ps-in'; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.setAttribute('aria-label', 'Dato'); inp.placeholder = (nombre ? nombre + ' → ' : '') + 'escribe y presiona Enter';
      if (lineaAct) lineaAct.appendChild(inp);
      else { const fila = document.createElement('div'); fila.className = 'ps-l ps-pide'; fila.appendChild(inp); con.appendChild(fila); }
      con.scrollTop = con.scrollHeight;
      inp.focus();
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const v = inp.value;
        const eco = document.createElement('span'); eco.className = 'ps-eco'; eco.textContent = v;
        inp.replaceWith(eco);
        lineaAct = null;
        estado.textContent = 'Ejecutando…';
        seguir(v);
      });
    };
    const empezar = () => {
      lineaErr = 0; pintar(); lineaAct = null;
      bEj.hidden = true; bDet.hidden = false;
      if (estado) estado.textContent = 'Ejecutando…';
    };
    bDet.addEventListener('click', () => terminar('— Detenido —', 'ps-fin'));

    if (lang === 'pseint') {
      // El intérprete se detiene en cada «Leer» y espera el dato
      let maq = null;
      const avanzar = (dato) => {
        try {
          let r = maq.next(dato);
          while (!r.done) {
            const ev = r.value;
            if (ev.tipo === 'salida') { escribirTexto(ev.texto); r = maq.next(); }
            else if (ev.tipo === 'limpiar') { con.innerHTML = ''; lineaAct = null; r = maq.next(); }
            else { pedirDato(ev.nombre, avanzar); return; }
          }
          terminar('— Fin del algoritmo —', 'ps-fin');
        } catch (e) { marcarError(e.linea); terminar('⚠ ' + e.message, 'ps-err'); }
      };
      bEj.addEventListener('click', () => {
        con.innerHTML = ''; empezar();
        try { maq = PseInt.crearMaquina(PseInt.analizar(ta.value), { limite: 300000 }); } catch (e) { marcarError(e.linea); terminar('⚠ ' + e.message, 'ps-err'); return; }
        detener = () => { maq = null; };
        avanzar(undefined);
      });
    } else if (lang === 'javascript') {
      // Se ejecuta en un Worker (si se cicla, se corta). Para prompt() se vuelve a correr con los datos que ya se dieron.
      const ejecutar = (datos, yaMostrados) => {
        const pre = SHIM_JS + 'const __d=' + JSON.stringify(datos) + ';let __i=0;const __m=(t,x)=>postMessage({t:t,x:x});' +
          'console.log=(...a)=>__m("log",a.map(__f).join(" "));console.info=console.log;console.warn=(...a)=>__m("warn",a.map(__f).join(" "));console.error=(...a)=>__m("err",a.map(__f).join(" "));' +
          'self.alert=(m)=>__m("log",m===undefined?"":__f(m));self.prompt=(m)=>{if(__i<__d.length){const v=__d[__i++];__m("pide",[m===undefined?"":__f(m),v]);return v;}__m("falta",m===undefined?"":__f(m));throw "__FALTA__";};' +
          'self.document={write:(...a)=>__m("log",a.join("")),getElementById:()=>{throw new Error("En JavaScript de consola no hay página: usa console.log")},querySelector:()=>{throw new Error("En JavaScript de consola no hay página: usa console.log")}};\n';
        const cuerpo = 'try{\n' + protegerCiclos(ta.value) + '\n}catch(e){if(e!=="__FALTA__"){let l=0;const m=String(e&&e.stack||"").match(/:(\\d+):\\d+\\)?\\s*(\\n|$)/);if(m)l=Number(m[1])-2;__m("err",[String(e&&e.message||e),l]);}}finally{__m("fin")}';
        const url = URL.createObjectURL(new Blob([pre + cuerpo], { type: 'text/javascript' }));
        const w = new Worker(url);
        let vistos = 0;
        const reloj = setTimeout(() => { w.terminate(); terminar('⚠ El programa tardó demasiado: ¿un ciclo que nunca termina?', 'ps-err'); }, 5000);
        detener = () => { clearTimeout(reloj); w.terminate(); URL.revokeObjectURL(url); };
        const mostrar = (fn) => { vistos++; if (vistos > yaMostrados) fn(); };
        w.onmessage = (e) => {
          const { t, x } = e.data;
          if (t === 'log') mostrar(() => escribirTexto(x + '\n'));
          else if (t === 'warn') mostrar(() => escribirTexto(x + '\n', 'ps-aviso'));
          else if (t === 'err' && Array.isArray(x)) { marcarError(x[1]); terminar('⚠ ' + (x[1] > 0 ? 'Línea ' + x[1] + ': ' : '') + x[0], 'ps-err'); }
          else if (t === 'err') mostrar(() => escribirTexto(x + '\n', 'ps-err'));
          else if (t === 'pide') mostrar(() => { escribirTexto(x[0] + ' '); const s = document.createElement('span'); s.className = 'ps-eco'; s.textContent = x[1]; (lineaAct || con).appendChild(s); lineaAct = null; });
          else if (t === 'falta') {
            const total = vistos;
            if (detener) { detener(); detener = null; }
            escribirTexto(x + ' ');
            pedirDato('', (v) => { datos.push(v); ejecutar(datos, total + 1); });
          } else if (t === 'fin') terminar('— Fin del programa —', 'ps-fin');
        };
        w.onerror = (e) => { e.preventDefault(); const l = (e.lineno || 0) - 2; marcarError(l); terminar('⚠ ' + (l > 0 ? 'Línea ' + l + ': ' : '') + (e.message || 'error').replace(/^Uncaught /, ''), 'ps-err'); };
      };
      bEj.addEventListener('click', () => { con.innerHTML = ''; empezar(); ejecutar([], 0); });
    } else if (lang === 'processing') {
      const chica = caja.querySelector('.ps-consola-chica');
      let marco = null;
      window.addEventListener('message', (e) => {
        if (!marco || e.source !== marco.contentWindow || !e.data || !e.data.__vista) return;
        const { t, x } = e.data;
        if (t === 'tam') { marco.style.height = Math.min(700, Math.round(x[1] * Math.min(1, vista.clientWidth / x[0]))) + 'px'; marco.style.maxWidth = x[0] + 'px'; return; }
        chica.hidden = false;
        if (t === 'err') { marcarError(x[1]); escribirTexto('⚠ ' + (x[1] > 0 ? 'Línea ' + x[1] + ': ' : '') + x[0] + '\n', 'ps-err', chica); bEj.hidden = false; bDet.hidden = true; return; }
        escribirTexto(x + '\n', t === 'aviso' ? 'ps-fin' : '', chica);
      });
      bEj.addEventListener('click', () => {
        chica.innerHTML = ''; chica.hidden = true; lineaErr = 0; pintar();
        const r = Procesa.pagina(ta.value);
        if (r.error) { chica.hidden = false; marcarError(r.linea); escribirTexto('⚠ ' + (r.linea ? 'Línea ' + r.linea + ': ' : '') + r.error + '\n', 'ps-err', chica); return; }
        marco = document.createElement('iframe');
        marco.className = 'ps-marco ps-sketch';
        marco.setAttribute('sandbox', 'allow-scripts');
        marco.setAttribute('title', 'Ventana de tu programa');
        marco.srcdoc = r.html;
        vista.innerHTML = ''; vista.appendChild(marco);
        bEj.hidden = true; bDet.hidden = false;
        detener = () => { if (marco) { marco.remove(); marco = null; } vista.innerHTML = '<div class="ps-ayuda">Programa detenido. Presiona ▶ Ejecutar para volver a correrlo.</div>'; };
        setTimeout(() => { bEj.hidden = false; bDet.hidden = false; }, 300);
      });
      bDet.addEventListener('click', () => { if (detener) { const d = detener; detener = null; d(); } bDet.hidden = true; bEj.hidden = false; });
    } else if (lang === 'html') {
      // Vista de la página en un marco aislado (sin acceso al examen); los enlaces no navegan
      const chica = caja.querySelector('.ps-consola-chica');
      let marco = null;
      window.addEventListener('message', (e) => {
        if (!marco || e.source !== marco.contentWindow || !e.data || !e.data.__vista) return;
        chica.hidden = false;
        escribirTexto(e.data.x + '\n', e.data.t === 'err' ? 'ps-err' : (e.data.t === 'aviso' ? 'ps-fin' : ''), chica);
      });
      bEj.addEventListener('click', () => {
        chica.innerHTML = ''; chica.hidden = true;
        const shim = '<script>' + SHIM_JS + '(function(){const __m=(t,x)=>parent.postMessage({__vista:1,t:t,x:x},"*");' +
          'console.log=(...a)=>__m("log",a.map(__f).join(" "));console.error=(...a)=>__m("err",a.map(__f).join(" "));window.alert=(m)=>__m("log",__f(m));window.prompt=(m)=>{__m("aviso","prompt() no funciona en la vista; usa un <input>.");return "";};' +
          'window.onerror=(msg,s,l)=>{__m("err",String(msg).replace(/^Uncaught (Error: )?/,"")+(l?" (línea "+l+" de la página)":""));return true;};document.addEventListener("click",(e)=>{const a=e.target.closest&&e.target.closest("a[href]");if(a&&!/^#/.test(a.getAttribute("href"))){e.preventDefault();__m("aviso","(Los enlaces no se abren dentro del examen)");}},true);' +
          'document.addEventListener("submit",(e)=>{e.preventDefault();__m("aviso","(El formulario se envió; en el examen no va a ningún lado)");},true);})();<\/script>';
        let pagina = ta.value.replace(/(<script\b(?![^>]*\bsrc=)[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, a, b, c) => a + protegerCiclos(b) + c);
        if (/<head[^>]*>/i.test(pagina)) pagina = pagina.replace(/<head[^>]*>/i, (m) => m + shim);
        else if (/<!doctype[^>]*>/i.test(pagina)) pagina = pagina.replace(/<!doctype[^>]*>/i, (m) => m + shim);
        else pagina = shim + pagina;
        marco = document.createElement('iframe');
        marco.className = 'ps-marco';
        marco.setAttribute('sandbox', 'allow-scripts');
        marco.setAttribute('title', 'Vista de tu página');
        marco.srcdoc = pagina;
        vista.innerHTML = ''; vista.appendChild(marco);
      });
    }
  }

  // ───────────── Clasificar (arrastrar fichas a columnas) ─────────────
  function htmlClasificar(it) {
    const dadas = leerValor(it.id, {});
    const en = (ci) => it.fichas.filter((f) => String(dadas[f.id]) === String(ci));
    const ficha = (f) => '<button type="button" class="palabra arrastrable" draggable="true" data-f="' + f.id + '">' + formato(f.texto) + '</button>';
    const libres = it.fichas.filter((f) => dadas[f.id] == null || dadas[f.id] === '');
    return '<div class="clasificar" style="--cols:' + it.categorias.length + '">' + it.categorias.map((c, ci) =>
      '<div class="cl-col hueco-drop zona-drop" data-cat="' + ci + '" tabindex="0" role="group" aria-label="Columna ' + esc(c) + '"><div class="cl-tit">' + esc(c) + '</div>' +
      '<div class="cl-fichas">' + (en(ci).map(ficha).join('') || '<span class="cl-vacia">Arrastra aquí</span>') + '</div></div>').join('') + '</div>' +
      '<div class="banco zona-drop hueco-drop" data-cat="" aria-label="Fichas sin colocar">' +
      (libres.length ? libres.map(ficha).join('') : '<span class="suave pequeno">Ya colocaste todas las fichas. Para regresar una, arrástrala aquí o tócala.</span>') + '</div>' +
      '<div class="ayuda-tipo">Arrastra cada ficha a su columna. En tablet o celular: toca una ficha y luego la columna. Puede haber fichas que no van en ninguna: déjalas abajo.</div>';
  }
  function conectarClasificar(caja, it) {
    const mover = (fid, ci) => {
      const a = leerValor(it.id, {});
      if (ci === '' || ci == null) delete a[fid]; else a[fid] = Number(ci);
      responder(it.id, Object.keys(a).length ? JSON.stringify(a) : '', caja);
      delete caja.dataset.sel;
      repintar();
    };
    const repintar = () => {
      const tmp = document.createElement('div');
      tmp.innerHTML = htmlClasificar(it);
      caja.querySelector('.clasificar').replaceWith(tmp.querySelector('.clasificar'));
      caja.querySelector('.banco').replaceWith(tmp.querySelector('.banco'));
      renderMate(caja.querySelector('.clasificar')); renderMate(caja.querySelector('.banco'));
      conectarClasificar(caja, it);
    };
    caja.querySelectorAll('.arrastrable').forEach((b) => {
      b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', b.dataset.f); e.dataTransfer.effectAllowed = 'move'; });
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const enColumna = b.closest('.cl-col');
        if (enColumna) { mover(b.dataset.f, ''); return; } // tocar una ficha colocada la regresa al banco
        caja.dataset.sel = b.dataset.f;
        caja.querySelectorAll('.arrastrable').forEach((x) => x.classList.toggle('elegida', x === b));
      });
    });
    caja.querySelectorAll('.zona-drop').forEach((z) => {
      z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('sobre'); });
      z.addEventListener('dragleave', () => z.classList.remove('sobre'));
      z.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.getData('text/plain'); if (f !== '') mover(f, z.dataset.cat); });
      z.addEventListener('click', () => { if (caja.dataset.sel != null && z.dataset.cat !== '') mover(caja.dataset.sel, z.dataset.cat); });
      z.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && caja.dataset.sel != null) { e.preventDefault(); mover(caja.dataset.sel, z.dataset.cat); } });
    });
    if (caja.dataset.sel != null) { const x = caja.querySelector('.banco .arrastrable[data-f="' + caja.dataset.sel + '"]'); if (x) x.classList.add('elegida'); }
  }

  // ───────────── Lista (tabla para llenar) ─────────────
  function htmlLista(it) {
    const dadas = leerValor(it.id, []);
    const filas = Math.max(...it.columnas.map((c) => c.cantidad));
    let h = (it.estricto ? '<div class="nota-estricto">✍ En esta tabla <b>sí cuentan los acentos</b>.</div>' : '') +
      '<div class="tabla-lista-envoltura"><table class="tabla-lista"><thead><tr>' + it.columnas.map((c) => '<th>' + esc(c.nombre) + '</th>').join('') + '</tr></thead><tbody>';
    for (let r = 0; r < filas; r++) {
      h += '<tr>' + it.columnas.map((c, ci) => r < c.cantidad
        ? '<td><input class="entrada tl-celda" data-c="' + ci + '" data-r="' + r + '" maxlength="120" autocomplete="one-time-code" name="r-' + Math.random().toString(36).slice(2, 8) + '" spellcheck="false" aria-label="' + esc(c.nombre) + ' ' + (r + 1) + '" value="' + esc(((dadas[ci] || [])[r]) || '') + '"></td>'
        : '<td class="tl-nada"></td>').join('') + '</tr>';
    }
    return h + '</tbody></table></div><div class="ayuda-tipo">Escribe una respuesta en cada casilla. No repitas: cada respuesta válida y distinta suma puntos.</div>';
  }
  function conectarLista(caja, it) {
    caja.querySelectorAll('.tl-celda').forEach((inp) => inp.addEventListener('input', () => {
      const a = leerValor(it.id, []);
      while (a.length < it.columnas.length) a.push([]);
      const c = Number(inp.dataset.c), r = Number(inp.dataset.r);
      a[c] = a[c] || [];
      while (a[c].length <= r) a[c].push('');
      a[c][r] = inp.value;
      responder(it.id, a.some((col) => col.some((x) => String(x).trim())) ? JSON.stringify(a) : '', caja);
    }));
  }

  // ───────────── Ordenar ─────────────
  function htmlOrdenar(it) {
    const dadas = leerValor(it.id, []);
    const orden = Array.isArray(dadas) && dadas.length === it.elementos.length ? dadas : it.elementos.map((e) => e.id);
    const texto = (id) => (it.elementos.find((e) => e.id === Number(id)) || {}).texto || '';
    return '<ol class="ordenar">' + orden.map((id, k) =>
      '<li class="ord-item arrastrable zona-drop hueco-drop" draggable="true" data-id="' + id + '" data-k="' + k + '">' +
      '<span class="ord-num">' + (k + 1) + '</span><span class="ord-asa" aria-hidden="true">⋮⋮</span><span class="ord-texto">' + formato(texto(id)) + '</span>' +
      '<span class="ord-btns"><button type="button" class="ord-btn" data-mv="-1" aria-label="Subir"' + (k === 0 ? ' disabled' : '') + '>▲</button>' +
      '<button type="button" class="ord-btn" data-mv="1" aria-label="Bajar"' + (k === orden.length - 1 ? ' disabled' : '') + '>▼</button></span></li>').join('') + '</ol>' +
      '<div class="ayuda-tipo">Arrastra los elementos (o usa ▲ ▼) hasta que queden en el orden correcto, del primero al último.</div>';
  }
  function conectarOrdenar(caja, it) {
    const actual = () => [...caja.querySelectorAll('.ord-item')].map((li) => Number(li.dataset.id));
    const guardarOrden = (o) => {
      responder(it.id, JSON.stringify(o), caja);
      const tmp = document.createElement('div');
      tmp.innerHTML = htmlOrdenar(it);
      caja.querySelector('.ordenar').replaceWith(tmp.querySelector('.ordenar'));
      renderMate(caja.querySelector('.ordenar'));
      conectarOrdenar(caja, it);
    };
    caja.querySelectorAll('.ord-btn').forEach((b) => b.addEventListener('click', () => {
      const o = actual(); const k = Number(b.closest('.ord-item').dataset.k); const j = k + Number(b.dataset.mv);
      if (j < 0 || j >= o.length) return;
      [o[k], o[j]] = [o[j], o[k]];
      guardarOrden(o);
      const btn = caja.querySelector('.ord-item[data-k="' + j + '"] .ord-btn[data-mv="' + b.dataset.mv + '"]');
      if (btn && !btn.disabled) btn.focus();
    }));
    caja.querySelectorAll('.ord-item').forEach((li) => {
      li.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', li.dataset.k); e.dataTransfer.effectAllowed = 'move'; li.classList.add('arrastrando'); });
      li.addEventListener('dragend', () => li.classList.remove('arrastrando'));
      li.addEventListener('dragover', (e) => { e.preventDefault(); li.classList.add('sobre'); });
      li.addEventListener('dragleave', () => li.classList.remove('sobre'));
      li.addEventListener('drop', (e) => {
        e.preventDefault();
        const de = Number(e.dataTransfer.getData('text/plain')), a = Number(li.dataset.k);
        if (isNaN(de) || de === a) { li.classList.remove('sobre'); return; }
        const o = actual(); const [x] = o.splice(de, 1); o.splice(a, 0, x);
        guardarOrden(o);
      });
    });
  }

  // ───────────── Crucigrama ─────────────
  function htmlCrucigrama(it) {
    const dadas = leerValor(it.id, {});
    const blancas = new Set(it.casillas);
    let t = '<div class="cruz-env"><table class="cruz" aria-label="Crucigrama"><tbody>';
    for (let f = 0; f < it.alto; f++) {
      t += '<tr>';
      for (let c = 0; c < it.ancho; c++) {
        const k = f + ',' + c;
        if (!blancas.has(k)) { t += '<td class="cz-negra"></td>'; continue; }
        const num = it.numeros[k];
        t += '<td class="cz">' + (num ? '<span class="cz-n">' + num + '</span>' : '') +
          '<input maxlength="1" data-k="' + k + '" value="' + esc(dadas[k] || '') + '" autocomplete="one-time-code" name="r-' + Math.random().toString(36).slice(2, 8) + '" spellcheck="false" autocapitalize="characters" aria-label="Casilla ' + (f + 1) + ',' + (c + 1) + '"></td>';
      }
      t += '</tr>';
    }
    t += '</tbody></table></div><div class="cruz-pistas">';
    [['horizontales', 'Horizontales →'], ['verticales', 'Verticales ↓']].forEach(([k, tit]) => {
      if (!it.pistas[k].length) return;
      t += '<div><div class="rel-tit">' + tit + '</div><ol>' + it.pistas[k].map((p) =>
        '<li data-f="' + p.fila + '" data-c="' + p.col + '" data-dir="' + p.dir + '"><b>' + p.num + '.</b> ' + esc(p.pista) + ' <span class="suave">(' + p.largo + ')</span></li>').join('') + '</ol></div>';
    });
    return t + '</div>';
  }
  function conectarCrucigrama(caja, it) {
    let dir = 'H';
    const celda = (f, c) => caja.querySelector('input[data-k="' + f + ',' + c + '"]');
    const guardarCruz = () => {
      const a = {};
      caja.querySelectorAll('.cruz input').forEach((i) => { if (i.value) a[i.dataset.k] = i.value; });
      responder(it.id, Object.keys(a).length ? JSON.stringify(a) : '', caja);
    };
    caja.querySelectorAll('.cruz input').forEach((inp) => {
      const [f, c] = inp.dataset.k.split(',').map(Number);
      inp.addEventListener('focus', () => {
        // Si la casilla solo pertenece a una palabra vertical, se escribe hacia abajo
        if (!celda(f, c - 1) && !celda(f, c + 1)) dir = 'V';
        else if (!celda(f - 1, c) && !celda(f + 1, c)) dir = 'H';
        inp.select();
      });
      inp.addEventListener('input', () => {
        inp.value = inp.value.toUpperCase().replace(/[^A-ZÑÁÉÍÓÚÜ]/g, '').slice(-1);
        guardarCruz();
        if (inp.value) { const sig = dir === 'H' ? celda(f, c + 1) : celda(f + 1, c); if (sig) sig.focus(); }
      });
      inp.addEventListener('keydown', (e) => {
        const mover = { ArrowRight: [0, 1, 'H'], ArrowLeft: [0, -1, 'H'], ArrowDown: [1, 0, 'V'], ArrowUp: [-1, 0, 'V'] }[e.key];
        if (mover) { e.preventDefault(); dir = mover[2]; const x = celda(f + mover[0], c + mover[1]); if (x) x.focus(); return; }
        if (e.key === 'Backspace' && !inp.value) { const x = dir === 'H' ? celda(f, c - 1) : celda(f - 1, c); if (x) { x.focus(); x.value = ''; guardarCruz(); e.preventDefault(); } }
      });
    });
    caja.querySelectorAll('.cruz-pistas li').forEach((li) => li.addEventListener('click', () => {
      dir = li.dataset.dir;
      const x = celda(Number(li.dataset.f), Number(li.dataset.c));
      if (x) x.focus();
    }));
  }

  function conectarPregunta(hoja) {
    hoja.querySelectorAll('.pregunta').forEach((caja) => {
      const id = caja.dataset.id, tipo = caja.dataset.tipo;
      const it = E.items.find((x) => x.id === id);
      if (tipo === 'completar') { conectarCompletar(caja, it); return; }
      if (tipo === 'relacionar') { conectarRelacionar(caja, it); return; }
      if (tipo === 'crucigrama') { conectarCrucigrama(caja, it); return; }
      if (tipo === 'clasificar') { conectarClasificar(caja, it); return; }
      if (tipo === 'lista') { conectarLista(caja, it); return; }
      if (tipo === 'ordenar') { conectarOrdenar(caja, it); return; }
      if (tipo === 'pseint') { conectarEditor(caja, it, 'pseint'); return; }
      if (tipo === 'codigo') { conectarEditor(caja, it, it.lenguaje || ''); return; }
      if (tipo === 'opcion') {
        caja.querySelectorAll('input[type=radio]').forEach((r) => r.addEventListener('change', () => {
          caja.querySelectorAll('.opcion').forEach((o) => o.classList.toggle('sel', o.querySelector('input').checked));
          responder(id, r.value, caja);
        }));
      } else {
        const campo = caja.querySelector('[data-resp]');
        const vista = caja.querySelector('[data-vista]');
        const pintarVista = () => { if (vista) vistaPrevia(tipo, campo.value, vista); };
        campo.addEventListener('input', () => { responder(id, campo.value, caja); pintarVista(); });
        if (tipo === 'codigo') campo.addEventListener('keydown', (e) => {
          if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
          e.preventDefault();
          const i = campo.selectionStart, j = campo.selectionEnd, v = campo.value;
          if (e.shiftKey) {
            const ini = v.lastIndexOf('\n', i - 1) + 1;
            const quitar = (v.slice(ini, ini + 4).match(/^ {1,4}/) || [''])[0].length;
            if (!quitar) return;
            campo.value = v.slice(0, ini) + v.slice(ini + quitar);
            campo.selectionStart = campo.selectionEnd = Math.max(ini, i - quitar);
          } else {
            campo.value = v.slice(0, i) + '    ' + v.slice(j);
            campo.selectionStart = campo.selectionEnd = i + 4;
          }
          responder(id, campo.value, caja);
        });
        pintarVista();
      }
    });
  }

  function vistaPrevia(tipo, texto, el) {
    el.classList.remove('mal');
    if (!texto.trim()) { el.innerHTML = ''; return; }
    const r = tipo === 'conjunto' ? leerConjunto(texto) : leerNumero(texto, true);
    if (!r) {
      el.classList.add('mal');
      el.textContent = tipo === 'conjunto' ? 'No se entiende. Escribe números separados por comas.' : 'No se entiende. Usa números, fracciones como 3/4 o decimales.';
      return;
    }
    el.innerHTML = 'Se leerá como: ' + latex(tipo === 'conjunto' ? r.tex : r.tex);
  }

  function responder(id, valor, caja) {
    E.respuestas[id] = valor;
    if (caja) caja.classList.toggle('contestada', !esVacia(valor));
    if (E.prueba) { actualizarProgreso(); return; }
    respaldoLocal();
    E.sucio = true;
    actualizarProgreso();
    $('ex-guardado').textContent = 'Cambios sin guardar…';
    $('ex-guardado').classList.remove('error');
    clearTimeout(E.tGuardar);
    E.tGuardar = setTimeout(guardar, 2500);
  }

  // ───────────── Guardado ─────────────
  async function guardar(forzar) {
    if (!E.activo || E.terminado || E.guardando) return;
    if (!E.sucio && !forzar) return;
    E.guardando = true;
    const enviarResp = E.sucio;
    E.sucio = false;
    try {
      const r = await llamar('guardar', { codigo: E.codigo, token: E.token, respuestas: enviarResp ? E.respuestas : undefined }, { reintentos: 0, espera: 20000 });
      if (r.enviado) { terminar('SERVIDOR'); return; }
      if (enviarResp) {
        $('ex-guardado').textContent = '✓ Guardado ' + new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        $('ex-guardado').classList.remove('error');
      }
      $('sin-red').hidden = true;
      if (r.limite) E.limite = r.limite;
      if (typeof r.advertencias === 'number') { E.advertencias = r.advertencias; pintarAdvertencias(); }
      if (r.seguridad && r.seguridad !== E.seguridad) { cambiarSeguridad(r.seguridad); return; }
      if (E.seguridad === 'LIBRE') return;
      // El aplicador pudo desbloquear desde el panel
      if (E.enInfraccion && E.requierePin && r.bloqueado === false) permitirVolver();
      if (!E.enInfraccion && r.bloqueado) { E.enInfraccion = true; mostrarBloqueo('El aplicador bloqueó tu examen.'); }
    } catch (err) {
      if (enviarResp) E.sucio = true;
      if (err.red) {
        $('sin-red').hidden = false;
        $('ex-guardado').textContent = 'Sin conexión';
        $('ex-guardado').classList.add('error');
      } else if (err.codigo === 'SESION_INVALIDA' || err.codigo === 'CODIGO_ANULADO') {
        sesionPerdida(err.message);
      }
    } finally { E.guardando = false; }
  }

  function iniciarAutoguardado() {
    clearInterval(E.tAuto);
    // Cada 15 s guarda si hay cambios; cada 30 s consulta al servidor (tiempo extra, desbloqueo, envío forzado)
    let vuelta = 0;
    E.tAuto = setInterval(() => {
      vuelta++;
      const rapido = E.enInfraccion && E.requierePin; // mientras está bloqueado consulta más seguido
      if (E.sucio || rapido || vuelta % 2 === 0) guardar(true);
    }, 15000);
    window.addEventListener('online', () => { $('sin-red').hidden = true; guardar(true); });
    window.addEventListener('offline', () => { $('sin-red').hidden = false; leve('SIN_CONEXION', 'El equipo perdió la conexión.'); });
  }

  // ───────────── Reloj ─────────────
  function iniciarReloj() {
    clearInterval(E.tReloj);
    let avisado10 = false, avisado5 = false;
    const tic = () => {
      if (E.terminado) return;
      const resta = E.limite - Reloj.ahora();
      const reloj = $('ex-reloj');
      reloj.textContent = formatoTiempo(resta);
      reloj.classList.toggle('poco', resta <= 10 * 60000 && resta > 3 * 60000);
      reloj.classList.toggle('critico', resta <= 3 * 60000);
      if (!avisado10 && resta <= 10 * 60000 && resta > 9 * 60000) { avisado10 = true; avisar('Quedan 10 minutos.', '', 5000); }
      if (!avisado5 && resta <= 5 * 60000 && resta > 4 * 60000) { avisado5 = true; avisar('Quedan 5 minutos. Revisa tus respuestas.', 'peligro', 6000); }
      if (resta <= 0 && !E.envioProgramado) {
        // Al terminar el tiempo todos envían a la vez: cada equipo espera un momento distinto (0–12 s)
        // para no saturar el servidor. El servidor acepta respuestas hasta 2 minutos después.
        E.envioProgramado = true;
        bloquearRespuestas();
        avisar('Se terminó el tiempo. Enviando tu examen…', 'peligro', 8000);
        setTimeout(() => enviarExamen('TIEMPO'), Math.floor(Math.random() * 12000));
      }
    };
    tic();
    E.tReloj = setInterval(tic, 1000);
  }

  // ───────────── Enviar ─────────────
  function abrirEnviar() {
    const faltan = E.items.filter((it) => !contestada(it.id));
    $('env-texto').textContent = faltan.length
      ? 'Tienes ' + faltan.length + ' pregunta' + (faltan.length === 1 ? '' : 's') + ' sin contestar.'
      : 'Contestaste todas las preguntas.';
    $('env-chips').innerHTML = E.items.map((it) => '<span class="' + (contestada(it.id) ? 'si' : '') + '">' + it.n + '</span>').join('');
    $('modal-enviar').hidden = false;
  }
  $('btn-env-cancelar').addEventListener('click', () => { $('modal-enviar').hidden = true; });
  $('btn-env-ok').addEventListener('click', () => enviarExamen('ALUMNO'));

  async function enviarExamen(motivo) {
    if (E.prueba) { calificarPrueba(); return; }
    if (E.enviando || E.terminado) return;
    E.enviando = true;
    const btn = $('btn-env-ok');
    cargando(btn, true, 'Enviando…');
    for (let intento = 0; intento < 7; intento++) {
      try {
        await llamar('enviar', { codigo: E.codigo, token: E.token, respuestas: E.respuestas, motivo }, { reintentos: 0, espera: 45000 });
        terminar(motivo);
        return;
      } catch (err) {
        const ocupado = err.codigo === 'OCUPADO';
        if (!err.red && !ocupado) {
          if (err.codigo === 'SESION_INVALIDA') { sesionPerdida(err.message); return; }
          avisar(err.message, 'peligro', 6000);
          break;
        }
        avisar(ocupado ? 'El servidor está atendiendo a otros alumnos. Reintentando el envío…' : 'Sin conexión. Reintentando el envío…', 'peligro', 4000);
        // Espera creciente y con azar, para que los reintentos de todo el grupo no choquen entre sí
        await new Promise((r) => setTimeout(r, 2000 * (intento + 1) + Math.floor(Math.random() * 3000)));
      }
    }
    E.enviando = false;
    cargando(btn, false);
    if (motivo === 'TIEMPO') setTimeout(() => enviarExamen('TIEMPO'), 8000 + Math.floor(Math.random() * 6000));
  }

  // Al acabarse el tiempo ya no se aceptan cambios mientras se envía
  function bloquearRespuestas() {
    const zona = $('ex-hoja');
    if (!zona) return;
    zona.querySelectorAll('input, textarea, select, button').forEach((el) => { el.disabled = true; });
    zona.querySelectorAll('[contenteditable="true"]').forEach((el) => el.setAttribute('contenteditable', 'false'));
  }

  function terminar(motivo) {
    E.terminado = true; E.activo = false;
    clearInterval(E.tReloj); clearInterval(E.tAuto); clearTimeout(E.tGuardar);
    desactivarGuardias();
    $('modal-enviar').hidden = true;
    $('capa-bloqueo').hidden = true;
    $('sin-red').hidden = true;
    borrarSesion();
    const nombre = (E.datos && E.datos.nombre) || ($('ex-alumno').textContent.split(' ')[0]) || '';
    const textos = {
      ALUMNO: 'Gracias' + (nombre ? ', ' + nombre : '') + '. Tu examen se guardó correctamente.',
      TIEMPO: 'Se terminó el tiempo. Tu examen se envió con las respuestas que alcanzaste a contestar.',
      ADVERTENCIAS: 'Tu examen se envió automáticamente porque llegaste al límite de advertencias.',
      SERVIDOR: 'Tu examen fue cerrado por el aplicador o por el tiempo, y ya quedó guardado.'
    };
    $('fin-texto').textContent = textos[motivo] || textos.SERVIDOR;
    mostrar('p-fin');
    salirPantallaCompleta();
  }

  function sesionPerdida(texto) {
    E.activo = false;
    desactivarGuardias();
    clearInterval(E.tReloj); clearInterval(E.tAuto);
    $('capa-bloqueo').hidden = false;
    $('bloq-titulo').textContent = 'Sesión cerrada en este equipo';
    $('bloq-texto').textContent = texto + ' Tus respuestas están guardadas.';
    $('bloq-cuenta').innerHTML = '';
    $('bloq-pin').hidden = true; $('bloq-volver').hidden = true;
  }

  // ───────────── Pantalla completa ─────────────
  function soportaPantallaCompleta() { return !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen); }
  function enPantallaCompleta() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  async function entrarPantallaCompleta() {
    const el = document.documentElement;
    try {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      // En Chrome/Edge: la tecla Esc y la tecla Windows quedan capturadas (hay que mantener Esc para salir)
      if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape', 'MetaLeft', 'MetaRight', 'F11', 'KeyT']).catch(() => {});
    } catch (e) { /* el navegador lo rechazó */ }
  }
  function salirPantallaCompleta() {
    try {
      if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock();
      if (document.exitFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen && document.webkitFullscreenElement) document.webkitExitFullscreen();
    } catch (e) { /* */ }
  }

  // ───────────── Guardias de seguridad ─────────────
  const TECLAS_BLOQUEADAS = [
    { ctrl: true, k: ['c', 'v', 'x', 'a', 'p', 's', 'u', 'f', 'g', 'h', 'j', 'o', 'n', 't', 'w', 'r', 'l', 'd', 'k', 'e'] },
    { k: ['F1', 'F3', 'F5', 'F6', 'F7', 'F10', 'F11', 'F12', 'ContextMenu'] }
  ];

  const manejadores = {
    fullscreenchange() {
      if (!E.activo) return;
      if (!enPantallaCompleta()) infraccion('SALIO_PANTALLA_COMPLETA', 'Salió de la pantalla completa.');
    },
    visibilitychange() {
      if (!E.activo) return;
      if (document.visibilityState === 'hidden') infraccion('CAMBIO_PESTANA', 'La página quedó oculta (cambió de pestaña, minimizó o abrió otra app).');
    },
    blur() {
      if (!E.activo) return;
      // Pequeña espera: si fue por cambiar de pestaña lo registra visibilitychange
      setTimeout(() => { if (E.activo && !document.hasFocus()) infraccion('PERDIO_FOCO', 'La ventana del examen perdió el foco (otra ventana o programa).'); }, 250);
    },
    contextmenu(e) { e.preventDefault(); leve('CLIC_DERECHO', 'Intentó abrir el menú del clic derecho.'); },
    copy(e) { e.preventDefault(); leve('INTENTO_COPIAR', 'Intentó copiar.'); },
    cut(e) { e.preventDefault(); leve('INTENTO_COPIAR', 'Intentó cortar.'); },
    paste(e) { e.preventDefault(); leve('INTENTO_PEGAR', 'Intentó pegar texto.'); avisar('No se permite pegar texto.', 'peligro'); },
    dragstart(e) { if (!e.target.closest || !e.target.closest('.palabra, .arrastrable')) e.preventDefault(); },
    drop(e) { if (!e.target.closest || !e.target.closest('.hueco-drop, .zona-drop')) e.preventDefault(); },
    selectstart(e) { if (!e.target.closest || !e.target.closest('input, textarea')) e.preventDefault(); },
    keydown(e) {
      const k = e.key || '';
      const ctrl = e.ctrlKey || e.metaKey;
      if (k === 'PrintScreen') { capturaPantalla(); e.preventDefault(); return; }
      if (ctrl && e.shiftKey && /^[ijcks]$/i.test(k)) { bloquearTecla(e, 'Ctrl+Shift+' + k.toUpperCase(), 'HERRAMIENTAS_DESARROLLADOR'); return; }
      // Ctrl+T dentro del editor de código = acomodar el código (como en Processing); no es falta
      if (ctrl && !e.shiftKey && !e.altKey && k.toLowerCase() === 't' && e.target.classList && e.target.classList.contains('ps-codigo')) {
        e.preventDefault(); e.stopPropagation();
        e.target.dispatchEvent(new Event('acomodar'));
        return;
      }
      if (e.altKey && (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home')) { bloquearTecla(e, 'Alt+' + k); return; }
      for (const regla of TECLAS_BLOQUEADAS) {
        if (regla.ctrl && !ctrl) continue;
        if (!regla.ctrl && ctrl) continue;
        if (regla.k.includes(regla.ctrl ? k.toLowerCase() : k)) {
          // Ctrl+A dentro de un campo sí se permite (seleccionar su texto)
          if (regla.ctrl && k.toLowerCase() === 'a' && e.target.closest && e.target.closest('input, textarea')) return;
          bloquearTecla(e, (regla.ctrl ? 'Ctrl+' : '') + (k.length === 1 ? k.toUpperCase() : k), k === 'F12' ? 'HERRAMIENTAS_DESARROLLADOR' : 'TECLA_BLOQUEADA');
          return;
        }
      }
      if (k === 'Escape' && enPantallaCompleta()) e.preventDefault();
    },
    keyup(e) { if (e.key === 'PrintScreen') capturaPantalla(); },
    beforeunload(e) {
      if (!E.activo) return;
      e.preventDefault(); e.returnValue = '';
      marcarDescarga();
    },
    // Al recargar/cerrar, el servidor ya cuenta la advertencia (RECARGO_PAGINA); no se duplica aquí
    pagehide() { if (E.activo) marcarDescarga(); },
    resize() {
      if (!E.activo || !enPantallaCompleta()) return;
      if (window.innerWidth < screen.width * 0.8 || window.innerHeight < screen.height * 0.7) leve('VENTANA_REDUCIDA', 'La ventana cambió de tamaño (' + window.innerWidth + '×' + window.innerHeight + ').');
    }
  };

  function marcarDescarga() {
    E.descargando = true;
    clearTimeout(E.tDescarga);
    // Si el alumno canceló el "¿Salir del sitio?", la página sigue viva: vuelve a vigilar
    E.tDescarga = setTimeout(() => {
      E.descargando = false;
      if (E.activo && soportaPantallaCompleta() && !enPantallaCompleta()) infraccion('SALIO_PANTALLA_COMPLETA', 'Intentó salir o recargar la página.');
    }, 2500);
  }

  function bloquearTecla(e, combo, tipo) {
    e.preventDefault(); e.stopPropagation();
    leve(tipo || 'TECLA_BLOQUEADA', 'Presionó ' + combo + '.');
  }
  function capturaPantalla() {
    leve('CAPTURA_PANTALLA', 'Presionó la tecla Imprimir pantalla.');
    try { navigator.clipboard && navigator.clipboard.writeText && navigator.clipboard.writeText('Captura no permitida durante el examen').catch(() => {}); } catch (e) { /* */ }
    avisar('Las capturas de pantalla no están permitidas. Quedó registrado.', 'peligro');
  }

  function activarGuardias() {
    document.addEventListener('fullscreenchange', manejadores.fullscreenchange);
    document.addEventListener('webkitfullscreenchange', manejadores.fullscreenchange);
    document.addEventListener('visibilitychange', manejadores.visibilitychange);
    window.addEventListener('blur', manejadores.blur);
    ['contextmenu', 'copy', 'cut', 'paste', 'dragstart', 'drop', 'selectstart'].forEach((ev) => document.addEventListener(ev, manejadores[ev], true));
    document.addEventListener('keydown', manejadores.keydown, true);
    document.addEventListener('keyup', manejadores.keyup, true);
    window.addEventListener('beforeunload', manejadores.beforeunload);
    window.addEventListener('pagehide', manejadores.pagehide);
    window.addEventListener('resize', manejadores.resize);
  }
  function desactivarGuardias() {
    document.removeEventListener('fullscreenchange', manejadores.fullscreenchange);
    document.removeEventListener('webkitfullscreenchange', manejadores.fullscreenchange);
    document.removeEventListener('visibilitychange', manejadores.visibilitychange);
    window.removeEventListener('blur', manejadores.blur);
    ['contextmenu', 'copy', 'cut', 'paste', 'dragstart', 'drop', 'selectstart'].forEach((ev) => document.removeEventListener(ev, manejadores[ev], true));
    document.removeEventListener('keydown', manejadores.keydown, true);
    document.removeEventListener('keyup', manejadores.keyup, true);
    window.removeEventListener('beforeunload', manejadores.beforeunload);
    window.removeEventListener('pagehide', manejadores.pagehide);
    window.removeEventListener('resize', manejadores.resize);
  }

  /** Evento grave: cuenta como advertencia. Una sola por cada "salida". */
  async function infraccion(tipo, detalle) {
    if (!E.activo || E.terminado || E.descargando || E.seguridad === 'LIBRE') return;
    if (E.enInfraccion) return;
    E.enInfraccion = true;
    E.ultimaInfraccion = Date.now();
    E.advertencias++;
    pintarAdvertencias();
    mostrarBloqueo(null);
    try {
      const r = await llamar('incidencia', { codigo: E.codigo, token: E.token, tipo, detalle, respuestas: E.respuestas }, { reintentos: 3 });
      if (r.enviado) { terminar('ADVERTENCIAS'); return; }
      if (r.seguridad === 'LIBRE') { cambiarSeguridad('LIBRE'); return; }
      if (typeof r.advertencias === 'number') { E.advertencias = r.advertencias; pintarAdvertencias(); mostrarBloqueo(null); }
      E.sucio = false;
    } catch (err) {
      if (err.codigo === 'SESION_INVALIDA') sesionPerdida(err.message);
    }
  }

  /** Evento menor: solo se registra (máximo uno por tipo cada 20 s). */
  function leve(tipo, detalle) {
    if (!E.activo || E.terminado) return;
    const ahora = Date.now();
    if (E.ultimasLeves[tipo] && ahora - E.ultimasLeves[tipo] < 20000) return;
    E.ultimasLeves[tipo] = ahora;
    llamar('incidencia', { codigo: E.codigo, token: E.token, tipo, detalle }, { reintentos: 1 }).catch(() => {});
  }

  /** El aplicador quitó o volvió a poner los candados desde el panel (parte práctica). */
  function cambiarSeguridad(modo) {
    if (E.terminado) return;
    E.seguridad = modo === 'LIBRE' ? 'LIBRE' : 'COMPLETA';
    if (E.seguridad === 'LIBRE') {
      desactivarGuardias();
      E.enInfraccion = false;
      $('capa-bloqueo').hidden = true;
      avisar('Tu profesor habilitó la parte práctica: ya puedes abrir otros programas (por ejemplo, Visual Studio Code) y copiar y pegar.', 'ok', 10000);
    } else {
      activarGuardias();
      avisar('Tu profesor volvió a activar los candados del examen.', 'peligro', 8000);
      if (soportaPantallaCompleta() && !enPantallaCompleta()) { E.enInfraccion = true; mostrarBloqueo('Tu profesor volvió a activar los candados. Regresa a pantalla completa para continuar.', true); }
    }
    pintarAdvertencias();
  }

  function pintarAdvertencias() {
    if (E.seguridad === 'LIBRE') { $('ex-advert').innerHTML = '<span class="barra-libre" title="Puedes usar otros programas">🔓 Sin candados</span>'; return; }
    let html = '<span>Advertencias</span>';
    for (let i = 0; i < E.max; i++) html += '<span class="punto' + (i < E.advertencias ? ' on' : '') + '"></span>';
    $('ex-advert').innerHTML = html;
  }

  function mostrarBloqueo(textoEspecial, soloPantalla) {
    const capa = $('capa-bloqueo');
    capa.hidden = false;
    $('bloq-err').textContent = '';
    if (textoEspecial) {
      $('bloq-titulo').textContent = soloPantalla ? 'Pantalla completa requerida' : 'Examen bloqueado';
      $('bloq-texto').textContent = textoEspecial;
    } else {
      const restan = E.max - E.advertencias;
      $('bloq-titulo').textContent = 'Saliste del examen';
      $('bloq-texto').textContent = 'Se registró una advertencia (' + E.advertencias + ' de ' + E.max + ') y el aplicador ya fue notificado. ' +
        (restan > 0 ? (restan === 1 ? 'Si sales una vez más, tu examen se enviará automáticamente.' : 'Al llegar a ' + E.max + ', tu examen se enviará automáticamente.') : '');
    }
    let puntos = '';
    for (let i = 0; i < E.max; i++) puntos += '<i class="' + (i < E.advertencias ? 'on' : '') + '"></i>';
    $('bloq-cuenta').innerHTML = puntos;
    const conPin = E.requierePin && !soloPantalla;
    $('bloq-pin').hidden = !conPin;
    $('bloq-volver').hidden = conPin;
    if (conPin) setTimeout(() => $('in-pin').focus(), 50);
  }

  function permitirVolver() {
    $('bloq-pin').hidden = true;
    $('bloq-volver').hidden = false;
    $('bloq-err').textContent = '';
    $('bloq-texto').textContent = 'El aplicador desbloqueó tu examen. Puedes continuar.';
  }

  $('btn-pin').addEventListener('click', async () => {
    const pin = $('in-pin').value.trim();
    if (!pin) return;
    const btn = $('btn-pin');
    cargando(btn, true);
    try {
      const r = await llamar('desbloquear', { codigo: E.codigo, token: E.token, pin });
      if (r.enviado) { terminar('SERVIDOR'); return; }
      $('in-pin').value = '';
      await volverAlExamen();
    } catch (err) {
      $('bloq-err').textContent = err.message;
    } finally { cargando(btn, false); }
  });
  $('in-pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-pin').click(); });

  $('btn-volver').addEventListener('click', volverAlExamen);
  async function volverAlExamen() {
    if (soportaPantallaCompleta() && !enPantallaCompleta()) await entrarPantallaCompleta();
    if (soportaPantallaCompleta() && !enPantallaCompleta()) {
      $('bloq-err').textContent = 'No se pudo activar la pantalla completa. Vuelve a intentarlo.';
      return;
    }
    $('capa-bloqueo').hidden = true;
    // Espera a que el navegador se acomode antes de volver a vigilar
    setTimeout(() => { E.enInfraccion = false; }, 600);
    guardar(true);
  }

  // ───────────── Modo prueba (el docente prueba su examen como si fuera alumno) ─────────────
  async function iniciarPrueba(examenId) {
    const token = (() => { try { return localStorage.getItem('examenSeguro.admin.prueba') || ''; } catch (e) { return ''; } })();
    mostrar('p-examen');
    $('ex-hoja').innerHTML = '<p class="suave">Cargando el examen…</p>';
    try {
      const r = await llamar('examenVistaAlumno', { tokenAdmin: token, examen_id: examenId });
      E.prueba = true; E.codigo = 'PRUEBA'; E.examen = r.examen; E.grupos = r.grupos;
      E.max = r.examen.maxAdvertencias; E.advertencias = 0; E.respuestas = {};
      E.limite = Reloj.ahora() + (r.examen.duracionMin || 60) * 60000;
      E.items = [];
      E.grupos.forEach((g, gi) => g.items.forEach((it) => { it.n = E.items.length + 1; it.g = gi; E.items.push(it); }));
      $('ex-titulo').textContent = r.examen.titulo;
      const dx = r.examen.datos || {};
      $('ex-datos').textContent = [dx.materia, dx.periodo, dx.semestre ? 'Semestre ' + dx.semestre : '', dx.docente].filter(Boolean).join(' · ');
      $('ex-alumno').textContent = 'MODO PRUEBA · no se guarda nada y no hay candados';
      $('ex-guardado').textContent = 'Modo prueba';
      document.body.classList.add('modo-prueba');
      construirNavegador();
      irAGrupo(0);
      pintarAdvertencias();
      E.activo = true;
      iniciarReloj();
      document.title = 'Prueba · ' + r.examen.titulo;
    } catch (err) {
      $('ex-hoja').innerHTML = '<div class="mensaje error">' + esc(err.message) + ' Abre la prueba desde el panel (botón «Probar como alumno»).</div>';
    }
  }

  async function calificarPrueba() {
    if (E.enviando) return;
    E.enviando = true;
    const btn = $('btn-env-ok');
    cargando(btn, true, 'Calificando…');
    try {
      const r = await llamar('examenProbar', { tokenAdmin: localStorage.getItem('examenSeguro.admin.prueba') || '', examen_id: new URLSearchParams(location.search).get('prueba'), respuestas: E.respuestas }, { espera: 120000 });
      clearInterval(E.tReloj);
      $('modal-enviar').hidden = true;
      const marca = { CORRECTA: ['✓', 'ok'], INCORRECTA: ['✗', 'mal'], PARCIAL: ['½', 'parcial'], POR_REVISAR: ['?', 'parcial'], SIN_RESPUESTA: ['–', 'mal'] };
      $('prueba-res').innerHTML = '<div class="prueba-cal"><div><div class="suave pequeno">Calificación de la prueba</div><div class="prueba-num">' + r.calificacion.toFixed(1) + '</div>' +
        '<div class="suave">' + r.puntos + ' de ' + r.puntos_max + ' puntos</div></div>' +
        '<div class="pequeno suave">Así quedaría calificado un alumno con estas respuestas. ' +
        (r.ia === 'MANUAL' ? 'Las preguntas abiertas y de código no se califican solas: las revisas tú en Resultados › Revisar.' : r.ia === 'OK' ? 'Las preguntas abiertas las calificó la IA.' : r.ia === 'ERROR' ? 'La IA no respondió; las abiertas quedaron pendientes.' : 'Sin IA configurada, las abiertas quedan pendientes para calificar a mano.') + '</div></div>' +
        r.items.map((it) => {
          const m = marca[it.resultado] || ['', ''];
          return '<div class="prueba-item ' + m[1] + '"><div class="prueba-cab"><b>' + it.n + '.</b> <span class="prueba-enun">' + (verInciso(it.inciso) ? esc(verInciso(it.inciso)) + ' ' : '') + formato(it.enunciado || '') + '</span>' +
            '<span class="prueba-pts ' + m[1] + '">' + m[0] + ' ' + it.puntos + '/' + it.puntos_max + '</span></div>' +
            '<div class="prueba-resp"><div><b>Respuesta</b>' + ((it.tipo === 'codigo' || it.tipo === 'pseint') && it.respuesta_alumno ? bloqueCodigo(it.respuesta_alumno.split('\n\n— Pruebas —\n')[0], it.lenguaje) + (it.respuesta_alumno.split('\n\n— Pruebas —\n')[1] ? '<pre>' + esc(it.respuesta_alumno.split('\n\n— Pruebas —\n')[1]) + '</pre>' : '') : '<pre>' + esc(it.respuesta_alumno || '—') + '</pre>') + '</div>' +
            '<div><b>Correcta / guía</b>' + ((it.tipo === 'codigo' || (it.tipo === 'pseint' && !/\nPruebas:\n/.test(it.respuesta_correcta))) && it.respuesta_correcta ? bloqueCodigo(it.respuesta_correcta, it.lenguaje) : '<pre>' + esc(it.respuesta_correcta || '—') + '</pre>') + '</div></div>' +
            (it.nota ? '<div class="prueba-nota">🤖 ' + esc(it.nota) + '</div>' : '') + '</div>';
        }).join('');
      renderMate($('prueba-res'));
      mostrar('p-prueba');
    } catch (err) {
      avisar(err.message, 'peligro', 6000);
    } finally { E.enviando = false; cargando(btn, false); }
  }
  $('btn-prueba-otra').addEventListener('click', () => location.reload());

  // ───────────── Inicio ─────────────
  const pruebaId = new URLSearchParams(location.search).get('prueba');
  if (pruebaId) { iniciarPrueba(pruebaId); return; }
  const ses = leerSesion();
  if (ses && ses.codigo) {
    $('in-codigo').value = ses.codigo;
    mensaje('msg-codigo', 'Tienes un examen en curso en este equipo. Presiona «Entrar» para continuar.', 'aviso');
  }
  setTimeout(() => $('in-codigo').focus(), 50);
})();
