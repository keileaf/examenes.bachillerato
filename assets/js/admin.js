/* Panel de administración: códigos, aplicación en vivo, resultados, incidencias y exámenes. */
(function () {
  'use strict';
  const { inciso: verInciso, llamar, Reloj, esc, formato, bloqueCodigo, renderMate, latex, leerNumero, leerConjunto, avisar, cargando, formatoTiempo, fechaHora, hora, haceCuanto } = window.Comun;
  const $ = (id) => document.getElementById(id);
  const CLAVE_TOKEN = 'examenSeguro.admin';

  const A = { token: '', ses: null, datos: null, vista: 'examenes', resExamen: '', resGrupo: '', carpetaSel: '', tipoSel: '', examenSel: '', incVistas: null, tRefresco: null, cargandoResumen: false };

  const TIPOS_INC = {
    INICIO_EXAMEN: ['Inició el examen', ''], EXAMEN_ENVIADO: ['Examen enviado', ''],
    SALIO_PANTALLA_COMPLETA: ['Salió de pantalla completa', 'g'], CAMBIO_PESTANA: ['Cambió de pestaña / ventana', 'g'],
    PERDIO_FOCO: ['Usó otra ventana o programa', 'g'], RECARGO_PAGINA: ['Recargó o cerró la página', 'g'], VENTANA_REDUCIDA: ['Redujo la ventana', ''],
    INTENTO_COPIAR: ['Intentó copiar', ''], INTENTO_PEGAR: ['Intentó pegar', ''], CLIC_DERECHO: ['Clic derecho', ''],
    TECLA_BLOQUEADA: ['Atajo de teclado bloqueado', ''], CAPTURA_PANTALLA: ['Captura de pantalla', ''],
    HERRAMIENTAS_DESARROLLADOR: ['Intentó abrir herramientas de desarrollador', ''], PANTALLA_EXTENDIDA: ['Tiene 2 o más pantallas', ''],
    SIN_CONEXION: ['Perdió la conexión', ''], DESBLOQUEADO: ['Desbloqueado', ''], PIN_INCORRECTO: ['PIN incorrecto', ''],
    SESION_LIBERADA: ['Sesión liberada', ''], REANUDO_OTRO_EQUIPO: ['Continuó en otro equipo', ''],
    ADVERTENCIA_RETIRADA: ['Advertencia retirada', ''], TIEMPO_EXTRA: ['Tiempo extra', '']
  };
  const TIPOS_EX = { ADMISION: 'Admisión', PERIODO_1: '1er periodo', PERIODO_2: '2º periodo', PERIODO_3: '3er periodo', SEMESTRAL: 'Semestral', EXTRAORDINARIO: 'Extraordinario', OTRO: 'Otro' };
  const MOTIVOS = { ALUMNO: 'Lo envió el alumno', TIEMPO: 'Se acabó el tiempo', ADVERTENCIAS: 'Límite de advertencias', APLICADOR: 'Forzado por el aplicador' };

  // ───────────── Sesión ─────────────
  $('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btn-login');
    cargando(btn, true, 'Entrando…');
    $('msg-login').innerHTML = '';
    try {
      const r = await llamar('login', { usuario: $('in-usuario').value.trim() || 'admin', clave: $('in-clave').value });
      A.token = r.tokenAdmin;
      sessionStorage.setItem(CLAVE_TOKEN, A.token);
      try { localStorage.setItem('examenSeguro.usuario', $('in-usuario').value.trim()); } catch (e2) { /* */ }
      $('in-clave').value = '';
      entrar();
    } catch (err) {
      $('msg-login').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    } finally { cargando(btn, false); }
  });

  $('btn-salir').addEventListener('click', () => { sessionStorage.removeItem(CLAVE_TOKEN); location.reload(); });

  // ───────────── ¿Olvidaste tu contraseña? (código por correo) ─────────────
  const OL = { paso: 1 };
  function olvidoPaso(n) {
    OL.paso = n;
    $('ol-paso1').hidden = n !== 1; $('ol-paso2').hidden = n !== 2;
    $('btn-olvido-ok').textContent = n === 1 ? 'Enviar código' : 'Cambiar contraseña';
  }
  $('lnk-olvido').addEventListener('click', (e) => {
    e.preventDefault();
    $('form-olvido').reset(); $('msg-olvido').innerHTML = '';
    $('ol-usuario').value = $('in-usuario').value.trim();
    olvidoPaso(1);
    $('m-olvido').hidden = false;
    setTimeout(() => $(($('ol-usuario').value ? 'btn-olvido-ok' : 'ol-usuario')).focus(), 50);
  });
  async function pedirCodigo() {
    const usuario = $('ol-usuario').value.trim().toLowerCase();
    if (!usuario) { $('msg-olvido').innerHTML = '<div class="mensaje error">Escribe tu usuario.</div>'; return; }
    const r = await llamar('claveOlvido', { usuario });
    $('ol-aviso').textContent = r.mensaje + ' El código vence en 15 minutos.';
    olvidoPaso(2);
    setTimeout(() => $('ol-codigo').focus(), 50);
  }
  $('ol-codigo').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });
  $('ol-reenviar').addEventListener('click', async (e) => {
    e.preventDefault();
    $('msg-olvido').innerHTML = '';
    try { await pedirCodigo(); avisar('Código reenviado', 'ok'); } catch (err) { $('msg-olvido').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>'; }
  });
  $('form-olvido').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('msg-olvido').innerHTML = '';
    const btn = $('btn-olvido-ok');
    cargando(btn, true, OL.paso === 1 ? 'Enviando…' : 'Guardando…');
    try {
      if (OL.paso === 1) { await pedirCodigo(); return; }
      if ($('ol-codigo').value.length !== 6) throw new Error('Escribe el código de 6 dígitos que te llegó por correo.');
      if ($('ol-nueva').value.length < 8) throw new Error('La nueva contraseña debe tener al menos 8 caracteres.');
      if ($('ol-nueva').value !== $('ol-nueva2').value) throw new Error('Las contraseñas nuevas no coinciden.');
      await llamar('claveRestablecer', { usuario: $('ol-usuario').value.trim().toLowerCase(), codigo: $('ol-codigo').value, nueva: $('ol-nueva').value });
      cerrarModal('m-olvido');
      $('in-usuario').value = $('ol-usuario').value.trim().toLowerCase();
      $('in-clave').value = '';
      $('msg-login').innerHTML = '<div class="mensaje info">✓ Listo, tu contraseña cambió. Ya puedes entrar con la nueva.</div>';
      $('in-clave').focus();
    } catch (err) {
      $('msg-olvido').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    } finally { cargando(btn, false); olvidoPaso(OL.paso); }
  });

  function entrar() {
    $('v-login').hidden = true;
    $('v-panel').hidden = false;
    $('url-alumno').textContent = new URL('index.html', location.href).href;
    refrescar();
    clearInterval(A.tRefresco);
    A.tRefresco = setInterval(() => { if (!$('v-panel').hidden && (A.vista === 'vivo' || A.vista === 'incidencias')) refrescar(); }, 8000);
    setInterval(pintarVivoTiempos, 1000);
  }

  async function api(accion, datos, op) {
    try {
      return await llamar(accion, Object.assign({ tokenAdmin: A.token }, datos || {}), op);
    } catch (err) {
      if (err.codigo === 'SESION_ADMIN') {
        sessionStorage.removeItem(CLAVE_TOKEN);
        avisar(err.message, 'peligro', 5000);
        setTimeout(() => location.reload(), 1500);
      }
      throw err;
    }
  }

  async function refrescar() {
    if (A.cargandoResumen) return;
    A.cargandoResumen = true;
    try {
      const d = await api('adminResumen', {}, { reintentos: 0 });
      notificarNuevas(d.incidencias);
      A.datos = d;
      aplicarSesion(d.sesion);
      if (!A.examenSel || !d.examenes.some((x) => x.examen_id === A.examenSel)) A.examenSel = (d.examenes[0] || {}).examen_id || '';
      pintarTodo();
      $('txt-actualizado').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (err) {
      $('txt-actualizado').textContent = '⚠ ' + err.message;
    } finally { A.cargandoResumen = false; }
  }

  function aplicarSesion(ses) {
    if (!ses || (A.ses && A.ses.usuario === ses.usuario)) return;
    A.ses = ses;
    const admin = ses.rol === 'admin';
    $('txt-nombre').textContent = ses.nombre;
    $('txt-rol').textContent = admin ? (ses.usuario === 'admin' ? 'Administración' : 'Superusuario') : 'Panel de profesores';
    $('tab-profesores').hidden = !admin;
    $('tit-examenes').textContent = admin ? 'Exámenes (todos los profesores)' : 'Mis exámenes';
    $('pestanas').querySelector('[data-v="examenes"]').textContent = admin ? 'Exámenes' : 'Mis exámenes';
  }

  function notificarNuevas(incidencias) {
    const graves = incidencias.filter((i) => i.grave);
    if (A.incVistas === null) { A.incVistas = new Set(graves.map((i) => i.fila + '|' + i.fecha)); return; }
    const nuevas = graves.filter((i) => !A.incVistas.has(i.fila + '|' + i.fecha));
    nuevas.forEach((i) => A.incVistas.add(i.fila + '|' + i.fecha));
    if (nuevas.length) {
      const i = nuevas[0];
      avisar('⚠ ' + (i.alumno || i.codigo) + ': ' + (TIPOS_INC[i.tipo] || [i.tipo])[0] + ' (' + i.advertencias_total + ' advertencia' + (i.advertencias_total === 1 ? '' : 's') + ')', 'peligro', 7000);
      pitido();
    }
  }
  function pitido() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.25);
    } catch (e) { /* */ }
  }

  // ───────────── Pestañas ─────────────
  $('pestanas').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]');
    if (!b) return;
    A.vista = b.dataset.v;
    $('pestanas').querySelectorAll('button').forEach((x) => x.classList.toggle('activa', x === b));
    ['vivo', 'resultados', 'incidencias', 'examenes', 'profesores'].forEach((v) => { $('v-' + v).hidden = v !== A.vista; });
    if (A.vista === 'profesores') cargarProfesores(); else refrescar();
  });

  function pintarTodo() {
    pintarSelectores();
    pintarVivo();
    pintarResultados();
    pintarIncidencias();
    pintarExamenes();
  }

  function examenPorId(id) { return (A.datos.examenes || []).find((x) => x.examen_id === id) || {}; }

  function pintarSelectores() {
    const opts = A.datos.examenes.filter((x) => !x.archivado || x.examen_id === A.examenSel).map((x) => '<option value="' + esc(x.examen_id) + '">' + esc(x.titulo) + '</option>').join('');
    const s = $('sel-examen');
    if (s.dataset.opts !== opts) { s.innerHTML = opts; s.dataset.opts = opts; }
    s.value = A.examenSel;
    $('gen-examen').innerHTML = A.datos.examenes.filter((x) => x.activo).map((x) => '<option value="' + esc(x.examen_id) + '">' + esc(x.titulo) + '</option>').join('');
    const grupos = Array.from(new Set(A.datos.codigos.map((c) => c.grupo).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
    $('lista-grupos').innerHTML = grupos.map((g) => '<option value="' + esc(g) + '">').join('');
    const sr = $('sel-res-examen');
    const optsRes = '<option value="">Todos los exámenes</option>' + A.datos.examenes.filter((x) => A.datos.resultados.some((r) => r.examen_id === x.examen_id))
      .map((x) => '<option value="' + esc(x.examen_id) + '">' + esc(x.titulo) + (x.archivado ? ' (archivado)' : '') + '</option>').join('');
    if (sr.dataset.opts !== optsRes) { sr.innerHTML = optsRes; sr.dataset.opts = optsRes; }
    if (A.resExamen && !A.datos.resultados.some((r) => r.examen_id === A.resExamen)) A.resExamen = '';
    sr.value = A.resExamen;
    const selInc = $('sel-inc');
    const prev = selInc.value;
    const codigosConInc = Array.from(new Set(A.datos.incidencias.map((i) => i.codigo)));
    selInc.innerHTML = '<option value="">Todos los alumnos</option>' + codigosConInc.map((c) => {
      const i = A.datos.incidencias.find((x) => x.codigo === c);
      return '<option value="' + esc(c) + '">' + esc(c + (i && i.alumno ? ' · ' + i.alumno : '')) + '</option>';
    }).join('');
    selInc.value = codigosConInc.includes(prev) ? prev : '';
  }
  $('sel-examen').addEventListener('change', (e) => { A.examenSel = e.target.value; pintarVivo(); });
  $('chk-anulados').addEventListener('change', pintarVivo);

  // ───────────── En vivo ─────────────
  const ORDEN_ESTADO = { EN_CURSO: 0, DISPONIBLE: 1, ENVIADO: 2, ANULADO: 3 };

  function pintarVivo() {
    if (!A.datos) return;
    const ex = examenPorId(A.examenSel);
    let cods = A.datos.codigos.filter((c) => c.examen_id === A.examenSel);
    const k = { DISPONIBLE: 0, EN_CURSO: 0, ENVIADO: 0, bloqueados: 0 };
    cods.forEach((c) => { k[c.estado] = (k[c.estado] || 0) + 1; if (c.estado === 'EN_CURSO' && c.bloqueado) k.bloqueados++; });
    const advHoy = A.datos.incidencias.filter((i) => i.grave && cods.some((c) => c.codigo === i.codigo) && new Date(i.fecha).toDateString() === new Date().toDateString()).length;
    $('kpis').innerHTML = [
      [k.DISPONIBLE, 'Códigos disponibles', ''], [k.EN_CURSO, 'Contestando ahora', ''], [k.ENVIADO, 'Exámenes enviados', ''],
      [advHoy, 'Advertencias hoy', advHoy ? 'alerta' : ''], [k.bloqueados, 'Bloqueados', k.bloqueados ? 'alerta' : '']
    ].map((x) => '<div class="kpi ' + x[2] + '"><div class="n">' + x[0] + '</div><div class="l">' + x[1] + '</div></div>').join('');

    pintarSeguridadVivo(ex, cods);
    if (!$('chk-anulados').checked) cods = cods.filter((c) => c.estado !== 'ANULADO');
    cods.sort((a, b) => (ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado]) || (b.inicio - a.inicio) || (b.creado - a.creado));
    const total = ex.total_preguntas || 0;
    let html = '<thead><tr><th>Código</th><th>Estado</th><th>Alumno</th><th>Avance</th><th>Tiempo</th><th>Advertencias</th><th>Última señal</th><th></th></tr></thead><tbody>';
    if (!cods.length) html += '<tr><td colspan="8" class="vacio">No hay códigos para este examen. Usa «Generar códigos».</td></tr>';
    cods.forEach((c) => {
      const libre = c.seguridad === 'LIBRE' || (!c.seguridad && ex.seguridad === 'LIBRE');
      const estado = (c.estado === 'EN_CURSO' && libre ? '<span class="estado LIBRE" title="Sin candados: puede usar otros programas">🔓</span> ' : '') + (c.estado === 'EN_CURSO' && c.bloqueado ? '<span class="estado BLOQUEADO">BLOQUEADO</span>' : '<span class="estado ' + c.estado + '">' + c.estado.replace('_', ' ') + '</span>');
      const extra = [c.grupo ? 'Grupo ' + c.grupo : '', c.escuela, c.promedio ? 'Prom. ' + c.promedio : ''].filter(Boolean).join(' · ');
      const alumno = c.nombre ? '<b>' + esc(c.nombre + ' ' + c.apellidos) + '</b><div class="pequeno suave">' + esc(extra) + '</div>' : '<span class="suave">' + esc(c.grupo ? 'Grupo ' + c.grupo : (c.etiqueta || '—')) + '</span>';
      const avance = c.estado === 'EN_CURSO' || c.estado === 'ENVIADO'
        ? '<span class="mini-barra"><i style="width:' + (total ? Math.round(c.contestadas / total * 100) : 0) + '%"></i></span><span class="pequeno">' + c.contestadas + '/' + total + '</span>' : '';
      let adv = '<span class="puntos-adv">';
      for (let i = 0; i < (ex.max_advertencias || 3); i++) adv += '<i class="' + (i < c.advertencias ? 'on' : '') + '"></i>';
      adv += '</span>';
      const senal = c.estado === 'EN_CURSO' ? '<span data-senal="' + c.ultimo_contacto + '" class="pequeno"></span>' : (c.estado === 'ENVIADO' ? '<span class="pequeno suave">' + esc(MOTIVOS[c.motivo_envio] || '') + '</span>' : '');
      html += '<tr class="' + (c.estado === 'EN_CURSO' && (c.bloqueado || c.advertencias) ? 'resaltar' : '') + '">' +
        '<td class="mono"><b>' + esc(c.codigo) + '</b></td><td>' + estado + '</td><td>' + alumno + '</td><td>' + avance + '</td>' +
        '<td class="mono">' + (c.estado === 'EN_CURSO' ? '<span data-limite="' + c.limite + '"></span>' : (c.estado === 'ENVIADO' ? hora(c.enviado) : '')) + '</td>' +
        '<td>' + (c.estado === 'DISPONIBLE' ? '' : adv) + '</td><td>' + senal + '</td><td>' + menuAcciones(c) + '</td></tr>';
    });
    $('tabla-codigos').innerHTML = html + '</tbody>';
    // Si había un menú de acciones abierto, se mantiene abierto tras la actualización automática
    if (A.menuAbierto) {
      const b = $('tabla-codigos').querySelector('[data-menu="' + CSS.escape(A.menuAbierto) + '"]');
      if (b) b.nextElementSibling.hidden = false; else A.menuAbierto = null;
    }
    pintarVivoTiempos();
  }

  /** Barra para quitar o poner los candados en vivo (parte práctica). */
  function pintarSeguridadVivo(ex, cods) {
    const caja = $('vivo-seg');
    if (!ex) { caja.innerHTML = ''; return; }
    const efectiva = (c) => (c.seguridad === 'LIBRE' || c.seguridad === 'COMPLETA') ? c.seguridad : (ex.seguridad === 'LIBRE' ? 'LIBRE' : 'COMPLETA');
    const enCurso = cods.filter((c) => c.estado === 'EN_CURSO');
    const grupos = Array.from(new Set(cods.filter((c) => c.estado === 'EN_CURSO' || c.estado === 'DISPONIBLE').map((c) => c.grupo).filter(Boolean))).sort();
    const selAnt = $('vivo-seg-grupo') ? $('vivo-seg-grupo').value : '';
    const g = grupos.indexOf(selAnt) >= 0 ? selAnt : '';
    const delGrupo = enCurso.filter((c) => !g || c.grupo === g);
    const libres = delGrupo.filter((c) => efectiva(c) === 'LIBRE').length;
    const conCandado = delGrupo.length - libres;
    caja.innerHTML = '<div class="vivo-seg">' +
      '<b>Seguridad</b>' +
      '<span class="pequeno suave">El examen está configurado ' + (ex.seguridad === 'LIBRE' ? '🔓 sin candados' : '🔒 con candados') + '.</span>' +
      (enCurso.length ? '<span class="pequeno">Ahora: <b>' + conCandado + '</b> con candados · <b>' + libres + '</b> sin candados</span>' : '') +
      (grupos.length > 1 ? '<select class="entrada chica" id="vivo-seg-grupo" style="width:auto"><option value="">Todos los grupos</option>' + grupos.map((x) => '<option' + (x === g ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>' : '') +
      '<button class="btn secundario chico" data-seg="LIBRE"' + (delGrupo.length && !conCandado ? ' disabled' : '') + ' title="Para la parte práctica: el alumno podrá abrir Visual Studio Code u otros programas, y copiar y pegar">🔓 Quitar candados</button>' +
      '<button class="btn secundario chico" data-seg="COMPLETA"' + (delGrupo.length && !libres ? ' disabled' : '') + '>🔒 Poner candados</button></div>';
  }
  $('vivo-seg').addEventListener('change', (e) => { if (e.target.id === 'vivo-seg-grupo') pintarVivo(); });
  $('vivo-seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-seg]');
    if (!b) return;
    const modo = b.dataset.seg;
    const grupo = $('vivo-seg-grupo') ? $('vivo-seg-grupo').value : '';
    const quien = grupo ? 'los alumnos del grupo ' + grupo : 'todos los alumnos de este examen';
    confirmar(modo === 'LIBRE' ? 'Quitar candados' : 'Poner candados',
      modo === 'LIBRE'
        ? 'A ' + quien + ' (los que están contestando y los que aún no entran) se les quitarán los candados: podrán abrir otros programas, como Visual Studio Code, y copiar y pegar. Salir del examen ya no contará como advertencia. Les llega en menos de un minuto.'
        : 'A ' + quien + ' se les volverán a poner los candados: tendrán que regresar a pantalla completa y salir contará como advertencia. Les llega en menos de un minuto.',
      '', async () => {
        const r = await api('adminSeguridad', { examen_id: A.examenSel, grupo, modo });
        avisar((modo === 'LIBRE' ? 'Candados quitados' : 'Candados puestos') + ' · ' + r.alumnos + ' alumno(s) contestando ahora', 'ok', 6000);
        await refrescar();
      });
  });

  function pintarVivoTiempos() {
    document.querySelectorAll('[data-limite]').forEach((el) => {
      const resta = Number(el.dataset.limite) - Reloj.ahora();
      el.textContent = formatoTiempo(resta);
      el.style.color = resta < 5 * 60000 ? 'var(--peligro)' : '';
    });
    document.querySelectorAll('[data-senal]').forEach((el) => {
      const ms = Number(el.dataset.senal);
      el.textContent = haceCuanto(ms);
      const viejo = Reloj.ahora() - ms > 75000;
      el.style.color = viejo ? 'var(--aviso)' : '';
      el.title = viejo ? 'Hace rato que este equipo no se comunica (¿sin internet o cerró la página?)' : '';
    });
  }

  function menuAcciones(c) {
    const acc = [];
    if (c.estado === 'EN_CURSO') {
      if (c.bloqueado) acc.push(['desbloquear', 'Desbloquear examen']);
      acc.push(['agregarTiempo', 'Dar 10 minutos más']);
      if (c.advertencias > 0) acc.push(['perdonar', 'Quitar una advertencia']);
      acc.push(['liberar', 'Pasar a otro equipo']);
      acc.push(['forzarEnvio', 'Forzar envío', 'rojo']);
    }
    if (c.estado === 'ENVIADO') acc.push(['ver', 'Ver respuestas']);
    if (c.estado === 'DISPONIBLE' || c.estado === 'EN_CURSO') acc.push(['anular', 'Anular código', 'rojo']);
    if (c.estado !== 'DISPONIBLE') acc.push(['reiniciar', 'Reiniciar (borrar todo)', 'rojo']);
    if (sinUsar(c)) acc.push(['eliminarCodigo', 'Eliminar código', 'rojo']);
    if (!acc.length) return '';
    return '<div class="menu-acc"><button class="btn secundario chico" data-menu="' + esc(c.codigo) + '">Acciones ▾</button><div class="lista" hidden>' +
      acc.map((a) => '<button data-acc="' + a[0] + '" data-cod="' + esc(c.codigo) + '" class="' + (a[2] || '') + '">' + a[1] + '</button>').join('') + '</div></div>';
  }

  document.addEventListener('click', (e) => {
    const menu = e.target.closest('[data-menu]');
    document.querySelectorAll('.menu-acc .lista').forEach((l) => { if (!menu || l !== menu.nextElementSibling) l.hidden = true; });
    if (menu) {
      menu.nextElementSibling.hidden = !menu.nextElementSibling.hidden;
      A.menuAbierto = menu.nextElementSibling.hidden ? null : menu.dataset.menu;
      return;
    }
    A.menuAbierto = null;
    const b = e.target.closest('#tabla-codigos [data-acc]');
    if (b) accionCodigo(b.dataset.acc, b.dataset.cod);
  });

  const TEXTOS_ACC = {
    desbloquear: ['Desbloquear examen', 'El alumno podrá volver a su examen (tendrá que regresar a pantalla completa).', ''],
    agregarTiempo: ['Dar 10 minutos más', 'Se agregarán 10 minutos al tiempo de este alumno.', ''],
    perdonar: ['Quitar una advertencia', 'Úsalo si la salida no fue culpa del alumno (por ejemplo, una falla del equipo).', ''],
    liberar: ['Pasar a otro equipo', 'El alumno podrá entrar con el mismo código en otra computadora y continuar con sus respuestas y su tiempo. El equipo anterior queda desconectado.', ''],
    forzarEnvio: ['Forzar envío', 'El examen se enviará y calificará ahora con lo que haya guardado.', 'peligro'],
    anular: ['Anular código', 'El código ya no servirá. Si el alumno estaba contestando, se le cerrará el examen.', 'peligro'],
    reiniciar: ['Reiniciar código', 'Se BORRAN los datos, respuestas y calificación de este código, y queda como nuevo. Esto no se puede deshacer.', 'peligro']
  };

  function accionCodigo(acc, codigo) {
    if (acc === 'ver') { abrirDetalle(codigo); return; }
    if (acc === 'eliminarCodigo') {
      const c = A.datos.codigos.find((x) => x.codigo === codigo) || {};
      confirmar('Eliminar código · ' + codigo, 'El código desaparece de la lista y ya no servirá. Esto no se puede deshacer.', 'peligro', async () => {
        await api('codigosEliminar', { examen_id: c.examen_id, codigos: [codigo] });
        avisar('Código ' + codigo + ' eliminado', 'ok');
        refrescar();
      });
      return;
    }
    const t = TEXTOS_ACC[acc];
    const c = A.datos.codigos.find((x) => x.codigo === codigo) || {};
    confirmar(t[0] + ' · ' + codigo, (c.nombre ? c.nombre + ' ' + c.apellidos + '. ' : '') + t[1], t[2], async () => {
      await api('adminAccionCodigo', { codigo, accion: acc, minutos: 10 });
      avisar('Listo: ' + t[0].toLowerCase() + ' (' + codigo + ')', 'ok');
      refrescar();
    });
  }

  function confirmar(titulo, texto, tipo, alConfirmar) {
    $('conf-titulo').textContent = titulo;
    $('conf-texto').textContent = texto;
    $('conf-extra').innerHTML = '';
    const ok = $('conf-ok');
    ok.className = 'btn' + (tipo ? ' ' + tipo : '');
    ok.disabled = false;
    ok.textContent = 'Confirmar';
    ok.onclick = async () => {
      cargando(ok, true);
      try { await alConfirmar(); cerrarModal('m-confirmar'); } catch (err) { avisar(err.message, 'peligro', 5000); } finally { cargando(ok, false); }
    };
    $('m-confirmar').hidden = false;
  }

  function cerrarModal(id) { $(id).hidden = true; }
  document.querySelectorAll('.modal-fondo').forEach((m) => {
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-cerrar]')) m.hidden = true; });
  });

  // ───────────── Generar códigos ─────────────
  $('btn-generar').addEventListener('click', () => {
    $('gen-examen').value = A.examenSel;
    $('msg-generar').innerHTML = '';
    $('m-generar').hidden = false;
  });
  $('form-generar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btn-gen-ok');
    cargando(btn, true, 'Generando…');
    try {
      if (!$('gen-etiqueta').value.trim()) throw new Error('Escribe el grupo, ej. 3°B.');
      const r = await api('adminGenerarCodigos', { examen_id: $('gen-examen').value, cantidad: Number($('gen-cantidad').value), grupo: $('gen-etiqueta').value });
      cerrarModal('m-generar');
      A.ultimos = { codigos: r.codigos, examen: r.examen, etiqueta: r.grupo, examen_id: $('gen-examen').value };
      abrirHojaCodigos('nuevos');
      refrescar();
    } catch (err) {
      $('msg-generar').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    } finally { cargando(btn, false); }
  });
  $('btn-copiar').addEventListener('click', () => {
    const txt = A.ultimos.codigos.join('\n');
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => avisar('Códigos copiados', 'ok')).catch(() => avisar('No se pudo copiar; selecciónalos a mano.', 'peligro'));
  });
  // ───────────── Hoja de códigos para imprimir (PDF con líneas de corte) ─────────────
  // modo 'nuevos': los que se acaban de generar. modo 'disponibles': los que aún no se usan del examen elegido.
  function abrirHojaCodigos(modo) {
    $('msg-cod').innerHTML = '';
    try { $('cod-correo').value = localStorage.getItem('examenSeguro.correoImprimir') || ''; } catch (e) { /* */ }
    if (modo === 'disponibles') {
      const ex = examenPorId(A.examenSel);
      if (!ex) return;
      const libres = A.datos.codigos.filter((c) => c.examen_id === ex.examen_id && c.estado === 'DISPONIBLE');
      if (!libres.length) { avisar('Este examen no tiene códigos sin usar. Usa «+ Generar códigos».', '', 5000); return; }
      const grupos = Array.from(new Set(libres.map((c) => c.grupo || ''))).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
      $('cod-grupo').innerHTML = grupos.map((g) => '<option value="' + esc(g) + '">' + (g ? 'Grupo ' + esc(g) : 'Sin grupo') + ' (' + libres.filter((c) => (c.grupo || '') === g).length + ')</option>').join('') +
        (grupos.length > 1 ? '<option value="*">Todos los grupos (' + libres.length + ')</option>' : '');
      $('cod-grupo-caja').hidden = false;
      $('cod-titulo').textContent = 'Códigos sin usar';
      const pintar = () => {
        const g = $('cod-grupo').value;
        const sel = libres.filter((c) => g === '*' || (c.grupo || '') === g);
        A.ultimos = { codigos: sel.map((c) => c.codigo), examen: ex.titulo, etiqueta: g === '*' ? '' : g, examen_id: ex.examen_id };
        $('cod-examen').textContent = ex.titulo + ' · ' + sel.length + ' código' + (sel.length === 1 ? '' : 's') + ' sin usar';
        $('cod-lista').innerHTML = sel.map((c) => '<div>' + esc(c.codigo) + '</div>').join('');
      };
      $('cod-grupo').onchange = pintar;
      pintar();
    } else {
      $('cod-grupo-caja').hidden = true;
      $('cod-titulo').textContent = 'Códigos listos';
      $('cod-examen').textContent = A.ultimos.examen + ' · Grupo ' + A.ultimos.etiqueta + ' · ' + A.ultimos.codigos.length + ' código' + (A.ultimos.codigos.length === 1 ? '' : 's');
      $('cod-lista').innerHTML = A.ultimos.codigos.map((c) => '<div>' + esc(c) + '</div>').join('');
    }
    $('m-codigos').hidden = false;
  }
  $('btn-hoja-codigos').addEventListener('click', () => abrirHojaCodigos('disponibles'));

  // ───────────── Eliminar códigos generados de más (nunca usados) ─────────────
  function sinUsar(c) { return c.estado === 'DISPONIBLE' || (c.estado === 'ANULADO' && !c.inicio && !c.nombre); }
  const QC = { ex: null, libres: [], marcados: new Set() };
  function abrirQuitarCodigos() {
    const ex = examenPorId(A.examenSel);
    if (!ex || !ex.examen_id) return;
    const libres = A.datos.codigos.filter((c) => c.examen_id === ex.examen_id && sinUsar(c));
    if (!libres.length) { avisar('Este examen no tiene códigos sin usar.', '', 5000); return; }
    QC.ex = ex; QC.libres = libres; QC.marcados = new Set(libres.map((c) => c.codigo));
    const grupos = Array.from(new Set(libres.map((c) => c.grupo || ''))).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
    $('qc-grupo').innerHTML = (grupos.length > 1 ? '<option value="*">Todos los grupos (' + libres.length + ')</option>' : '') +
      grupos.map((g) => '<option value="' + esc(g) + '">' + (g ? 'Grupo ' + esc(g) : 'Sin grupo') + ' (' + libres.filter((c) => (c.grupo || '') === g).length + ')</option>').join('');
    $('qc-grupo-caja').hidden = grupos.length < 2 && !grupos[0];
    $('msg-qc').innerHTML = '';
    pintarQuitar();
    $('m-quitar').hidden = false;
  }
  function qcVisibles() { const g = $('qc-grupo').value; return QC.libres.filter((c) => !g || g === '*' || (c.grupo || '') === g); }
  function pintarQuitar() {
    const vis = qcVisibles();
    $('qc-examen').textContent = QC.ex.titulo + ' · ' + vis.length + ' código' + (vis.length === 1 ? '' : 's') + ' sin usar';
    $('qc-lista').innerHTML = vis.map((c) => '<label><input type="checkbox" data-qc="' + esc(c.codigo) + '"' + (QC.marcados.has(c.codigo) ? ' checked' : '') + '>' + esc(c.codigo) +
      (c.estado === 'ANULADO' ? ' <span class="pequeno suave">(anulado)</span>' : '') + '</label>').join('');
    qcBoton();
  }
  function qcSeleccion() { return qcVisibles().filter((c) => QC.marcados.has(c.codigo)); }
  function qcBoton() {
    const n = qcSeleccion().length, vis = qcVisibles();
    $('btn-qc-eliminar').textContent = 'Eliminar ' + n + ' código' + (n === 1 ? '' : 's');
    $('btn-qc-eliminar').disabled = !n;
    $('qc-todos').checked = n === vis.length;
  }
  $('qc-grupo').addEventListener('change', pintarQuitar);
  $('qc-lista').addEventListener('change', (e) => {
    const k = e.target.closest('[data-qc]'); if (!k) return;
    if (k.checked) QC.marcados.add(k.dataset.qc); else QC.marcados.delete(k.dataset.qc);
    qcBoton();
  });
  $('qc-todos').addEventListener('change', (e) => {
    qcVisibles().forEach((c) => { if (e.target.checked) QC.marcados.add(c.codigo); else QC.marcados.delete(c.codigo); });
    pintarQuitar();
  });
  $('btn-quitar-codigos').addEventListener('click', abrirQuitarCodigos);
  $('btn-qc-eliminar').addEventListener('click', async () => {
    const sel = qcSeleccion();
    if (!sel.length) return;
    const btn = $('btn-qc-eliminar');
    cargando(btn, true, 'Eliminando…');
    $('msg-qc').innerHTML = '';
    try {
      const r = await api('codigosEliminar', { examen_id: QC.ex.examen_id, codigos: sel.map((c) => c.codigo) }, { espera: 60000 });
      $('m-quitar').hidden = true;
      avisar(r.eliminados + ' código' + (r.eliminados === 1 ? '' : 's') + ' eliminado' + (r.eliminados === 1 ? '' : 's') +
        (r.omitidos ? ' · ' + r.omitidos + ' no, porque alguien ya lo' + (r.omitidos === 1 ? '' : 's') + ' empezó' : ''), 'ok', 6000);
      refrescar();
    } catch (err) {
      $('msg-qc').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    } finally { cargando(btn, false); qcBoton(); }
  });
  async function pdfHojaCodigos() {
    const ex = examenPorId(A.ultimos.examen_id) || {};
    const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const fm = String(ex.fecha_aplicacion || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    const fecha = fm ? Number(fm[3]) + ' de ' + MESES[Number(fm[2]) - 1] + ' de ' + fm[1] : '';
    const info = {
      titulo: ex.titulo || A.ultimos.examen, materia: ex.materia || '', tipo: TIPOS_EX[ex.tipo_examen] && ex.tipo_examen !== 'OTRO' ? TIPOS_EX[ex.tipo_examen] : '',
      grupo: A.ultimos.etiqueta || '', docente: ex.docente || ex.propietario_nombre || '', fecha, duracion: ex.duracion_min || '',
      url: new URL('./', location.href).href
    };
    const bytes = await window.GenPDF.hojaCodigos(info, A.ultimos.codigos);
    const nombre = ('Codigos - ' + info.titulo + (info.grupo ? ' - Grupo ' + info.grupo : '')).replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 120) + '.pdf';
    return { bytes, nombre, info };
  }
  $('btn-imprimir').addEventListener('click', async () => {
    const btn = $('btn-imprimir');
    const ventana = window.open('', '_blank');   // se abre ya (si no, el navegador la bloquea)
    cargando(btn, true, 'Preparando…');
    try {
      const { bytes, nombre } = await pdfHojaCodigos();
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      if (ventana) ventana.location.href = url;
      else { const a = document.createElement('a'); a.href = url; a.download = nombre; a.click(); }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (err) {
      if (ventana) ventana.close();
      $('msg-cod').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    } finally { cargando(btn, false); }
  });
  $('btn-cod-enviar').addEventListener('click', async () => {
    const para = $('cod-correo').value.trim().toLowerCase();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/.test(para)) { $('msg-cod').innerHTML = '<div class="mensaje error">Escribe un correo válido.</div>'; $('cod-correo').focus(); return; }
    const btn = $('btn-cod-enviar');
    cargando(btn, true, 'Enviando…');
    $('msg-cod').innerHTML = '';
    try {
      const { bytes, nombre } = await pdfHojaCodigos();
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      await api('codigosEnviar', { examen_id: A.ultimos.examen_id, grupo: A.ultimos.etiqueta, cantidad: A.ultimos.codigos.length, para, pdf: btoa(s), nombre_archivo: nombre }, { espera: 90000 });
      try { localStorage.setItem('examenSeguro.correoImprimir', para); } catch (e) { /* */ }
      $('msg-cod').innerHTML = '<div class="mensaje info">✓ Hoja enviada a <b>' + esc(para) + '</b>.</div>';
    } catch (err) {
      $('msg-cod').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    } finally { cargando(btn, false); }
  });

  // ───────────── Resultados ─────────────
  $('sel-res-examen').addEventListener('change', (e) => { A.resExamen = e.target.value; A.resGrupo = ''; A.resSel = new Set(); pintarResultados(); });
  $('sel-res-grupo').addEventListener('change', (e) => { A.resGrupo = e.target.value; A.resSel = new Set(); pintarResultados(); });
  $('btn-analisis').addEventListener('click', () => window.Analisis.abrir(A.resExamen, A.resGrupo));
  $('btn-pdfs').addEventListener('click', () => window.Analisis.pdf(A.resExamen, null, $('btn-pdfs'), A.resGrupo));
  $('btn-evidencias').addEventListener('click', () => window.Analisis.evidencias(A.resExamen));
  $('btn-correo-alumnos').addEventListener('click', () => abrirCorreo());
  $('btn-ia-abiertas').addEventListener('click', async () => {
    const btn = $('btn-ia-abiertas');
    cargando(btn, true, 'Calificando…');
    try {
      const r = await api('iaCalificarPendientes', { examen_id: A.resExamen }, { espera: 300000 });
      avisar(r.calificadas ? 'La IA calificó ' + r.calificadas + ' respuesta(s) abierta(s). Revísalas en «Revisar».' : 'No hubo respuestas pendientes que calificar (o la IA no respondió; intenta en unos minutos).', r.calificadas ? 'ok' : '', 7000);
      refrescar();
    } catch (err) { avisar(err.message, 'peligro', 6000); } finally { cargando(btn, false); }
  });
  function pintarResultados() {
    const porRevisar = A.datos.resultados.filter((r) => r.estado === 'POR_REVISAR').length;
    const delExamen = A.datos.resultados.filter((r) => !A.resExamen || r.examen_id === A.resExamen);
    const grupos = Array.from(new Set(delExamen.map((r) => r.grupo || ''))).filter(Boolean).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
    if (A.resGrupo && grupos.indexOf(A.resGrupo) < 0) A.resGrupo = '';
    const sg = $('sel-res-grupo');
    const optsG = '<option value="">Todos los grupos</option>' + grupos.map((g) => '<option value="' + esc(g) + '">Grupo ' + esc(g) + '</option>').join('');
    if (sg.dataset.opts !== optsG) { sg.innerHTML = optsG; sg.dataset.opts = optsG; }
    sg.value = A.resGrupo;
    sg.hidden = grupos.length < 2;
    const res = delExamen.filter((r) => !A.resGrupo || r.grupo === A.resGrupo)
      .sort((a, b) => A.resExamen ? (a.apellidos + a.nombre).localeCompare(b.apellidos + b.nombre, 'es') : b.enviado - a.enviado);
    $('btn-analisis').disabled = !A.resExamen;
    const pendientesEx = A.resExamen && delExamen.some((r) => r.estado === 'POR_REVISAR');
    $('btn-ia-abiertas').hidden = !(pendientesEx && A.datos.sesion && A.datos.sesion.iaCalifica);
    $('btn-pdfs').disabled = !A.resExamen;
    const tipoRes = A.resExamen ? (examenPorId(A.resExamen).tipo_examen || '') : '';
    $('btn-correo-alumnos').hidden = !(A.resExamen && /^PERIODO_/.test(tipoRes) && res.some((r) => r.correo));
    $('btn-paquete').hidden = !(A.resExamen && res.length && tipoRes !== 'ADMISION');
    $('cnt-revisar').hidden = !porRevisar;
    $('cnt-revisar').textContent = porRevisar;
    const conEscuela = res.some((r) => r.escuela);
    // Selección para eliminar (con un examen elegido o con todos; se limpia lo que ya no está en la lista)
    if (!A.resSel) A.resSel = new Set();
    const visibles = new Set(res.map(claveRes));
    A.resSel.forEach((c) => { if (!visibles.has(c)) A.resSel.delete(c); });
    const marcar = res.length > 0;
    $('btn-res-eliminar').hidden = !marcar;
    $('btn-res-eliminar').disabled = !A.resSel.size;
    $('btn-res-eliminar').textContent = '✕ Eliminar' + (A.resSel.size ? ' (' + A.resSel.size + ')' : '');
    const todos = marcar && A.resSel.size === res.length;
    let html = '<thead><tr>' + (marcar ? '<th class="col-sel"><input type="checkbox" id="res-sel-todos" title="Seleccionar todos los de la lista"' + (todos ? ' checked' : '') + '></th>' : '') + '<th>Alumno</th><th>Grupo</th>' + (conEscuela ? '<th>Escuela</th><th>Prom.</th>' : '') + '<th>Calificación</th><th>Puntos</th><th>Advert.</th><th>Envío</th><th>Estado</th><th></th></tr></thead><tbody>';
    if (!res.length) html += '<tr><td colspan="11" class="vacio">Aún no hay exámenes enviados.</td></tr>';
    res.forEach((r) => {
      html += '<tr' + (A.resSel.has(claveRes(r)) ? ' class="sel"' : '') + '>' +
        (marcar ? '<td class="col-sel"><input type="checkbox" data-sel="' + esc(claveRes(r)) + '"' + (A.resSel.has(claveRes(r)) ? ' checked' : '') + ' aria-label="Seleccionar"></td>' : '') + '<td><b>' + esc(r.nombre + ' ' + r.apellidos) + '</b><div class="pequeno suave mono">' + esc(r.codigo) + ' · ' + esc(r.examen) + '</div>' +
        (r.correo ? '<div class="pequeno suave" title="' + esc(r.correo) + '">' + (r.correo_enviado ? '✉️ Enviado ' + fechaHora(r.correo_enviado) : '✉️ ' + esc(r.correo)) + '</div>' : '') + '</td>' +
        '<td>' + esc(r.grupo || '—') + '</td>' + (conEscuela ? '<td>' + esc(r.escuela) + '</td><td>' + esc(r.promedio) + '</td>' : '') +
        '<td><span class="calif">' + r.calificacion.toFixed(1) + '</span></td>' +
        '<td>' + fmt(r.puntos) + ' / ' + fmt(r.puntos_max) + '<div class="pequeno suave">' + r.porcentaje + '%</div></td>' +
        '<td>' + (r.advertencias ? '<span class="inc-grave">' + r.advertencias + '</span>' : '0') + '</td>' +
        '<td class="pequeno">' + fechaHora(r.enviado) + '<div class="suave">' + esc(MOTIVOS[r.motivo_envio] || r.motivo_envio) + ' · ' + r.minutos_usados + ' min</div></td>' +
        '<td><span class="estado ' + r.estado + '">' + (r.estado === 'POR_REVISAR' ? 'POR REVISAR (' + r.por_revisar + ')' : 'COMPLETO') + '</span>' +
        (Number(r.revision_ia) ? '<div class="pequeno suave" title="Preguntas abiertas calificadas por la IA">🤖 ' + r.revision_ia + ' por IA</div>' : '') + '</td>' +
        '<td class="nowrap"><button class="btn secundario chico" data-ver="' + esc(r.codigo) + '">Revisar</button> ' +
        '<button class="btn secundario chico" data-pdf="' + esc(r.codigo) + '" data-ex="' + esc(r.examen_id) + '" title="Descargar su examen evaluado en PDF">PDF</button>' +
        (r.correo ? ' <button class="btn secundario chico" data-correo="' + esc(r.codigo) + '" title="' + (r.correo_enviado ? 'Volver a enviar' : 'Enviar') + ' su examen calificado a ' + esc(r.correo) + '">✉️</button>' : '') +
        ' <button class="btn chico btn-borrar" data-borrar="' + esc(r.codigo) + '" data-ex="' + esc(r.examen_id) + '" title="Eliminar este resultado" aria-label="Eliminar">✕</button></td></tr>';
    });
    $('tabla-resultados').innerHTML = html + '</tbody>';
  }
  const fmt = (n) => (Math.round(Number(n) * 10) / 10).toString();
  function claveRes(r) { return r.examen_id + '|' + r.codigo; }
  $('tabla-resultados').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ver]');
    if (b) { abrirDetalle(b.dataset.ver); return; }
    const p = e.target.closest('[data-pdf]');
    if (p) window.Analisis.pdf(p.dataset.ex, [p.dataset.pdf], p);
    const c = e.target.closest('[data-correo]');
    if (c) abrirCorreo(c.dataset.correo);
    const d = e.target.closest('[data-borrar]');
    if (d) { const r = A.datos.resultados.find((x) => x.codigo === d.dataset.borrar && x.examen_id === d.dataset.ex); if (r) eliminarResultados([r]); }
  });
  $('tabla-resultados').addEventListener('change', (e) => {
    if (e.target.id === 'res-sel-todos') {
      const cajas = $('tabla-resultados').querySelectorAll('[data-sel]');
      cajas.forEach((k) => { if (e.target.checked) A.resSel.add(k.dataset.sel); else A.resSel.delete(k.dataset.sel); });
      pintarResultados(); return;
    }
    const k = e.target.closest('[data-sel]');
    if (!k) return;
    if (k.checked) A.resSel.add(k.dataset.sel); else A.resSel.delete(k.dataset.sel);
    pintarResultados();
  });
  $('btn-res-eliminar').addEventListener('click', () => {
    const lista = A.datos.resultados.filter((r) => A.resSel.has(claveRes(r)));
    if (lista.length) eliminarResultados(lista);
  });

  // Elimina uno o varios resultados (de uno o varios exámenes): calificación, respuestas, incidencias y código. Sin deshacer.
  function eliminarResultados(lista) {
    const porExamen = {};
    lista.forEach((x) => { (porExamen[x.examen_id] = porExamen[x.examen_id] || []).push(x); });
    const exams = Object.keys(porExamen);
    const titulo = exams.length === 1 ? lista[0].examen : '';
    const varios = lista.length > 1;
    confirmar(varios ? 'Eliminar ' + lista.length + ' resultados' : 'Eliminar resultado', '', 'peligro', async () => {
      const conf = varios ? $('conf-escribe').value : '';
      let total = 0;
      try {
        for (const ex of exams) {
          const r = await api('resultadosEliminar', { examen_id: ex, codigos: porExamen[ex].map((x) => x.codigo), confirmacion: conf }, { espera: 120000 });
          total += r.eliminados;
          porExamen[ex].forEach((x) => A.resSel && A.resSel.delete(claveRes(x)));
        }
      } finally {
        if (total) avisar(total === 1 ? 'Resultado eliminado' : total + ' resultados eliminados', 'ok', 5000);
        refrescar();
      }
    });
    const nombres = lista.slice(0, 8).map((x) => '<li>' + esc(x.nombre + ' ' + x.apellidos) + ' <span class="suave">(' + esc((titulo ? '' : x.examen + ' · ') + (x.grupo || 'sin grupo')) + ' · ' + x.calificacion.toFixed(1) + ')</span></li>').join('') +
      (lista.length > 8 ? '<li class="suave">… y ' + (lista.length - 8) + ' más</li>' : '');
    $('conf-texto').innerHTML = (titulo ? 'Del examen <b>«' + esc(titulo) + '»</b> se borrará' : 'De <b>' + exams.length + ' exámenes</b> se borrará') + (varios ? 'n' : '') + ':<ul style="margin:8px 0 8px 18px">' + nombres + '</ul>' +
      'Con su <b>calificación, sus respuestas, sus incidencias y su código</b>. <b>No se puede deshacer.</b>' +
      '<br><br>Si necesitas conservar algo, antes descarga el CSV o sus PDF.';
    const okBtn = $('conf-ok');
    okBtn.textContent = varios ? 'Eliminar ' + lista.length : 'Eliminar';
    if (varios) {
      $('conf-extra').innerHTML = '<label class="pequeno" for="conf-escribe">Para confirmar, escribe <b>ELIMINAR</b>:</label>' +
        '<input class="entrada" id="conf-escribe" autocomplete="off" spellcheck="false" style="margin-top:6px">';
      okBtn.disabled = true;
      $('conf-escribe').addEventListener('input', (ev) => { okBtn.disabled = ev.target.value.trim().toUpperCase() !== 'ELIMINAR'; });
      setTimeout(() => $('conf-escribe').focus(), 50);
    }
  }

  // ───────────── Enviar exámenes calificados por correo ─────────────
  // Cada alumno recibe solo su PDF. El PDF se arma aquí (igual que «PDF de cada alumno») y lo manda el servidor.
  const CO = { lista: [], uno: '' };
  function candidatosCorreo() {
    return A.datos.resultados.filter((r) => r.examen_id === A.resExamen && (!A.resGrupo || r.grupo === A.resGrupo) && (!CO.uno || r.codigo === CO.uno));
  }
  function pintarCorreo() {
    const todos = candidatosCorreo();
    const reenviar = $('co-reenviar').checked;
    const sinCorreo = todos.filter((r) => !r.correo);
    const porRevisar = todos.filter((r) => r.correo && r.estado === 'POR_REVISAR');
    const yaEnviados = todos.filter((r) => r.correo && r.estado !== 'POR_REVISAR' && r.correo_enviado);
    CO.lista = todos.filter((r) => r.correo && r.estado !== 'POR_REVISAR' && (reenviar || !r.correo_enviado))
      .sort((a, b) => (a.apellidos + a.nombre).localeCompare(b.apellidos + b.nombre, 'es'));
    const li = (t, n, cls) => n ? '<li' + (cls ? ' class="' + cls + '"' : '') + '>' + t + '</li>' : '';
    $('co-resumen').innerHTML = (CO.uno && todos[0] ? '<p><b>' + esc(todos[0].nombre + ' ' + todos[0].apellidos) + '</b> · ' + esc(todos[0].correo || 'sin correo') + '</p>' : '') +
      '<ul class="pequeno" style="margin:8px 0 0 18px;line-height:1.7">' +
      li('<b>' + CO.lista.length + '</b> correo' + (CO.lista.length === 1 ? '' : 's') + ' por enviar', 1) +
      li(yaEnviados.length + ' ya enviado' + (yaEnviados.length === 1 ? '' : 's') + (reenviar ? ' (se volverán a enviar)' : ' (no se repiten)'), yaEnviados.length) +
      li(porRevisar.length + ' con respuestas por revisar: no se envían hasta que termines de calificarlos', porRevisar.length, 'texto-aviso') +
      li(sinCorreo.length + ' sin correo registrado', sinCorreo.length) + '</ul>' +
      '<p class="pequeno suave" id="co-cuota" style="margin-top:8px">' + (CO.cuota != null ? 'Correos disponibles hoy: ' + CO.cuota : 'Consultando correos disponibles…') + '</p>';
    $('co-reenviar-caja').hidden = !yaEnviados.length;
    $('co-ok').disabled = !CO.lista.length;
    $('co-ok').textContent = '📧 Enviar ' + (CO.lista.length || '') + ' correo' + (CO.lista.length === 1 ? '' : 's');
  }
  $('co-reenviar').addEventListener('change', pintarCorreo);
  async function abrirCorreo(uno) {
    if (!A.resExamen) return;
    CO.uno = uno || ''; CO.cuota = null;
    $('co-reenviar').checked = false;
    $('msg-co').innerHTML = '';
    pintarCorreo();
    $('m-correo').hidden = false;
    try { CO.cuota = (await api('correoEstado', {})).cuota; } catch (err) { $('msg-co').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>'; }
    if (!$('m-correo').hidden) pintarCorreo();
  }
  function aBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  $('co-ok').addEventListener('click', async () => {
    const lista = CO.lista.slice();
    if (!lista.length) return;
    if (CO.cuota != null && lista.length > CO.cuota) {
      $('msg-co').innerHTML = '<div class="mensaje aviso">Hoy solo quedan ' + CO.cuota + ' correos disponibles. Se enviarán los primeros ' + CO.cuota + '; el resto, mañana con este mismo botón.</div>';
    }
    const btn = $('co-ok');
    cargando(btn, true, 'Enviando…');
    $('co-cerrar').disabled = true;
    let enviados = 0;
    const fallas = [];
    try {
      for (let i = 0; i < lista.length; i += 8) {
        const lote = lista.slice(i, i + 8);
        const d = await api('examenReportes', { examen_id: A.resExamen, codigos: lote.map((r) => r.codigo) }, { espera: 90000 });
        const porCodigo = {};
        d.reportes.forEach((r) => { porCodigo[r.codigo] = r; });
        for (const r of lote) {
          $('msg-co').innerHTML = '<div class="mensaje info">Enviando ' + (enviados + fallas.length + 1) + ' de ' + lista.length + ': ' + esc(r.nombre + ' ' + r.apellidos) + '…</div>';
          try {
            const rep = porCodigo[r.codigo];
            if (!rep) throw new Error('No se encontró su examen.');
            const bytes = await window.GenPDF.examenEvaluado(d, rep);
            const nombre = 'Examen calificado - ' + d.examen.titulo + ' - ' + rep.alumno.apellidos + ' ' + rep.alumno.nombre;
            const x = await api('correoEnviar', { examen_id: A.resExamen, codigo: r.codigo, pdf: aBase64(bytes), nombre_archivo: nombre }, { espera: 90000 });
            r.correo_enviado = x.correo_enviado;
            CO.cuota = x.cuota;
            enviados++;
          } catch (err) {
            if (err.codigo === 'SIN_CUOTA' || err.codigo === 'SIN_CARTERO') throw err;
            fallas.push(r.nombre + ' ' + r.apellidos + ': ' + err.message);
          }
        }
      }
    } catch (err) {
      fallas.push(err.message);
    } finally {
      cargando(btn, false);
      $('co-cerrar').disabled = false;
      pintarResultados();
      pintarCorreo();
      $('msg-co').innerHTML = (enviados ? '<div class="mensaje info">✓ Se enviaron ' + enviados + ' correo' + (enviados === 1 ? '' : 's') + '.</div>' : '') +
        (fallas.length ? '<div class="mensaje error">No se pudo enviar:<br>' + fallas.map(esc).join('<br>') + '</div>' : '');
      if (enviados) avisar('Exámenes enviados por correo: ' + enviados, 'ok', 6000);
    }
  });

  // ───────────── Paquete ZIP de exámenes calificados (p. ej. semestral → subdirección) ─────────────
  // ZIP sin compresión (los PDF ya vienen comprimidos), con nombres en UTF-8.
  const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function armarZip(archivos) {
    const enc = new TextEncoder(), partes = [], central = [];
    const d = new Date(), hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let off = 0;
    for (const a of archivos) {
      const nom = enc.encode(a.nombre), datos = a.bytes, crc = crc32(datos);
      const loc = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, hora, 2], [12, dia, 2], [14, crc, 4], [18, datos.length, 4], [22, datos.length, 4], [26, nom.length, 2], [28, 0, 2]]
        .forEach(([o, v, n]) => n === 4 ? loc.setUint32(o, v, true) : loc.setUint16(o, v, true));
      const cen = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, hora, 2], [14, dia, 2], [16, crc, 4], [20, datos.length, 4], [24, datos.length, 4], [28, nom.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]]
        .forEach(([o, v, n]) => n === 4 ? cen.setUint32(o, v, true) : cen.setUint16(o, v, true));
      partes.push(new Uint8Array(loc.buffer), nom, datos);
      central.push(new Uint8Array(cen.buffer), nom);
      off += 30 + nom.length + datos.length;
    }
    const tamCen = central.reduce((s, x) => s + x.length, 0);
    const fin = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, archivos.length, 2], [10, archivos.length, 2], [12, tamCen, 4], [16, off, 4], [20, 0, 2]]
      .forEach(([o, v, n]) => n === 4 ? fin.setUint32(o, v, true) : fin.setUint16(o, v, true));
    const todo = partes.concat(central, [new Uint8Array(fin.buffer)]);
    const out = new Uint8Array(todo.reduce((s, x) => s + x.length, 0));
    let p = 0; todo.forEach((x) => { out.set(x, p); p += x.length; });
    return out;
  }
  const limpiaNombre = (t) => String(t).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110);
  const PQ = { lista: [], pendientes: 0, zips: null, clave: '' };
  function abrirPaquete() {
    const ex = examenPorId(A.resExamen);
    const todos = A.datos.resultados.filter((r) => r.examen_id === A.resExamen && (!A.resGrupo || r.grupo === A.resGrupo));
    PQ.lista = todos.filter((r) => r.estado !== 'POR_REVISAR').sort((a, b) => ((a.grupo || '') + a.apellidos + a.nombre).localeCompare((b.grupo || '') + b.apellidos + b.nombre, 'es', { numeric: true }));
    PQ.pendientes = todos.length - PQ.lista.length;
    const grupos = Array.from(new Set(PQ.lista.map((r) => r.grupo).filter(Boolean)));
    $('pq-examen').textContent = ex.titulo + (A.resGrupo ? ' · Grupo ' + A.resGrupo : '');
    $('pq-resumen').innerHTML = '<ul class="pequeno" style="margin:8px 0 0 18px;line-height:1.7"><li><b>' + PQ.lista.length + '</b>' + (PQ.lista.length === 1 ? ' examen' : ' exámenes') + ' calificado' + (PQ.lista.length === 1 ? '' : 's') + ' entran al ZIP</li>' +
      (PQ.pendientes ? '<li class="texto-aviso"><b>' + PQ.pendientes + ' NO entran</b> porque tienen respuestas por revisar (termina de calificarlos y vuelve a abrir esta ventana): ' +
        esc(todos.filter((r) => r.estado === 'POR_REVISAR').map((r) => r.nombre + ' ' + r.apellidos).join(', ')) + '</li>' : '') + '</ul>';
    let correoPq = '';
    try { correoPq = localStorage.getItem('examenSeguro.correoPaquete') || ''; } catch (e) { /* */ }
    $('pq-correo').value = correoPq || 'subdir.bachillerato@colegiolapaztijuana.edu.mx';
    const tipo = TIPOS_EX[ex.tipo_examen] && ex.tipo_examen !== 'OTRO' ? TIPOS_EX[ex.tipo_examen].toLowerCase() : 'examen';
    $('pq-mensaje').value = 'Buen día. Les envío los exámenes calificados del ' + tipo + ' de ' + (ex.materia || ex.titulo) +
      (grupos.length ? ' (grupo' + (grupos.length > 1 ? 's ' : ' ') + grupos.join(', ') + ')' : '') + ': ' + PQ.lista.length + ' alumno' + (PQ.lista.length === 1 ? '' : 's') + '.' +
      '\n\nAtentamente,\n' + ((A.datos.sesion && A.datos.sesion.nombre) || '');
    $('msg-pq').innerHTML = '';
    $('pq-ok').disabled = $('pq-descargar').disabled = !PQ.lista.length;
    $('m-paquete').hidden = false;
  }
  // Arma los ZIP (partes de ~15 MB como máximo) con un PDF por alumno + calificaciones.csv
  async function armarPaquetes() {
    const clave = A.resExamen + '|' + A.resGrupo + '|' + PQ.lista.map((r) => r.codigo).join(',');
    if (PQ.zips && PQ.clave === clave) return PQ.zips;
    // Todo debe caber en UN correo (~17 MB antes de codificar): cada PDF se hace con la calidad más alta que quepa en su parte.
    const ex = examenPorId(A.resExamen), LIM = 17 * 1024 * 1024;
    // Máx. ~450 KB por alumno aunque sean pocos: el ZIP sube más rápido desde el internet de la escuela.
    const porAlumno = Math.min(450 * 1024, Math.floor((LIM - 200 * 1024) / Math.max(1, PQ.lista.length)));
    const CALIDADES = [{ escala: 1.6, q: 0.72 }, { escala: 1.3, q: 0.6 }, { escala: 1.1, q: 0.5 }, { escala: 1, q: 0.4 }, { escala: 0.9, q: 0.35 }];
    let nivel = 0; // empieza en la calidad que le funcionó al alumno anterior (casi siempre pesan parecido)
    const base = limpiaNombre('Examenes calificados - ' + ex.titulo + (A.resGrupo ? ' - Grupo ' + A.resGrupo : ''));
    const cols = ['grupo', 'apellidos', 'nombre', 'codigo', 'calificacion', 'puntos', 'puntos_max', 'porcentaje', 'advertencias', 'motivo_envio'];
    const csv = '\ufeff' + [cols.join(',')].concat(PQ.lista.map((r) => cols.map((c) => '"' + String(r[c] == null ? '' : r[c]).replace(/"/g, '""') + '"').join(','))).join('\n');
    const grupos = [[{ nombre: 'Calificaciones.csv', bytes: new TextEncoder().encode(csv) }]];
    let tam = grupos[0][0].bytes.length, hechos = 0;
    const usados = new Set();
    for (let i = 0; i < PQ.lista.length; i += 8) {
      const lote = PQ.lista.slice(i, i + 8);
      const d = await api('examenReportes', { examen_id: A.resExamen, codigos: lote.map((r) => r.codigo) }, { espera: 90000 });
      const porCodigo = {};
      d.reportes.forEach((r) => { porCodigo[r.codigo] = r; });
      for (const r of lote) {
        $('msg-pq').innerHTML = '<div class="mensaje info">Preparando PDF ' + (++hechos) + ' de ' + PQ.lista.length + ': ' + esc(r.nombre + ' ' + r.apellidos) + '…</div>';
        const rep = porCodigo[r.codigo];
        if (!rep) continue;
        let bytes = await window.GenPDF.examenEvaluado(d, rep, undefined, CALIDADES[nivel]);
        while (bytes.length > porAlumno && nivel < CALIDADES.length - 1) {
          nivel++;
          bytes = await window.GenPDF.examenEvaluado(d, rep, undefined, CALIDADES[nivel]);
        }
        let nom = limpiaNombre((r.grupo ? r.grupo + ' - ' : '') + rep.alumno.apellidos + ' ' + rep.alumno.nombre);
        if (usados.has(nom)) nom += ' - ' + r.codigo;
        usados.add(nom);
        if (tam + bytes.length > LIM && grupos[grupos.length - 1].length) { grupos.push([]); tam = 0; }
        grupos[grupos.length - 1].push({ nombre: nom + '.pdf', bytes });
        tam += bytes.length;
      }
    }
    PQ.zips = grupos.map((g, i) => ({ nombre: base + (grupos.length > 1 ? ' - parte ' + (i + 1) + ' de ' + grupos.length : ''), bytes: armarZip(g), n: g.filter((x) => /\.pdf$/.test(x.nombre)).length }));
    PQ.clave = clave;
    return PQ.zips;
  }
  $('btn-paquete').addEventListener('click', abrirPaquete);
  $('pq-descargar').addEventListener('click', async () => {
    const btn = $('pq-descargar');
    cargando(btn, true, 'Preparando…');
    try {
      const zips = await armarPaquetes();
      zips.forEach((z) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([z.bytes], { type: 'application/zip' })); a.download = z.nombre + '.zip';
        document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      });
      $('msg-pq').innerHTML = '<div class="mensaje info">✓ Descargado' + (zips.length > 1 ? ' en ' + zips.length + ' partes' : '') + '.</div>';
    } catch (err) { $('msg-pq').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>'; }
    finally { cargando(btn, false); }
  });
  $('pq-ok').addEventListener('click', async () => {
    const para = $('pq-correo').value.trim().toLowerCase();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/.test(para)) { $('msg-pq').innerHTML = '<div class="mensaje error">Escribe un correo válido.</div>'; $('pq-correo').focus(); return; }
    const btn = $('pq-ok');
    cargando(btn, true, 'Preparando…');
    $('pq-cerrar').disabled = $('pq-descargar').disabled = true;
    let enviadas = 0;
    try {
      const zips = await armarPaquetes();
      try { localStorage.setItem('examenSeguro.correoPaquete', para); } catch (e) { /* */ }
      for (let i = 0; i < zips.length; i++) {
        $('msg-pq').innerHTML = '<div class="mensaje info">Enviando' + (zips.length > 1 ? ' parte ' + (i + 1) + ' de ' + zips.length : '') + '…</div>';
        await api('paqueteEnviar', { examen_id: A.resExamen, para, zip: aBase64(zips[i].bytes), nombre_archivo: zips[i].nombre, parte: i + 1, partes: zips.length,
          mensaje: $('pq-mensaje').value, resumen: zips[i].n + (zips[i].n === 1 ? ' examen' : ' exámenes') + ' en PDF' + (i === 0 ? ' y la lista de calificaciones (Calificaciones.csv)' : '') + '.' },
          { espera: 360000, reintentos: 0 }); // sin reintento automático: evita que el correo llegue dos veces
        enviadas++;
      }
      $('msg-pq').innerHTML = '<div class="mensaje info">✓ Enviado a <b>' + esc(para) + '</b>' + (zips.length > 1 ? ' en ' + zips.length + ' correos' : '') + '.</div>';
      avisar('ZIP enviado a ' + para, 'ok', 6000);
    } catch (err) {
      $('msg-pq').innerHTML = (enviadas ? '<div class="mensaje info">Se enviaron ' + enviadas + ' parte(s).</div>' : '') + '<div class="mensaje error">' + esc(err.message) +
        (err.red ? '<br>Es posible que el correo sí haya salido: antes de volver a enviarlo, confirma con quien lo recibe.' : '') + '</div>';
    } finally {
      cargando(btn, false);
      $('pq-cerrar').disabled = false; $('pq-descargar').disabled = !PQ.lista.length;
    }
  });

  $('btn-csv').addEventListener('click', () => {
    const cols = ['codigo', 'examen', 'grupo', 'nombre', 'apellidos', 'correo', 'escuela', 'promedio', 'calificacion', 'puntos', 'puntos_max', 'porcentaje', 'advertencias', 'motivo_envio', 'minutos_usados', 'estado'];
    const lista = A.datos.resultados.filter((r) => (!A.resExamen || r.examen_id === A.resExamen) && (!A.resGrupo || r.grupo === A.resGrupo));
    const filas = [cols.join(',')].concat(lista.map((r) => cols.map((c) => '"' + String(r[c] == null ? '' : r[c]).replace(/"/g, '""') + '"').join(',')));
    const blob = new Blob(['﻿' + filas.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'resultados-examen-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
  });

  // ───────────── Cajón: detalle y calificación ─────────────
  function abrirCajon(titulo, sub) {
    $('caj-titulo').textContent = titulo;
    $('caj-sub').textContent = sub || '';
    $('caj-cuerpo').innerHTML = '<p class="suave">Cargando…</p>';
    $('caj-pie').innerHTML = '';
    $('cajon').hidden = false; $('cajon-fondo').hidden = false;
  }
  function cerrarCajon() { $('cajon').hidden = true; $('cajon-fondo').hidden = true; }
  $('caj-cerrar').addEventListener('click', cerrarCajon);
  $('cajon-fondo').addEventListener('click', cerrarCajon);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { cerrarCajon(); document.querySelectorAll('.modal-fondo').forEach((m) => { m.hidden = true; }); } });

  function textoPseintCorrecta(t) {
    const i = String(t).lastIndexOf('\n\nPruebas:\n');
    if (i < 0) return /^Pruebas:\n/.test(t) ? '<div style="white-space:pre-wrap">' + esc(t) + '</div>' : bloqueCodigo(t, 'pseint');
    return bloqueCodigo(t.slice(0, i), 'pseint') + '<div style="white-space:pre-wrap">' + esc(t.slice(i + 2)) + '</div>';
  }
  function textoRespuesta(it, valor) {
    if (valor == null || String(valor).trim() === '') return '<span class="suave">— sin respuesta —</span>';
    const v = String(valor);
    if (it.tipo === 'numerica' || it.tipo === 'conjunto') {
      const r = it.tipo === 'numerica' ? leerNumero(v, true) : leerConjunto(v);
      const simple = /^-?\d+(\.\d+)?$/.test(v.trim());
      return '<span class="mono">' + esc(v) + '</span>' + (r && !simple ? ' &nbsp;→ ' + latex(r.tex) : (r ? '' : ' <span class="suave">(no se entiende)</span>'));
    }
    if (it.tipo === 'codigo') return bloqueCodigo(v, it.lenguaje);
    if (it.tipo === 'pseint') {
      const partes = String(v).split('\n\n— Pruebas —\n');
      return bloqueCodigo(partes[0], 'pseint') + (partes[1] ? '<div style="white-space:pre-wrap;margin-top:6px">' + esc(partes[1]) + '</div>' : '');
    }
    if (it.tipo === 'opcion') return formato(v);
    if (it.tipo === 'abierta' || ['completar', 'relacionar', 'crucigrama', 'clasificar', 'lista', 'ordenar'].indexOf(it.tipo) >= 0) return '<div style="white-space:pre-wrap">' + esc(v) + '</div>';
    return esc(v);
  }

  async function abrirDetalle(codigo) {
    abrirCajon('Revisión · ' + codigo, '');
    try {
      const d = await api('adminDetalle', { codigo });
      const r = d.resultado;
      $('caj-titulo').textContent = d.alumno.nombre + ' ' + d.alumno.apellidos;
      $('caj-sub').textContent = d.examen.titulo + ' · Código ' + codigo + (d.alumno.escuela ? ' · ' + d.alumno.escuela : '') + (d.alumno.promedio ? ' · Promedio ' + d.alumno.promedio : '');
      let html = '';
      let grupo = null;
      d.items.forEach((it) => {
        if (it.grupo !== grupo) { grupo = it.grupo; html += '<div class="titulo-grupo">' + esc(it.seccion) + ' — ' + esc(it.grupo) + '</div>'; }
        const editable = d.estado === 'ENVIADO';
        html += '<div class="item-rev ' + esc(it.resultado) + '"><div class="top"><div class="enun">' + (verInciso(it.inciso) ? '<b>' + esc(verInciso(it.inciso)) + '</b> ' : '') + (it.enunciado ? formato(it.enunciado) : '<span class="suave">' + ({ relacionar: 'Relacionar columnas', crucigrama: 'Crucigrama' }[it.tipo] || '') + '</span>') + '</div>' +
          '<div class="pts-in">' + (editable ? '<input type="number" min="0" max="' + it.puntos_max + '" step="0.5" value="' + it.puntos + '" data-pid="' + esc(it.pregunta_id) + '" data-orig="' + it.puntos + '">' : it.puntos) + ' / ' + it.puntos_max + '</div></div>' +
          (it.imagen_url ? '<img class="figura-rev" src="' + esc(it.imagen_url) + '" alt="Figura de la pregunta" loading="lazy">' : '') +
          '<div class="resp"><div><b>Respuesta del alumno</b>' + textoRespuesta(it, it.respuesta_alumno) + '</div>' +
          '<div><b>' + (it.tipo === 'abierta' || it.tipo === 'codigo' ? 'Guía para calificar' : 'Respuesta correcta') + '</b>' + (it.tipo === 'codigo' && it.respuesta_correcta ? bloqueCodigo(it.respuesta_correcta, it.lenguaje) : it.tipo === 'pseint' && it.respuesta_correcta ? textoPseintCorrecta(it.respuesta_correcta) : it.tipo === 'opcion' ? '<div>' + formato(it.respuesta_correcta) + '</div>' : '<div style="white-space:pre-wrap">' + esc(it.respuesta_correcta) + '</div>') + '</div></div>' +
          (it.nota ? '<div class="nota-ia">' + (it.revisado === 'IA' ? '🤖 <b>Calificada por la IA:</b> ' : '🤖 ') + esc(it.nota) + (it.revisado === 'IA' ? ' <span class="suave">(si no estás de acuerdo, cambia los puntos y guarda)</span>' : '') + '</div>' : '') +
          (it.resultado === 'POR_REVISAR' ? '<div class="pequeno" style="color:var(--aviso);margin-top:6px">Pendiente de calificar a mano</div>' : '') + '</div>';
      });
      if (r) {
        html += '<div class="campo" style="margin-top:18px"><label for="caj-coment">Comentario para el alumno (sale en su PDF)</label>' +
          '<textarea class="entrada" id="caj-coment" maxlength="1500" style="min-height:80px" placeholder="Ej. Repasa leyes de los exponentes.">' + esc(r.comentario || '') + '</textarea></div>';
      }
      $('caj-cuerpo').innerHTML = html;
      renderMate($('caj-cuerpo'));
      const pie = $('caj-pie');
      if (r) {
        pie.innerHTML = '<div><span class="calif" id="caj-calif">' + Number(r.calificacion).toFixed(1) + '</span> <span class="suave">· <span id="caj-puntos">' + fmt(r.puntos) + '</span> / ' + fmt(r.puntos_max) + ' puntos</span></div>' +
          '<div style="display:flex;gap:8px"><button class="btn secundario" id="btn-caj-pdf">PDF del alumno</button><button class="btn" id="btn-guardar-calif" disabled>Guardar</button></div>';
        const comentOrig = String(r.comentario || '');
        const revisar = () => {
          $('btn-guardar-calif').disabled = !$('caj-cuerpo').querySelector('input.cambiado') && $('caj-coment').value === comentOrig;
        };
        const inputs = $('caj-cuerpo').querySelectorAll('input[data-pid]');
        inputs.forEach((inp) => inp.addEventListener('input', () => {
          inp.classList.toggle('cambiado', Number(inp.value) !== Number(inp.dataset.orig));
          revisar();
        }));
        $('caj-coment').addEventListener('input', revisar);
        $('btn-caj-pdf').addEventListener('click', () => window.Analisis.pdf(d.examen.examen_id, [codigo], $('btn-caj-pdf')));
        $('btn-guardar-calif').addEventListener('click', async () => {
          const btn = $('btn-guardar-calif');
          const cambios = Array.from($('caj-cuerpo').querySelectorAll('input.cambiado')).map((i) => ({ pregunta_id: i.dataset.pid, puntos: Number(i.value) }));
          cargando(btn, true, 'Guardando…');
          try {
            await api('adminCalificar', { codigo, cambios, comentario: $('caj-coment').value });
            avisar('Calificación guardada', 'ok');
            await refrescar();
            abrirDetalle(codigo);
          } catch (err) { avisar(err.message, 'peligro', 5000); cargando(btn, false); }
        });
      } else {
        pie.innerHTML = '<span class="suave">El examen aún no se ha enviado; se muestran las respuestas guardadas hasta ahora.</span>';
      }
    } catch (err) {
      $('caj-cuerpo').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    }
  }

  // ───────────── Incidencias ─────────────
  $('sel-inc').addEventListener('change', pintarIncidencias);
  $('chk-graves').addEventListener('change', pintarIncidencias);
  function pintarIncidencias() {
    const filtro = $('sel-inc').value;
    const solo = $('chk-graves').checked;
    const lista = A.datos.incidencias.filter((i) => (!filtro || i.codigo === filtro) && (!solo || i.grave));
    const hoy = A.datos.incidencias.filter((i) => i.grave && new Date(i.fecha).toDateString() === new Date().toDateString()).length;
    $('cnt-inc').hidden = !hoy; $('cnt-inc').textContent = hoy;
    let html = '<thead><tr><th>Hora</th><th>Código</th><th>Alumno</th><th>Evento</th><th>Detalle</th><th>Advertencias</th><th></th></tr></thead><tbody>';
    if (!lista.length) html += '<tr><td colspan="7" class="vacio">Sin incidencias.</td></tr>';
    const conBotones = {}; // los botones van solo en el renglón más reciente de cada alumno que sigue contestando
    lista.forEach((i) => {
      let botones = '';
      if (!conBotones[i.codigo]) {
        conBotones[i.codigo] = true;
        const c = A.datos.codigos.find((x) => x.codigo === i.codigo);
        if (c && c.estado === 'EN_CURSO') {
          if (c.bloqueado) botones += '<button class="btn chico" data-inc-acc="desbloquear" data-cod="' + esc(c.codigo) + '">🔓 Desbloquear</button>';
          if (c.advertencias > 0) botones += '<button class="btn secundario chico" data-inc-acc="perdonar" data-cod="' + esc(c.codigo) + '" title="Si la salida no fue culpa del alumno">Quitar advertencia</button>';
        }
      }
      const t = TIPOS_INC[i.tipo] || [i.tipo, ''];
      html += '<tr class="' + (i.grave ? 'resaltar' : '') + '"><td class="mono pequeno">' + fechaHora(i.fecha) + ':' + String(new Date(i.fecha).getSeconds()).padStart(2, '0') + '</td>' +
        '<td class="mono">' + esc(i.codigo) + '</td><td>' + esc(i.alumno) + '</td>' +
        '<td class="' + (i.grave ? 'inc-grave' : '') + '">' + (i.grave ? '⚠ ' : '') + esc(t[0]) + '</td>' +
        '<td class="pequeno suave">' + esc(i.detalle) + '</td><td>' + (i.grave ? i.advertencias_total : '') + '</td>' +
        '<td class="inc-acc">' + botones + '</td></tr>';
    });
    $('tabla-inc').innerHTML = html + '</tbody>';
  }
  $('tabla-inc').addEventListener('click', (e) => {
    const b = e.target.closest('[data-inc-acc]');
    if (b) accionCodigo(b.dataset.incAcc, b.dataset.cod);
  });

  // ───────────── Exámenes ─────────────
  function pintarCarpetas() {
    const carpetas = (A.datos.carpetas || []).slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
    if (A.carpetaSel && A.carpetaSel !== '__sin' && A.carpetaSel !== '__arch' && !carpetas.some((c) => c.carpeta_id === A.carpetaSel)) A.carpetaSel = '';
    const vigentes = A.datos.examenes.filter((x) => !x.archivado);
    const archivados = A.datos.examenes.length - vigentes.length;
    if (A.carpetaSel === '__arch' && !archivados) A.carpetaSel = '';
    const cuenta = (id) => vigentes.filter((x) => (id === '__sin' ? !x.carpeta || !carpetas.some((c) => c.carpeta_id === x.carpeta) : x.carpeta === id)).length;
    const item = (id, ico, nombre, n, editable) => '<div class="carp' + (A.carpetaSel === id ? ' activa' : '') + '" data-carp="' + esc(id) + '"><span class="carp-ico">' + ico + '</span><span class="carp-nom">' + esc(nombre) + '</span><span class="carp-n">' + n + '</span>' +
      (editable ? '<span class="carp-acc"><button class="ico-btn" data-carp-acc="renombrar" data-id="' + esc(id) + '" title="Renombrar">✎</button><button class="ico-btn rojo" data-carp-acc="borrar" data-id="' + esc(id) + '" title="Eliminar carpeta">✕</button></span>' : '') + '</div>';
    let h = '<div class="carp-tit">Carpetas</div>' + item('', '🗂', 'Todos los exámenes', vigentes.length, false);
    carpetas.forEach((c) => { h += item(c.carpeta_id, '📁', c.nombre, cuenta(c.carpeta_id), true); });
    const sin = cuenta('__sin');
    if (carpetas.length && sin) h += item('__sin', '📄', 'Sin carpeta', sin, false);
    if (archivados) h += '<div class="carp-sep"></div>' + item('__arch', '📦', 'Archivados', archivados, false);
    h += '<button class="btn secundario chico bloque" data-carp-acc="nueva" style="margin-top:10px">+ Nueva carpeta</button>';
    $('carpetas-nav').innerHTML = h;
    const tipos = Object.keys(TIPOS_EX).filter((t) => A.datos.examenes.some((x) => x.tipo_examen === t));
    $('filtro-tipos').innerHTML = tipos.length > 1 ? '<button class="' + (!A.tipoSel ? 'activo' : '') + '" data-tipo-ex="">Todos</button>' +
      tipos.map((t) => '<button class="' + (A.tipoSel === t ? 'activo' : '') + '" data-tipo-ex="' + t + '">' + TIPOS_EX[t] + '</button>').join('') : '';
  }

  function pintarExamenes() {
    const admin = A.ses && A.ses.rol === 'admin';
    pintarCarpetas();
    const carpetas = A.datos.carpetas || [];
    const nombreCarpeta = (id) => (carpetas.find((c) => c.carpeta_id === id) || {}).nombre;
    if (A.tipoSel && !A.datos.examenes.some((x) => x.tipo_examen === A.tipoSel)) A.tipoSel = '';
    const lista = A.datos.examenes.filter((x) => {
      if (A.carpetaSel === '__arch') return !!x.archivado && (!A.tipoSel || x.tipo_examen === A.tipoSel);
      if (x.archivado) return false;
      if (A.tipoSel && x.tipo_examen !== A.tipoSel) return false;
      if (!A.carpetaSel) return true;
      if (A.carpetaSel === '__sin') return !x.carpeta || !nombreCarpeta(x.carpeta);
      return x.carpeta === A.carpetaSel;
    }).sort((a, b) => (b.actualizado || 0) - (a.actualizado || 0));
    if (!A.datos.examenes.length) {
      $('lista-examenes').innerHTML = '<div class="vacio-grande"><h3>Aún no tienes exámenes</h3><p class="suave">Crea uno desde cero o importa el que ya tienes en PDF o fotos.</p>' +
        '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button class="btn secundario" data-acc-ex="importar">✨ Importar con IA</button><button class="btn" data-acc-ex="nuevo">+ Nuevo examen</button></div></div>';
      return;
    }
    if (!lista.length && !A.carpetaSel && A.datos.examenes.every((x) => x.archivado)) {
      $('lista-examenes').innerHTML = '<div class="vacio-grande"><h3>Todos tus exámenes están archivados</h3><p class="suave">Los encuentras en «📦 Archivados», en la lista de carpetas.</p><button class="btn" data-acc-ex="nuevo">+ Nuevo examen</button></div>';
      return;
    }
    if (!lista.length) {
      $('lista-examenes').innerHTML = '<div class="vacio-grande"><h3>Esta carpeta está vacía</h3><p class="suave">Crea un examen aquí o mueve uno con el menú ⋯ de su tarjeta.</p><button class="btn" data-acc-ex="nuevo">+ Nuevo examen en esta carpeta</button></div>';
      return;
    }
    $('lista-examenes').innerHTML = lista.map((x) => {
      const n = A.datos.codigos.filter((c) => c.examen_id === x.examen_id);
      const enviados = n.filter((c) => c.estado === 'ENVIADO').length;
      const enCurso = n.filter((c) => c.estado === 'EN_CURSO').length;
      const id = esc(x.examen_id);
      const grupos = Array.from(new Set(n.map((c) => c.grupo).filter(Boolean)));
      return '<div class="tarjeta-ex"><div class="tx-cab"><div><span class="tipo-ex t-' + esc(x.tipo_examen) + '">' + esc(TIPOS_EX[x.tipo_examen] || '') + '</span>' + (x.seguridad === 'LIBRE' ? ' <span class="tipo-ex t-LIBRE" title="Examen práctico: el alumno puede usar otros programas">🔓 Sin candados</span>' : '') + '<h3>' + esc(x.titulo) + '</h3></div>' +
        (x.archivado ? '<span class="estado ARCHIVADO">📦 ARCHIVADO</span>' : x.activo ? '<span class="estado COMPLETO">ACTIVO</span>' : '<span class="estado ANULADO">INACTIVO</span>') + '</div>' +
        '<div class="suave pequeno">' + esc([x.materia, x.semestre ? 'Semestre ' + x.semestre : '', x.fecha_aplicacion ? 'Aplicación ' + x.fecha_aplicacion.split('-').reverse().join('/') : ''].filter(Boolean).join(' · ')) + (admin ? ' · <b>' + esc(x.propietario_nombre) + '</b>' : '') +
        (x.carpeta && nombreCarpeta(x.carpeta) && !A.carpetaSel ? ' · 📁 ' + esc(nombreCarpeta(x.carpeta)) : '') + '</div>' +
        '<div class="tx-datos"><span>📝 ' + x.total_preguntas + ' preguntas · ' + fmt(x.puntos_max) + ' pts</span><span>⏱ ' + x.duracion_min + ' min</span>' +
        '<span>🔑 ' + n.length + ' códigos' + (grupos.length ? ' · ' + esc(grupos.join(', ')) : '') + '</span><span>✅ ' + enviados + ' aplicados' + (enCurso ? ' · ' + enCurso + ' en curso' : '') + '</span></div>' +
        '<div class="tx-acc">' +
        '<button class="btn chico" data-acc-ex="editar" data-id="' + id + '">' + (x.usado ? 'Configurar' : 'Editar') + '</button>' +
        '<button class="btn secundario chico" data-acc-ex="probar" data-id="' + id + '" title="Contéstalo como alumno y mira cómo se califica">▶ Probar</button>' +
        (x.activo ? '<button class="btn secundario chico" data-acc-ex="codigos" data-id="' + id + '">Generar códigos</button>' : '') +
        (enviados ? '<button class="btn secundario chico" data-acc-ex="resultados" data-id="' + id + '">📊 Resultados</button>' : '') +
        '<div class="menu-acc"><button class="btn secundario chico" data-menu-ex>⋯</button><div class="lista" hidden>' +
        (enviados ? '<button data-acc-ex="analisis" data-id="' + id + '">📊 Análisis</button><button data-acc-ex="evidencias" data-id="' + id + '">📁 Evidencias</button>' : '') +
        '<button data-acc-ex="prev" data-id="' + id + '">Vista previa con respuestas</button>' +
        '<button data-acc-ex="revision" data-id="' + id + '">📄 PDF para revisión (coordinación)…</button>' +
        '<button data-acc-ex="mover" data-id="' + id + '">Mover a carpeta…</button>' +
        '<button data-acc-ex="duplicar" data-id="' + id + '">Duplicar</button>' +
        (x.archivado ? '' : '<button data-acc-ex="activo" data-id="' + id + '">' + (x.activo ? 'Desactivar' : 'Activar') + '</button>') +
        '<button data-acc-ex="archivar" data-id="' + id + '">' + (x.archivado ? '📤 Sacar del archivo' : '📦 Archivar') + '</button>' +
        (x.usado ? '<button class="rojo" data-acc-ex="eliminar-todo" data-id="' + id + '">🗑 Eliminar por completo…</button>' : '<button class="rojo" data-acc-ex="eliminar" data-id="' + id + '">🗑 Eliminar</button>') +
        '</div></div></div>' +
        (x.usado ? '<div class="pequeno suave" style="margin-top:8px">Ya se aplicó: sus preguntas quedan fijas. Para cambiarlas, duplícalo.</div>' : '') + '</div>';
    }).join('');
  }

  // Carpetas: elegir, crear, renombrar, borrar
  $('carpetas-nav').addEventListener('click', (e) => {
    const acc = e.target.closest('[data-carp-acc]');
    if (acc) {
      e.stopPropagation();
      const id = acc.dataset.id;
      const c = (A.datos.carpetas || []).find((x) => x.carpeta_id === id);
      if (acc.dataset.carpAcc === 'nueva' || acc.dataset.carpAcc === 'renombrar') {
        A.carpEdit = c || null;
        $('carp-titulo').textContent = c ? 'Renombrar carpeta' : 'Nueva carpeta';
        $('carp-nombre').value = c ? c.nombre : '';
        $('msg-carp').innerHTML = '';
        $('m-carpeta').hidden = false;
        setTimeout(() => $('carp-nombre').focus(), 50);
      } else if (acc.dataset.carpAcc === 'borrar') {
        confirmar('Eliminar carpeta', 'Se eliminará la carpeta «' + c.nombre + '». Sus exámenes NO se borran: quedan «sin carpeta».', 'peligro', async () => {
          await api('carpetaEliminar', { carpeta_id: id });
          A.carpetaSel = '';
          await refrescar();
        });
      }
      return;
    }
    const it = e.target.closest('[data-carp]');
    if (it) { A.carpetaSel = it.dataset.carp; pintarExamenes(); }
  });
  $('filtro-tipos').addEventListener('click', (e) => { const b = e.target.closest('[data-tipo-ex]'); if (b) { A.tipoSel = b.dataset.tipoEx; pintarExamenes(); } });
  $('form-carpeta').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btn-carp-ok');
    cargando(btn, true);
    try {
      const r = await api('carpetaGuardar', { carpeta: { carpeta_id: A.carpEdit ? A.carpEdit.carpeta_id : '', nombre: $('carp-nombre').value } });
      cerrarModal('m-carpeta');
      A.carpetaSel = r.carpeta_id;
      await refrescar();
    } catch (err) { $('msg-carp').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>'; } finally { cargando(btn, false); }
  });
  $('form-mover').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btn-mov-ok');
    cargando(btn, true);
    try {
      await api('examenMover', { examen_id: A.moverId, carpeta_id: $('mov-carpeta').value });
      cerrarModal('m-mover');
      avisar('Examen movido', 'ok');
      await refrescar();
    } catch (err) { avisar(err.message, 'peligro', 5000); } finally { cargando(btn, false); }
  });

  $('btn-nuevo-examen').addEventListener('click', () => window.Editor.nuevo());
  $('btn-semestral').addEventListener('click', () => window.Editor.semestral());
  $('btn-extraordinario').addEventListener('click', () => window.Editor.semestral('EXTRAORDINARIO'));
  $('btn-importar').addEventListener('click', () => window.Editor.importar());
  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-menu-ex]');
    document.querySelectorAll('#lista-examenes .lista').forEach((l) => { if (!m || l !== m.nextElementSibling) l.hidden = true; });
    if (m) {
      const l = m.nextElementSibling;
      l.hidden = !l.hidden;
      if (!l.hidden) {
        // Si no cabe hacia abajo, el menú se abre hacia arriba
        l.classList.remove('arriba');
        const r = l.getBoundingClientRect();
        if (r.bottom > window.innerHeight - 8 && m.getBoundingClientRect().top > r.height + 8) l.classList.add('arriba');
      }
      return;
    }
    const b = e.target.closest('[data-acc-ex]');
    if (!b) return;
    const id = b.dataset.id;
    const x = id ? examenPorId(id) : {};
    switch (b.dataset.accEx) {
      case 'nuevo': window.Editor.nuevo(); break;
      case 'importar': window.Editor.importar(); break;
      case 'editar': window.Editor.abrir(id); break;
      case 'prev': vistaPrevia(id); break;
      case 'revision': abrirRevision(id); break;
      case 'probar': window.Panel.probarComoAlumno(id); break;
      case 'analisis': window.Analisis.abrir(id); break;
      case 'evidencias': window.Analisis.evidencias(id); break;
      case 'resultados': {
        A.resExamen = id; A.resGrupo = '';
        $('pestanas').querySelector('[data-v="resultados"]').click();
        break;
      }
      case 'mover': {
        const carpetas = (A.datos.carpetas || []).filter((c) => !A.ses || A.ses.rol !== 'admin' || c.propietario === x.propietario);
        if (!carpetas.length) { avisar('Primero crea una carpeta con «+ Nueva carpeta».', 'peligro', 5000); break; }
        A.moverId = id;
        $('mov-examen').textContent = x.titulo;
        $('mov-carpeta').innerHTML = '<option value="">(Sin carpeta)</option>' + carpetas.map((c) => '<option value="' + esc(c.carpeta_id) + '">' + esc(c.nombre) + '</option>').join('');
        $('mov-carpeta').value = x.carpeta || '';
        $('m-mover').hidden = false;
        break;
      }
      case 'codigos': $('gen-examen').value = id; $('msg-generar').innerHTML = ''; $('m-generar').hidden = false; break;
      case 'duplicar':
        confirmar('Duplicar examen', 'Se creará una copia de «' + x.titulo + '» que podrás editar libremente.', '', async () => {
          const r = await api('examenDuplicar', { examen_id: id });
          await refrescar();
          window.Editor.abrir(r.examen_id);
        });
        break;
      case 'activo':
        (async () => {
          try {
            const d = await api('examenObtener', { examen_id: id });
            await api('examenGuardar', { examen: Object.assign({}, d.examen, { activo: !d.examen.activo }) });
            avisar(d.examen.activo ? 'Examen desactivado: ya no se puede presentar.' : 'Examen activado.', 'ok');
            refrescar();
          } catch (err) { avisar(err.message, 'peligro', 5000); }
        })();
        break;
      case 'archivar':
        (async () => {
          try {
            await api('examenArchivar', { examen_id: id, archivar: !x.archivado });
            avisar(x.archivado ? 'El examen volvió a «Mis exámenes» (sigue inactivo: actívalo para aplicarlo).' : 'Examen archivado y desactivado. Lo encuentras en «📦 Archivados»; sus resultados siguen disponibles.', 'ok', 6000);
            refrescar();
          } catch (err) { avisar(err.message, 'peligro', 5000); }
        })();
        break;
      case 'eliminar-todo': {
        const res = A.datos.resultados.filter((r) => r.examen_id === id).length;
        const cods = A.datos.codigos.filter((c) => c.examen_id === id).length;
        confirmar('Eliminar por completo', '', 'peligro', async () => {
          const r = await api('examenEliminar', { examen_id: id, completo: true, confirmacion: $('conf-escribe').value }, { espera: 120000 });
          avisar('Examen eliminado por completo · ' + r.borrado.resultados + ' resultado(s) y ' + r.borrado.respuestas + ' respuesta(s) borrados', 'ok', 7000);
          refrescar();
        });
        $('conf-texto').innerHTML = 'Se borrará <b>«' + esc(x.titulo) + '»</b> con <b>todo</b>: sus preguntas, ' + cods + ' código(s), <b>' + res + ' calificación(es) de alumnos</b>, sus respuestas, incidencias e imágenes. <b>No se puede deshacer.</b>' +
          '<br><br>Si necesitas guardar evidencias, primero descárgalas desde el menú ⋯ › 📁 Evidencias, o el CSV en Resultados. Si solo quieres quitarlo de la vista, mejor <b>📦 Archívalo</b>.';
        $('conf-extra').innerHTML = '<label class="pequeno" for="conf-escribe">Para confirmar, escribe el nombre del examen: <b>' + esc(x.titulo) + '</b></label>' +
          '<input class="entrada" id="conf-escribe" autocomplete="off" spellcheck="false" style="margin-top:6px">';
        const okBtn = $('conf-ok');
        const norm = (t) => String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();
        okBtn.disabled = true;
        okBtn.textContent = 'Eliminar para siempre';
        $('conf-escribe').addEventListener('input', (ev) => { okBtn.disabled = norm(ev.target.value) !== norm(x.titulo); });
        setTimeout(() => $('conf-escribe').focus(), 50);
        break;
      }
      case 'eliminar':
        confirmar('Eliminar examen', 'Se eliminará «' + x.titulo + '» con sus preguntas y sus códigos sin usar. Esto no se puede deshacer.', 'peligro', async () => {
          await api('examenEliminar', { examen_id: id });
          avisar('Examen eliminado', 'ok');
          refrescar();
        });
        break;
    }
  });

  // ───────────── Profesores (solo admin) ─────────────
  async function cargarProfesores() {
    $('tabla-prof').innerHTML = '<tbody><tr><td class="vacio">Cargando…</td></tr></tbody>';
    try {
      const d = await api('adminUsuarios', {});
      A.usuarios = d.usuarios;
      let html = '<thead><tr><th>Profesor</th><th>Usuario</th><th>Materia</th><th>Exámenes</th><th>Último acceso</th><th>Estado</th><th></th></tr></thead><tbody>' +
        '<tr><td><b>Administrador</b><div class="pequeno suave">Cuenta principal</div></td><td class="mono">admin</td><td></td><td></td><td></td><td><span class="estado EN_CURSO">SUPERUSUARIO</span></td><td></td></tr>';
      if (!d.usuarios.length) html += '<tr><td colspan="7" class="vacio">Aún no hay profesores. Usa «Nuevo profesor».</td></tr>';
      d.usuarios.forEach((u) => {
        html += '<tr><td><b>' + esc(u.nombre) + '</b><div class="pequeno suave">' + esc(u.correo || '') + '</div></td><td class="mono">' + esc(u.usuario) + '</td>' +
          '<td>' + esc(u.materia || '') + '</td><td>' + u.examenes + '</td><td class="pequeno">' + (u.ultimo_acceso ? fechaHora(u.ultimo_acceso) : '<span class="suave">Nunca</span>') + '</td>' +
          '<td>' + (u.activo ? '<span class="estado COMPLETO">ACTIVO</span>' : '<span class="estado ANULADO">INACTIVO</span>') +
          (u.superusuario ? ' <span class="estado EN_CURSO" title="Ve y administra todo">SUPERUSUARIO</span>' : '') + '</td>' +
          '<td class="nowrap"><button class="btn secundario chico" data-prof="editar" data-u="' + esc(u.usuario) + '">Editar</button> ' +
          '<button class="btn secundario chico" data-prof="clave" data-u="' + esc(u.usuario) + '">Nueva contraseña</button></td></tr>';
      });
      $('tabla-prof').innerHTML = html + '</tbody>';
    } catch (err) {
      $('tabla-prof').innerHTML = '<tbody><tr><td class="vacio">' + esc(err.message) + '</td></tr></tbody>';
    }
  }
  function abrirProfesor(u) {
    A.profEdit = u || null;
    $('prof-titulo').textContent = u ? 'Editar profesor' : 'Nuevo profesor';
    $('prof-nombre').value = u ? u.nombre : '';
    $('prof-usuario').value = u ? u.usuario : '';
    $('prof-usuario').disabled = !!u;
    $('prof-materia').value = u ? u.materia || '' : '';
    $('prof-correo').value = u ? u.correo || '' : '';
    $('prof-activo').checked = u ? u.activo : true;
    $('prof-super').checked = !!(u && u.superusuario);
    $('prof-activo-caja').hidden = !u;
    $('msg-prof').innerHTML = '';
    $('m-prof').hidden = false;
    setTimeout(() => $('prof-nombre').focus(), 50);
  }
  $('btn-nuevo-prof').addEventListener('click', () => abrirProfesor(null));
  $('prof-nombre').addEventListener('input', () => {
    if (A.profEdit || $('prof-usuario').dataset.tocado) return;
    const partes = $('prof-nombre').value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\s]/g, '').trim().split(/\s+/);
    $('prof-usuario').value = partes.length > 1 ? partes[0] + '.' + partes[partes.length > 2 ? partes.length - 2 : 1] : (partes[0] || '');
  });
  $('prof-usuario').addEventListener('input', (e) => { e.target.dataset.tocado = '1'; e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''); });
  $('form-prof').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btn-prof-ok');
    cargando(btn, true, 'Guardando…');
    try {
      const r = await api('adminUsuarioGuardar', {
        esNuevo: !A.profEdit,
        usuario: { usuario: $('prof-usuario').value, nombre: $('prof-nombre').value, materia: $('prof-materia').value, correo: $('prof-correo').value, activo: $('prof-activo').checked, superusuario: $('prof-super').checked }
      });
      cerrarModal('m-prof');
      delete $('prof-usuario').dataset.tocado;
      if (r.claveTemporal) mostrarAcceso(r.usuario, r.claveTemporal, $('prof-nombre').value);
      else avisar('Profesor actualizado', 'ok');
      cargarProfesores();
    } catch (err) {
      $('msg-prof').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    } finally { cargando(btn, false); }
  });
  $('tabla-prof').addEventListener('click', (e) => {
    const b = e.target.closest('[data-prof]');
    if (!b) return;
    const u = (A.usuarios || []).find((x) => x.usuario === b.dataset.u);
    if (b.dataset.prof === 'editar') { abrirProfesor(u); return; }
    confirmar('Nueva contraseña', 'Se generará una contraseña temporal para ' + u.nombre + '. La anterior dejará de funcionar.', '', async () => {
      const r = await api('adminUsuarioGuardar', { nuevaClave: true, usuario: u });
      mostrarAcceso(u.usuario, r.claveTemporal, u.nombre);
    });
  });
  function mostrarAcceso(usuario, clave, nombre) {
    $('tmp-texto').textContent = 'Hola ' + String(nombre || '').split(' ')[0] + ', estos son tus datos para el panel de exámenes:\n\n' +
      'Página: ' + new URL('admin.html', location.href).href + '\nUsuario: ' + usuario + '\nContraseña temporal: ' + clave + '\n\nAl entrar, cámbiala en «Cambiar contraseña».';
    $('m-temporal').hidden = false;
  }
  $('btn-tmp-copiar').addEventListener('click', () => {
    navigator.clipboard.writeText($('tmp-texto').textContent).then(() => avisar('Copiado', 'ok')).catch(() => avisar('Selecciona el texto y cópialo', 'peligro'));
  });

  // ───────────── Cambiar contraseña ─────────────
  // ───────────── Mi cuenta: correo de recuperación y contraseña ─────────────
  $('btn-clave').addEventListener('click', async () => {
    $('form-clave').reset(); $('msg-clave').innerHTML = '';
    $('cl-correo').value = ''; $('cl-correo').placeholder = 'Cargando…'; A.miCorreo = null;
    $('m-clave').hidden = false;
    try {
      A.miCorreo = (await api('miCorreo', {})).correo || '';
      if (!$('cl-correo').value) $('cl-correo').value = A.miCorreo;
      $('cl-correo').placeholder = 'ej. nombre@colegiolapaztijuana.edu.mx';
      if (!A.miCorreo) $('msg-clave').innerHTML = '<div class="mensaje aviso">Aún no tienes correo de recuperación. Agrégalo para poder restablecer tu contraseña si la olvidas.</div>';
    } catch (err) { $('cl-correo').placeholder = ''; }
  });
  $('form-clave').addEventListener('submit', async (e) => {
    e.preventDefault();
    const correo = $('cl-correo').value.trim().toLowerCase();
    const cambiaCorreo = A.miCorreo !== null && correo !== A.miCorreo;
    const cambiaClave = !!$('cl-nueva').value;
    const error = (t) => { $('msg-clave').innerHTML = '<div class="mensaje error">' + t + '</div>'; };
    if (!cambiaCorreo && !cambiaClave) return error('No hay cambios que guardar.');
    if (cambiaClave && $('cl-nueva').value !== $('cl-nueva2').value) return error('Las contraseñas nuevas no coinciden.');
    if (!$('cl-actual').value) { $('cl-actual').focus(); return error('Escribe tu contraseña actual para confirmar.'); }
    const btn = $('btn-clave-ok');
    cargando(btn, true);
    try {
      if (cambiaCorreo) { await api('miCorreo', { guardar: true, correo, actual: $('cl-actual').value }); A.miCorreo = correo; }
      if (cambiaClave) await api('cambiarClave', { actual: $('cl-actual').value, nueva: $('cl-nueva').value });
      cerrarModal('m-clave');
      avisar(cambiaClave && cambiaCorreo ? 'Correo y contraseña guardados' : cambiaClave ? 'Contraseña cambiada' : 'Correo guardado', 'ok');
    } catch (err) {
      $('msg-clave').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    } finally { cargando(btn, false); }
  });

  // ───────────── Examen para revisión: PDF con respuestas para la coordinación ─────────────
  const RV = { id: '', pdf: null };
  function abrirRevision(id) {
    RV.id = id; RV.pdf = null;
    $('rv-examen').textContent = examenPorId(id).titulo || '';
    $('msg-rv').innerHTML = '';
    try { $('rv-correo').value = localStorage.getItem('examenSeguro.correoRevision') || ''; } catch (e) { /* */ }
    $('m-revision').hidden = false;
  }
  async function pdfRevision() {
    if (RV.pdf && RV.pdf.id === RV.id) return RV.pdf;
    const d = await api('examenRevision', { examen_id: RV.id }, { espera: 90000 });
    const bytes = await window.GenPDF.examenRevision(d);
    RV.pdf = { id: RV.id, bytes, nombre: 'Examen para revision - ' + d.examen.titulo };
    return RV.pdf;
  }
  $('btn-rv-descargar').addEventListener('click', async () => {
    const btn = $('btn-rv-descargar');
    cargando(btn, true, 'Preparando…');
    $('msg-rv').innerHTML = '';
    try { const r = await pdfRevision(); window.GenPDF.descargar(r.bytes, r.nombre); }
    catch (err) { $('msg-rv').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>'; }
    finally { cargando(btn, false); }
  });
  $('btn-rv-enviar').addEventListener('click', async () => {
    const para = $('rv-correo').value.trim().toLowerCase();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/.test(para)) { $('msg-rv').innerHTML = '<div class="mensaje error">Escribe un correo válido.</div>'; $('rv-correo').focus(); return; }
    const btn = $('btn-rv-enviar');
    cargando(btn, true, 'Enviando…');
    $('msg-rv').innerHTML = '';
    try {
      const r = await pdfRevision();
      let s = '';
      for (let i = 0; i < r.bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, r.bytes.subarray(i, i + 0x8000));
      await api('examenRevisionEnviar', { examen_id: RV.id, para, pdf: btoa(s), nombre_archivo: r.nombre, mensaje: $('rv-mensaje').value }, { espera: 90000 });
      try { localStorage.setItem('examenSeguro.correoRevision', para); } catch (e) { /* */ }
      $('msg-rv').innerHTML = '<div class="mensaje info">✓ Enviado a <b>' + esc(para) + '</b>.</div>';
    } catch (err) {
      $('msg-rv').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    } finally { cargando(btn, false); }
  });

  async function vistaPrevia(id) {
    abrirCajon('Vista previa', 'Así se ve el examen; las respuestas correctas están marcadas en verde (el alumno no las ve).');
    try {
      const d = await api('adminVistaPrevia', { examen_id: id });
      $('caj-titulo').textContent = d.examen.titulo;
      let n = 0, html = '';
      d.grupos.forEach((g) => {
        html += '<div class="titulo-grupo">' + esc(g.seccion) + '</div><div class="item-rev"><b>' + esc(g.grupo) + '</b> <span class="suave pequeno">(' + g.puntos + ' pts)</span></div>';
        g.items.forEach((it) => {
          n++;
          let resp = '';
          if (it.tipo === 'opcion') {
            resp = '<div class="opciones" style="margin-top:8px">' + it.opciones.map((o) => '<div class="opcion ' + (o.id === it.respuesta.trim().toUpperCase() ? 'correcta-prev' : '') + '"><span class="letra">' + o.id + '</span><span>' + formato(o.texto) + '</span></div>').join('') + '</div>';
          } else {
            resp = '<div class="resp" style="grid-template-columns:1fr"><div><b>' + (it.tipo === 'abierta' || it.tipo === 'codigo' ? 'Guía para calificar' : 'Respuesta · tipo ' + it.tipo) + '</b>' + (it.tipo === 'codigo' ? bloqueCodigo(it.respuesta) : esc(it.respuesta)) + '</div></div>';
          }
          html += '<div class="item-rev"><div class="top"><div class="enun"><b>' + n + '. ' + esc(verInciso(it.inciso)) + '</b> ' + formato(it.enunciado) + '</div><div class="pequeno suave">' + it.puntos + (it.puntos === 1 ? ' pt' : ' pts') + '</div></div>' +
            (it.imagen ? '<img src="' + esc(it.imagen) + '" style="max-width:100%;margin-top:8px">' : '') + resp + '</div>';
        });
      });
      $('caj-cuerpo').innerHTML = html;
      renderMate($('caj-cuerpo'));
      $('caj-pie').innerHTML = '<span class="suave">' + n + ' preguntas · ' + d.examen.duracion_min + ' minutos</span>';
    } catch (err) {
      $('caj-cuerpo').innerHTML = '<div class="mensaje error">' + esc(err.message) + '</div>';
    }
  }

  // ───────────── Para editor.js y analisis.js ─────────────
  window.Panel = {
    A, api, refrescar, abrirCajon, cerrarCajon, confirmar, cerrarModal, vistaPrevia, textoRespuesta, fmt,
    probarComoAlumno(id) {
      try { localStorage.setItem('examenSeguro.admin.prueba', A.token); } catch (e) { /* */ }
      window.open('index.html?prueba=' + encodeURIComponent(id), '_blank');
    },
    abrirDetalle,
    mostrarPanel() { $('v-editor').hidden = true; $('v-panel').hidden = false; window.scrollTo(0, 0); },
    mostrarEditor() { $('v-panel').hidden = true; $('v-editor').hidden = false; window.scrollTo(0, 0); }
  };

  // ───────────── Inicio ─────────────
  A.token = sessionStorage.getItem(CLAVE_TOKEN) || '';
  try { $('in-usuario').value = localStorage.getItem('examenSeguro.usuario') || ''; } catch (e) { /* */ }
  if (A.token) entrar(); else setTimeout(() => ($('in-usuario').value ? $('in-clave') : $('in-usuario')).focus(), 50);
})();
