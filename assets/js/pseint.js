/**
 * Intérprete de pseudocódigo estilo PSeInt (perfil flexible, nivel bachillerato).
 * El mismo archivo corre en el navegador (botón ▶ Ejecutar) y en Apps Script (calificación con casos de prueba).
 *
 *   Algoritmo / Proceso … FinAlgoritmo      Definir a, b Como Entero|Real|Caracter|Logico
 *   Dimension v[10]                          Escribir "Hola ", x  [Sin Saltar]      Leer a, b
 *   a <- expr   (también = y :=)             Si … Entonces … SiNo … FinSi
 *   Segun x Hacer 1: … De Otro Modo: … FinSegun          Mientras … Hacer … FinMientras
 *   Repetir … Hasta Que …                    Para i <- 1 Hasta 10 Con Paso 1 Hacer … FinPara
 *   SubProceso / Funcion [r <-] nombre(a, b Por Referencia) … FinSubProceso
 *   Operadores: + - * / ^ % MOD  = <> < > <= >=  Y O NO (& | ~)
 *   Funciones: RC RAIZ ABS LN EXP SEN COS TAN ASEN ACOS ATAN TRUNC REDON AZAR ALEATORIO
 *              LONGITUD MAYUSCULAS MINUSCULAS SUBCADENA CONCATENAR CONVERTIRANUMERO CONVERTIRATEXTO
 */
var PseInt = (function () {
  'use strict';

  function base(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function falla(msg, linea) { const e = new Error(linea ? 'Línea ' + linea + ': ' + msg : msg); e.linea = linea || 0; e.esPs = true; return e; }

  // ───────────── Léxico ─────────────
  const OPS = ['<-', ':=', '<=', '>=', '<>', '!=', '==', '←', '=', '<', '>', '+', '-', '*', '/', '^', '%', '(', ')', '[', ']', ',', ':', '&', '|', '~', '!'];
  function tokens(codigo) {
    const src = String(codigo || '').replace(/\r\n?/g, '\n').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
    const out = [];
    let i = 0, l = 1;
    while (i < src.length) {
      const c = src[i];
      if (c === '\n' || c === ';') { out.push({ t: 'nl', l: l }); if (c === '\n') l++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\u00a0') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < src.length && src[j] !== c && src[j] !== '\n') j++;
        if (src[j] !== c) throw falla('falta cerrar las comillas ' + c, l);
        out.push({ t: 'str', v: src.slice(i + 1, j), l: l });
        i = j + 1; continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        const m = /^(\d*\.?\d+(?:[eE][+-]?\d+)?|\d+\.)/.exec(src.slice(i));
        out.push({ t: 'num', v: Number(m[0]), l: l });
        i += m[0].length; continue;
      }
      if (/[A-Za-z_À-ÿ]/.test(c)) {
        let j = i;
        while (j < src.length && /[A-Za-z0-9_À-ÿ]/.test(src[j])) j++;
        const v = src.slice(i, j);
        out.push({ t: 'id', v: v, b: base(v), l: l });
        i = j; continue;
      }
      const op = OPS.find(function (o) { return src.startsWith(o, i); });
      if (!op) throw falla('no entiendo el símbolo «' + c + '»', l);
      out.push({ t: 'op', v: op === '←' ? '<-' : op, l: l });
      i += op.length;
    }
    out.push({ t: 'nl', l: l }, { t: 'eof', l: l });
    return out;
  }

  // ───────────── Sintaxis ─────────────
  const TIPOS = { entero: 'entero', entera: 'entero', real: 'real', numero: 'real', numerico: 'real', numerica: 'real', flotante: 'real',
    caracter: 'texto', texto: 'texto', cadena: 'texto', logico: 'logico', logica: 'logico', booleano: 'logico' };
  const FINES = { si: 'finsi', mientras: 'finmientras', para: 'finpara', segun: 'finsegun', algoritmo: 'finalgoritmo', proceso: 'finproceso',
    subproceso: 'finsubproceso', funcion: 'finfuncion', subalgoritmo: 'finsubalgoritmo' };

  function analizar(codigo) {
    const T = tokens(codigo);
    // Si el alumno no escribió «Algoritmo … FinAlgoritmo» (ni subprocesos), se ejecuta igual
    if (!T.some(function (x) { return x.t === 'id' && ['algoritmo', 'proceso', 'subproceso', 'funcion', 'subalgoritmo'].indexOf(x.b) >= 0; }) &&
      T.some(function (x) { return x.t !== 'nl' && x.t !== 'eof'; })) {
      const fin = T[T.length - 1].l;
      T.splice(0, 0, { t: 'id', v: 'Algoritmo', b: 'algoritmo', l: 1 }, { t: 'id', v: 'sin_titulo', b: 'sin_titulo', l: 1 }, { t: 'nl', l: 1 });
      T.splice(T.length - 1, 0, { t: 'nl', l: fin }, { t: 'id', v: 'FinAlgoritmo', b: 'finalgoritmo', l: fin, sint: true }, { t: 'nl', l: fin });
    }
    let p = 0;
    const ver = function (k) { return T[p + (k || 0)]; };
    const es = function (b, k) { const x = ver(k); return x.t === 'id' && x.b === b; };
    const esOp = function (o, k) { const x = ver(k); return x.t === 'op' && x.v === o; };
    const linea = function () { return ver().l; };
    const saltaNl = function () { while (ver().t === 'nl') p++; };
    const exigeOp = function (o, que) { if (!esOp(o)) throw falla('se esperaba «' + o + '»' + (que ? ' ' + que : '') + mostrar(), linea()); p++; };
    const mostrar = function () { const x = ver(); return x.t === 'nl' || x.t === 'eof' ? ' (la línea terminó antes)' : ' y encontré «' + (x.t === 'str' ? '"' + x.v + '"' : x.v) + '»'; };
    const finLinea = function () {
      if (ver().t !== 'nl' && ver().t !== 'eof') throw falla('sobra «' + ver().v + '» al final de la instrucción', linea());
      saltaNl();
    };
    /** ¿Viene la palabra de cierre? Acepta «FinSi» y «Fin Si». */
    const esFin = function (fin) { return es(fin) || (es('fin') && ver(1).t === 'id' && 'fin' + ver(1).b === fin); };
    const comeFin = function (fin) { if (es(fin)) p++; else p += 2; };
    const abiertos = [];
    const abre = function (fin, nom, l) { abiertos.push({ fin: fin, nom: nom, l: l }); };

    function bloque(alto) {
      const lista = [];
      saltaNl();
      while (!alto()) {
        if (ver().t === 'eof') return lista;
        lista.push(instruccion());
        saltaNl();
      }
      return lista;
    }
    function hastaFin(fin, quien, l0) {
      abre(nombreFin(fin), quien, l0);
      const b = bloque(function () { return esFin(fin) || ver().t === 'eof'; });
      if (ver().t === 'eof') throw falla('falta «' + nombreFin(fin) + '» para cerrar el «' + quien + '» de la línea ' + l0, l0);
      comeFin(fin); finLinea(); abiertos.pop();
      return b;
    }

    function instruccion() {
      const x = ver(), l = x.l;
      if (x.t !== 'id') throw falla('no entiendo esta instrucción' + mostrar(), l);
      const k = x.b;
      if (k === 'definir') {
        p++;
        const nombres = listaNombres();
        if (!es('como')) throw falla('se esperaba «Como» y el tipo (Entero, Real, Caracter o Logico)', l);
        p++;
        const t = ver();
        if (t.t !== 'id' || !TIPOS[t.b]) throw falla('tipo desconocido; usa Entero, Real, Caracter o Logico', l);
        p++; finLinea();
        return { k: 'def', nombres: nombres, tipo: TIPOS[t.b], l: l };
      }
      if (k === 'dimension' || k === 'dimensionar') {
        p++;
        const arr = [];
        do {
          const n = nombre();
          const cierra = esOp('[') ? ']' : esOp('(') ? ')' : null;
          if (!cierra) throw falla('escribe el tamaño entre corchetes, ej. Dimension ' + n + '[10]', l);
          p++;
          const dims = [expr()];
          while (esOp(',')) { p++; dims.push(expr()); }
          exigeOp(cierra);
          arr.push({ nombre: n, dims: dims });
        } while (esOp(',') && ++p);
        finLinea();
        return { k: 'dim', arr: arr, l: l };
      }
      if (k === 'escribir' || k === 'imprimir' || k === 'mostrar') {
        p++;
        const partes = [];
        let salto = true;
        if (ver().t !== 'nl') {
          partes.push(expr());
          while (esOp(',')) { p++; partes.push(expr()); }
        }
        if (es('sin') && (ver(1).b === 'saltar' || ver(1).b === 'bajar')) { p += 2; salto = false; }
        else if (es('sinsaltar') || es('sinbajar')) { p++; salto = false; }
        finLinea();
        return { k: 'esc', partes: partes, salto: salto, l: l };
      }
      if (k === 'leer') {
        p++;
        const destinos = [destino()];
        while (esOp(',')) { p++; destinos.push(destino()); }
        finLinea();
        return { k: 'leer', destinos: destinos, l: l };
      }
      if (k === 'si') {
        p++;
        const cond = expr();
        saltaNl();
        if (!es('entonces')) throw falla('después de la condición del «Si» va «Entonces»' + mostrar(), l);
        p++;
        abre('FinSi', 'Si', l);
        const si = bloque(function () { return es('sino') || esFin('finsi') || ver().t === 'eof'; });
        let no = [];
        if (es('sino')) { p++; no = bloque(function () { return esFin('finsi') || ver().t === 'eof'; }); }
        if (ver().t === 'eof') throw falla('falta «FinSi» para cerrar el «Si» de la línea ' + l, l);
        comeFin('finsi'); finLinea(); abiertos.pop();
        return { k: 'si', cond: cond, si: si, no: no, l: l };
      }
      if (k === 'mientras') {
        p++;
        const cond = expr();
        if (!es('hacer')) throw falla('después de la condición del «Mientras» va «Hacer»' + mostrar(), l);
        p++;
        return { k: 'mientras', cond: cond, cuerpo: hastaFin('finmientras', 'Mientras', l), l: l };
      }
      if (k === 'repetir') {
        p++;
        abre('Hasta Que', 'Repetir', l);
        const cuerpo = bloque(function () { return (es('hasta') && ver(1).b === 'que') || (es('mientras') && ver(1).b === 'que') || ver().t === 'eof'; });
        if (ver().t === 'eof') throw falla('falta «Hasta Que» para cerrar el «Repetir» de la línea ' + l, l);
        const mientras = es('mientras');
        p += 2; abiertos.pop();
        const cond = expr(); finLinea();
        return { k: 'repetir', cuerpo: cuerpo, cond: cond, mientras: mientras, l: l };
      }
      if (k === 'para') {
        p++;
        const v = destino();
        if (!(esOp('<-') || esOp('=') || esOp(':='))) throw falla('en el «Para» va la variable, «<-» y el valor inicial, ej. Para i <- 1 Hasta 10 Hacer', l);
        p++;
        const desde = expr();
        if (!es('hasta')) throw falla('en el «Para» falta «Hasta»' + mostrar(), l);
        p++;
        const hasta = expr();
        let paso = null;
        if (es('con') && ver(1).b === 'paso') { p += 2; paso = expr(); }
        if (!es('hacer')) throw falla('en el «Para» falta «Hacer» al final' + mostrar(), l);
        p++;
        return { k: 'para', v: v, desde: desde, hasta: hasta, paso: paso, cuerpo: hastaFin('finpara', 'Para', l), l: l };
      }
      if (k === 'segun') {
        p++;
        const valor = expr();
        if (!es('hacer')) throw falla('después del «Segun» va la variable y «Hacer»' + mostrar(), l);
        p++; finLinea();
        abre('FinSegun', 'Segun', l);
        const casos = [];
        let otro = null;
        while (!esFin('finsegun')) {
          if (ver().t === 'eof') throw falla('falta «FinSegun» para cerrar el «Segun» de la línea ' + l, l);
          const lc = linea();
          let etiquetas = null;
          if (es('de') && ver(1).b === 'otro' && ver(2).b === 'modo') { p += 3; }
          else if (es('otro') && ver(1).b === 'modo') { p += 2; }
          else {
            etiquetas = [expr()];
            while (esOp(',') || es('o')) { p++; etiquetas.push(expr()); }
          }
          exigeOp(':', 'después de la opción del «Segun»');
          const cuerpo = [];
          if (ver().t !== 'nl') cuerpo.push(instruccion());
          saltaNl();
          while (!esFin('finsegun') && !esEtiquetaSegun() && ver().t !== 'eof') { cuerpo.push(instruccion()); saltaNl(); }
          if (etiquetas) casos.push({ etiquetas: etiquetas, cuerpo: cuerpo, l: lc }); else otro = cuerpo;
        }
        comeFin('finsegun'); finLinea(); abiertos.pop();
        return { k: 'segun', valor: valor, casos: casos, otro: otro, l: l };
      }
      if (k === 'limpiar' || k === 'borrar') { p++; if (es('pantalla')) p++; finLinea(); return { k: 'limpiar', l: l }; }
      if (k === 'esperar') { while (ver().t !== 'nl' && ver().t !== 'eof') p++; finLinea(); return { k: 'nada', l: l }; }
      if (FINES[k] || /^fin/.test(k) || k === 'sino' || k === 'entonces' || k === 'hacer' || (k === 'hasta' && ver(1).b === 'que')) {
        const a = abiertos[abiertos.length - 1];
        if (a) throw falla('falta «' + a.fin + '» para cerrar el «' + a.nom + '» de la línea ' + a.l + (x.sint ? ' (llegó al final del código)' : ' (antes de «' + x.v + (k === 'fin' ? ' ' + (ver(1).v || '') : '') + '»)'), a.l);
        throw falla('«' + x.v + '» está de más o en el lugar equivocado (revisa que cada bloque abra y cierre bien)', l);
      }
      // Asignación o llamada a un subproceso
      const ini = p;
      const d = destino();
      if (esOp('<-') || esOp('=') || esOp(':=')) {
        p++;
        const e = expr(); finLinea();
        return { k: 'asig', d: d, e: e, l: l };
      }
      p = ini;
      if (ver(1).t === 'nl' || ver(1).t === 'eof' || esOp('(', 1)) {
        const n = nombre();
        const args = [];
        if (esOp('(')) {
          p++;
          if (!esOp(')')) { args.push(expr()); while (esOp(',')) { p++; args.push(expr()); } }
          exigeOp(')');
        }
        finLinea();
        return { k: 'llamar', nombre: n, args: args, l: l };
      }
      throw falla('no entiendo la instrucción que empieza con «' + x.v + '» (para guardar un valor usa ' + x.v + ' <- …)', l);
    }

    function esEtiquetaSegun() {
      // Una línea dentro del Segun es opción si tiene «:» antes del fin de línea
      if (es('de') && ver(1).b === 'otro') return true;
      if (es('otro') && ver(1).b === 'modo') return true;
      for (let j = p; T[j].t !== 'nl' && T[j].t !== 'eof'; j++) {
        if (T[j].t === 'op' && T[j].v === ':') return true;
        if (T[j].t === 'op' && (T[j].v === '<-' || T[j].v === ':=')) return false;
      }
      return false;
    }
    function nombre() {
      const x = ver();
      if (x.t !== 'id') throw falla('se esperaba un nombre de variable' + mostrar(), x.l);
      p++;
      return x.b;
    }
    function listaNombres() { const n = [nombre()]; while (esOp(',')) { p++; n.push(nombre()); } return n; }
    function destino() {
      const l = linea();
      const n = nombre();
      if (esOp('[')) {
        p++;
        const idx = [expr()];
        while (esOp(',')) { p++; idx.push(expr()); }
        exigeOp(']');
        return { k: 'var', n: n, idx: idx, l: l };
      }
      return { k: 'var', n: n, l: l };
    }

    // Expresiones: O < Y < NO < relacionales < + - < * / MOD < ^ < signo
    function expr() { return eO(); }
    function eO() { let a = eY(); while (es('o') || esOp('|')) { const l = linea(); p++; a = { k: 'bin', op: 'o', a: a, b: eY(), l: l }; } return a; }
    function eY() { let a = eNo(); while (es('y') || esOp('&')) { const l = linea(); p++; a = { k: 'bin', op: 'y', a: a, b: eNo(), l: l }; } return a; }
    function eNo() { if (es('no') || esOp('~') || esOp('!')) { const l = linea(); p++; return { k: 'no', a: eNo(), l: l }; } return eRel(); }
    function eRel() {
      let a = eSuma();
      const x = ver();
      if (x.t === 'op' && ['=', '==', '<>', '!=', '<', '>', '<=', '>='].indexOf(x.v) >= 0) {
        p++;
        const op = x.v === '==' ? '=' : x.v === '!=' ? '<>' : x.v;
        a = { k: 'bin', op: op, a: a, b: eSuma(), l: x.l };
      }
      return a;
    }
    function eSuma() { let a = eMul(); while (esOp('+') || esOp('-')) { const x = ver(); p++; a = { k: 'bin', op: x.v, a: a, b: eMul(), l: x.l }; } return a; }
    function eMul() {
      let a = eSigno();
      while (esOp('*') || esOp('/') || esOp('%') || es('mod')) { const x = ver(); p++; a = { k: 'bin', op: x.v === '%' || x.b === 'mod' ? 'mod' : x.v, a: a, b: eSigno(), l: x.l }; }
      return a;
    }
    function eSigno() {
      if (esOp('-')) { const l = linea(); p++; return { k: 'neg', a: eSigno(), l: l }; }
      if (esOp('+')) { p++; return eSigno(); }
      return ePot();
    }
    function ePot() { const a = prim(); if (esOp('^')) { const l = linea(); p++; return { k: 'bin', op: '^', a: a, b: eSigno(), l: l }; } return a; }
    function prim() {
      const x = ver();
      if (x.t === 'num') { p++; return { k: 'lit', v: x.v }; }
      if (x.t === 'str') { p++; return { k: 'lit', v: x.v }; }
      if (esOp('(')) { p++; const e = expr(); exigeOp(')', 'para cerrar el paréntesis'); return e; }
      if (x.t === 'id') {
        if (x.b === 'verdadero') { p++; return { k: 'lit', v: true }; }
        if (x.b === 'falso') { p++; return { k: 'lit', v: false }; }
        if (esOp('(', 1)) {
          p += 2;
          const args = [];
          if (!esOp(')')) { args.push(expr()); while (esOp(',')) { p++; args.push(expr()); } }
          exigeOp(')', 'para cerrar los paréntesis de ' + x.v);
          return { k: 'fn', n: x.b, nom: x.v, args: args, l: x.l };
        }
        if (x.b === 'pi' && !esOp('[', 1)) { p++; return { k: 'lit', v: Math.PI }; }
        return destino();
      }
      throw falla('falta un valor o una variable' + mostrar(), x.l);
    }

    // Programa: subprocesos + un Algoritmo/Proceso
    const subs = {};
    let principal = null;
    saltaNl();
    while (ver().t !== 'eof') {
      const x = ver(), l = x.l;
      if (es('algoritmo') || es('proceso')) {
        if (principal) throw falla('solo puede haber un «Algoritmo»', l);
        const abre = x.b;
        p++;
        if (ver().t === 'id') p++;
        finLinea();
        const fin = FINES[abre];
        const cuerpo = bloque(function () { return esFin(fin) || esFin(abre === 'proceso' ? 'finalgoritmo' : 'finproceso') || ver().t === 'eof'; });
        if (ver().t === 'eof') throw falla('falta «' + nombreFin(fin) + '» al final del algoritmo', l);
        if (es('fin')) p += 2; else p++;
        finLinea();
        principal = cuerpo;
      } else if (es('subproceso') || es('funcion') || es('subalgoritmo')) {
        const abre = x.b;
        p++;
        let ret = null;
        if (esOp('<-', 1) || esOp('=', 1)) { ret = nombre(); p++; }
        const n = nombre();
        const params = [];
        if (esOp('(')) {
          p++;
          while (!esOp(')')) {
            const pn = nombre();
            let ref = false;
            if (es('por') && (ver(1).b === 'referencia' || ver(1).b === 'valor')) { ref = ver(1).b === 'referencia'; p += 2; }
            params.push({ n: pn, ref: ref });
            if (esOp(',')) p++; else break;
          }
          exigeOp(')');
        }
        finLinea();
        subs[n] = { ret: ret, params: params, cuerpo: hastaFin(FINES[abre], x.v, l), l: l };
      } else if (principal === null && !subs.__sinCabecera) {
        throw falla('el algoritmo debe empezar con «Algoritmo nombre» y terminar con «FinAlgoritmo»', l);
      } else {
        throw falla('«' + (x.v || '') + '» está fuera del algoritmo (después de FinAlgoritmo)', l);
      }
      saltaNl();
    }
    if (!principal) throw falla('falta «Algoritmo nombre» … «FinAlgoritmo»', 1);
    return { principal: principal, subs: subs };
  }
  function nombreFin(f) { return { finsi: 'FinSi', finmientras: 'FinMientras', finpara: 'FinPara', finsegun: 'FinSegun', finalgoritmo: 'FinAlgoritmo',
    finproceso: 'FinProceso', finsubproceso: 'FinSubProceso', finfuncion: 'FinFuncion', finsubalgoritmo: 'FinSubAlgoritmo' }[f] || f; }

  // ───────────── Ejecución (generadores: se detienen en cada «Leer») ─────────────
  function texto(v) {
    if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
    if (typeof v === 'number') {
      if (!isFinite(v)) return v > 0 ? 'Infinito' : v < 0 ? '-Infinito' : 'Indefinido';
      if (Number.isInteger(v)) return String(v);
      return String(parseFloat(v.toFixed(10)));
    }
    return String(v);
  }
  function tipoDe(v) { return typeof v === 'number' ? 'número' : typeof v === 'boolean' ? 'lógico' : 'texto'; }

  function crearMaquina(prog, opciones) {
    const limite = (opciones && opciones.limite) || 200000;
    let pasos = 0, profundidad = 0;
    const paso = function (l) { if (++pasos > limite) throw falla('el algoritmo tardó demasiado: revisa que tus ciclos terminen (¿una condición que nunca cambia?)', l); };

    function nuevoAmbito() { return { vars: Object.create(null) }; }
    function celda(amb, n, l, crear) {
      let c = amb.vars[n];
      if (!c) {
        if (!crear) throw falla('la variable «' + n + '» no tiene valor todavía (¿olvidaste Leerla o asignarle algo?)', l);
        c = amb.vars[n] = { v: undefined, tipo: null };
      }
      return c;
    }
    function ajustar(c, v, n, l) {
      if (c.tipo === 'entero' || c.tipo === 'real') {
        if (typeof v !== 'number') throw falla('«' + n + '» es numérica y le quieres guardar un ' + tipoDe(v), l);
        return c.tipo === 'entero' ? Math.trunc(v) : v;
      }
      if (c.tipo === 'texto') return typeof v === 'string' ? v : texto(v);
      if (c.tipo === 'logico' && typeof v !== 'boolean') throw falla('«' + n + '» es lógica (VERDADERO/FALSO) y le quieres guardar un ' + tipoDe(v), l);
      return v;
    }
    function* indices(d, amb) {
      const r = [];
      for (const e of d.idx) {
        const v = yield* ev(e, amb);
        if (typeof v !== 'number') throw falla('el índice de «' + d.n + '» debe ser un número', d.l);
        r.push(Math.trunc(v));
      }
      return r;
    }
    function posArreglo(c, idx, d) {
      if (!c.arr) throw falla('«' + d.n + '» no es un arreglo (usa Dimension ' + d.n + '[tamaño])', d.l);
      if (idx.length !== c.dims.length) throw falla('«' + d.n + '» tiene ' + c.dims.length + ' dimensión(es)', d.l);
      let k = 0;
      for (let i = 0; i < idx.length; i++) {
        if (idx[i] < 0 || idx[i] > c.dims[i]) throw falla('índice fuera de rango en «' + d.n + '» (' + idx[i] + '; el tamaño es ' + c.dims[i] + ')', d.l);
        k = k * (c.dims[i] + 1) + idx[i];
      }
      return k;
    }
    function* guardar(d, v, amb) {
      const c = celda(amb, d.n, d.l, !d.idx);
      if (d.idx) {
        const k = posArreglo(c, yield* indices(d, amb), d);
        c.datos[k] = ajustar(c, v, d.n, d.l);
      } else {
        if (c.arr) throw falla('«' + d.n + '» es un arreglo: indica la posición, ej. ' + d.n + '[1]', d.l);
        c.v = ajustar(c, v, d.n, d.l);
      }
    }
    function* leerVar(d, amb) {
      const c = celda(amb, d.n, d.l, false);
      if (d.idx) {
        const k = posArreglo(c, yield* indices(d, amb), d);
        if (c.datos[k] === undefined) throw falla('«' + d.n + '[' + (yield* indices(d, amb)).join(',') + ']» no tiene valor todavía', d.l);
        return c.datos[k];
      }
      if (c.arr) throw falla('«' + d.n + '» es un arreglo: indica la posición, ej. ' + d.n + '[1]', d.l);
      if (c.v === undefined) throw falla('la variable «' + d.n + '» no tiene valor todavía (¿olvidaste Leerla o asignarle algo?)', d.l);
      return c.v;
    }
    const num = function (v, l, que) { if (typeof v !== 'number') throw falla((que || 'la operación') + ' necesita números y recibió ' + tipoDe(v), l); return v; };
    const log = function (v, l, que) { if (typeof v !== 'boolean') throw falla((que || 'la condición') + ' debe ser VERDADERO o FALSO (una comparación como x > 5)', l); return v; };

    function* ev(e, amb) {
      switch (e.k) {
        case 'lit': return e.v;
        case 'var': return yield* leerVar(e, amb);
        case 'neg': return -num(yield* ev(e.a, amb), e.l, 'el signo menos');
        case 'no': return !log(yield* ev(e.a, amb), e.l, 'NO');
        case 'bin': {
          if (e.op === 'y') { if (!log(yield* ev(e.a, amb), e.l, 'Y')) return false; return log(yield* ev(e.b, amb), e.l, 'Y'); }
          if (e.op === 'o') { if (log(yield* ev(e.a, amb), e.l, 'O')) return true; return log(yield* ev(e.b, amb), e.l, 'O'); }
          const a = yield* ev(e.a, amb), b = yield* ev(e.b, amb);
          switch (e.op) {
            case '+':
              if (typeof a === 'string' || typeof b === 'string') return texto(a) + texto(b);
              return num(a, e.l, 'la suma') + num(b, e.l, 'la suma');
            case '-': return num(a, e.l, 'la resta') - num(b, e.l, 'la resta');
            case '*': return num(a, e.l, 'la multiplicación') * num(b, e.l, 'la multiplicación');
            case '/': if (num(b, e.l, 'la división') === 0) throw falla('división entre cero', e.l); return num(a, e.l, 'la división') / b;
            case 'mod': if (num(b, e.l, 'MOD') === 0) throw falla('MOD entre cero', e.l); return num(a, e.l, 'MOD') % b;
            case '^': return Math.pow(num(a, e.l, 'la potencia'), num(b, e.l, 'la potencia'));
            default: {
              if (typeof a !== typeof b) throw falla('no se puede comparar un ' + tipoDe(a) + ' con un ' + tipoDe(b), e.l);
              const x = typeof a === 'string' ? a.toLowerCase() : a, y = typeof b === 'string' ? b.toLowerCase() : b;
              switch (e.op) {
                case '=': return x === y || (typeof x === 'number' && Math.abs(x - y) < 1e-12);
                case '<>': return !(x === y || (typeof x === 'number' && Math.abs(x - y) < 1e-12));
                case '<': return x < y; case '>': return x > y; case '<=': return x <= y; case '>=': return x >= y;
              }
            }
          }
          break;
        }
        case 'fn': {
          const sub = prog.subs[e.n];
          if (sub) {
            if (!sub.ret) throw falla('«' + e.nom + '» no devuelve un valor (es un SubProceso sin «variable <-»)', e.l);
            return yield* llamar(sub, e.nom, e.args, amb, e.l);
          }
          const args = [];
          for (const a of e.args) args.push(yield* ev(a, amb));
          return funcion(e.n, e.nom, args, e.l);
        }
      }
      throw falla('expresión desconocida', e.l);
    }

    function funcion(n, nom, a, l) {
      const uno = function () { if (a.length !== 1) throw falla(nom + ' recibe 1 valor entre paréntesis', l); return num(a[0], l, nom); };
      const txt = function (i) { if (typeof a[i] !== 'string') throw falla(nom + ' necesita un texto', l); return a[i]; };
      switch (n) {
        case 'rc': case 'raiz': { const x = uno(); if (x < 0) throw falla('no existe la raíz cuadrada de un número negativo (' + texto(x) + ')', l); return Math.sqrt(x); }
        case 'abs': return Math.abs(uno());
        case 'ln': { const x = uno(); if (x <= 0) throw falla('LN necesita un número mayor que cero', l); return Math.log(x); }
        case 'exp': return Math.exp(uno());
        case 'sen': return Math.sin(uno());
        case 'cos': return Math.cos(uno());
        case 'tan': return Math.tan(uno());
        case 'asen': return Math.asin(uno());
        case 'acos': return Math.acos(uno());
        case 'atan': return Math.atan(uno());
        case 'trunc': return Math.trunc(uno());
        case 'redon': { const x = uno(); return x < 0 ? -Math.round(-x) : Math.round(x); }
        case 'azar': { const x = uno(); if (x < 1) throw falla('AZAR necesita un número mayor que cero', l); return Math.floor(Math.random() * Math.trunc(x)); }
        case 'aleatorio': { if (a.length !== 2) throw falla('ALEATORIO recibe 2 valores: ALEATORIO(mínimo, máximo)', l); const x = Math.ceil(num(a[0], l, nom)), y = Math.floor(num(a[1], l, nom)); return x + Math.floor(Math.random() * (y - x + 1)); }
        case 'longitud': return txt(0).length;
        case 'mayusculas': return txt(0).toUpperCase();
        case 'minusculas': return txt(0).toLowerCase();
        case 'subcadena': { const s = txt(0), i = num(a[1], l, nom), j = num(a[2], l, nom); return s.substring(i - 1, j); }
        case 'concatenar': return texto(a[0]) + texto(a[1]);
        case 'convertiranumero': { const v = Number(String(a[0]).trim().replace(',', '.')); if (String(a[0]).trim() === '' || isNaN(v)) throw falla('«' + a[0] + '» no es un número', l); return v; }
        case 'convertiratexto': return texto(a[0]);
      }
      throw falla('no existe la función «' + nom + '»', l);
    }

    function* llamar(sub, nom, args, amb, l) {
      if (args.length !== sub.params.length) throw falla(nom + ' recibe ' + sub.params.length + ' valor(es) y le diste ' + args.length, l);
      if (++profundidad > 300) throw falla('demasiadas llamadas anidadas (¿una función que se llama a sí misma sin parar?)', l);
      const local = nuevoAmbito();
      for (let i = 0; i < args.length; i++) {
        const prm = sub.params[i], a = args[i];
        if (a.k === 'var' && !a.idx && amb.vars[a.n] && (prm.ref || amb.vars[a.n].arr)) local.vars[prm.n] = amb.vars[a.n];
        else local.vars[prm.n] = { v: yield* ev(a, amb), tipo: null };
      }
      yield* bloqueEj(sub.cuerpo, local);
      profundidad--;
      if (sub.ret) {
        const c = local.vars[sub.ret];
        if (!c || c.v === undefined) throw falla('«' + nom + '» no le dio valor a «' + sub.ret + '»', sub.l);
        return c.v;
      }
      return undefined;
    }

    function* bloqueEj(lista, amb) { for (const s of lista) yield* inst(s, amb); }

    function* inst(s, amb) {
      paso(s.l);
      switch (s.k) {
        case 'def':
          s.nombres.forEach(function (n) {
            const c = amb.vars[n] || (amb.vars[n] = { v: undefined, tipo: null });
            c.tipo = s.tipo;
          });
          return;
        case 'dim':
          for (const a of s.arr) {
            const dims = [];
            for (const e of a.dims) {
              const v = num(yield* ev(e, amb), s.l, 'el tamaño del arreglo');
              if (v < 1 || v > 10000) throw falla('el tamaño de «' + a.nombre + '» debe estar entre 1 y 10000', s.l);
              dims.push(Math.trunc(v));
            }
            const c = amb.vars[a.nombre] || (amb.vars[a.nombre] = { v: undefined, tipo: null });
            c.arr = true; c.dims = dims; c.datos = [];
          }
          return;
        case 'esc': {
          let t = '';
          for (const e of s.partes) t += texto(yield* ev(e, amb));
          yield { tipo: 'salida', texto: t + (s.salto ? '\n' : '') };
          return;
        }
        case 'leer':
          for (const d of s.destinos) {
            const c = amb.vars[d.n];
            const crudo = yield { tipo: 'leer', nombre: d.n, linea: s.l };
            if (crudo === undefined) throw falla('el algoritmo pidió un dato más de los que se le dieron (Leer ' + d.n + ')', s.l);
            const t = String(crudo).trim();
            let v;
            const tipo = c && c.tipo;
            const n = Number(t.replace(/^(-?\d+),(\d+)$/, '$1.$2'));
            if (tipo === 'entero' || tipo === 'real') {
              if (t === '' || isNaN(n)) throw falla('se esperaba un número para «' + d.n + '» y se escribió «' + t + '»', s.l);
              v = n;
            } else if (tipo === 'logico') {
              const b = base(t);
              if (b !== 'verdadero' && b !== 'falso' && b !== 'v' && b !== 'f') throw falla('se esperaba VERDADERO o FALSO para «' + d.n + '»', s.l);
              v = b[0] === 'v';
            } else if (tipo === 'texto') v = String(crudo);
            else v = t !== '' && !isNaN(n) ? n : String(crudo);
            yield* guardar(d, v, amb);
          }
          return;
        case 'asig': return yield* guardar(s.d, yield* ev(s.e, amb), amb);
        case 'si':
          if (log(yield* ev(s.cond, amb), s.l, 'la condición del Si')) yield* bloqueEj(s.si, amb); else yield* bloqueEj(s.no, amb);
          return;
        case 'mientras':
          while (log(yield* ev(s.cond, amb), s.l, 'la condición del Mientras')) { paso(s.l); yield* bloqueEj(s.cuerpo, amb); }
          return;
        case 'repetir':
          for (;;) {
            paso(s.l);
            yield* bloqueEj(s.cuerpo, amb);
            const c = log(yield* ev(s.cond, amb), s.l, 'la condición del Hasta Que');
            if (s.mientras ? !c : c) return;
          }
        case 'para': {
          const desde = num(yield* ev(s.desde, amb), s.l, 'el Para'), hasta = num(yield* ev(s.hasta, amb), s.l, 'el Para');
          let pas = s.paso ? num(yield* ev(s.paso, amb), s.l, 'el paso del Para') : (desde <= hasta ? 1 : -1);
          if (pas === 0) throw falla('el paso del Para no puede ser 0', s.l);
          yield* guardar(s.v, desde, amb);
          for (;;) {
            const i = yield* leerVar(s.v, amb);
            if (pas > 0 ? i > hasta + 1e-12 : i < hasta - 1e-12) return;
            paso(s.l);
            yield* bloqueEj(s.cuerpo, amb);
            yield* guardar(s.v, (yield* leerVar(s.v, amb)) + pas, amb);
          }
        }
        case 'segun': {
          const v = yield* ev(s.valor, amb);
          for (const c of s.casos) {
            for (const e of c.etiquetas) {
              const w = yield* ev(e, amb);
              if (w === v || (typeof w === 'string' && typeof v === 'string' && w.toLowerCase() === v.toLowerCase())) { yield* bloqueEj(c.cuerpo, amb); return; }
            }
          }
          if (s.otro) yield* bloqueEj(s.otro, amb);
          return;
        }
        case 'llamar': {
          const sub = prog.subs[s.nombre];
          if (!sub) throw falla('no existe el subproceso «' + s.nombre + '»', s.l);
          yield* llamar(sub, s.nombre, s.args, amb, s.l);
          return;
        }
        case 'limpiar': yield { tipo: 'limpiar' }; return;
        case 'nada': return;
      }
    }

    return (function* () { yield* bloqueEj(prog.principal, nuevoAmbito()); })();
  }

  /** Corre el algoritmo con datos ya dados (para calificar). Devuelve { salida, error }. */
  function ejecutarConEntradas(codigo, entradas, opciones) {
    const datos = (entradas || []).slice();
    let salida = '';
    const tope = (opciones && opciones.maxSalida) || 20000;
    try {
      const m = crearMaquina(analizar(codigo), opciones);
      let r = m.next();
      while (!r.done) {
        const ev = r.value;
        if (ev.tipo === 'salida') { salida += ev.texto; if (salida.length > tope) throw falla('el algoritmo escribió demasiado texto (¿un ciclo sin fin?)'); r = m.next(); }
        else if (ev.tipo === 'leer') r = m.next(datos.length ? datos.shift() : undefined);
        else { salida = ''; r = m.next(); }
      }
      return { salida: salida, error: null };
    } catch (e) {
      if (!e.esPs) e = falla('error interno: ' + e.message);
      return { salida: salida, error: e.message };
    }
  }

  /** Separa el texto en palabras y números normalizados. */
  function piezas(t) { return (base(t).match(/-?\d+(?:\.\d+)?|[a-zñ]+/g) || []); }
  /**
   * ¿La salida contiene lo esperado? Se buscan los valores esperados en orden (sin importar los mensajes extra),
   * sin distinguir mayúsculas ni acentos. Un número esperado con decimales se compara redondeando a esos decimales.
   */
  function coincide(salida, esperado) {
    const sal = piezas(salida), esp = piezas(esperado);
    if (!esp.length) return !String(salida).trim();
    let i = 0;
    for (const x of esp) {
      let hallado = false;
      while (i < sal.length) {
        const y = sal[i++];
        if (igualPieza(y, x)) { hallado = true; break; }
      }
      if (!hallado) return false;
    }
    return true;
  }
  function igualPieza(dado, esperado) {
    if (/^-?\d/.test(esperado)) {
      if (!/^-?\d/.test(dado)) return false;
      const a = Number(dado), b = Number(esperado);
      if (Math.abs(a - b) < 1e-9) return true;
      const dec = (esperado.split('.')[1] || '').length;
      if (!dec) return false;
      const f = Math.pow(10, dec);
      return Math.round(a * f) === Math.round(b * f) || Math.trunc(a * f) === Math.round(b * f);
    }
    return dado === esperado;
  }

  /** Corre los casos de prueba: [{entradas:[...], esperado:'…'}] → [{ok, salida, error}] */
  function probarCasos(codigo, casos, opciones) {
    let compilado = null, errorCompilar = null;
    try { compilado = analizar(codigo); } catch (e) { errorCompilar = e.esPs ? e.message : 'error interno: ' + e.message; }
    return (casos || []).map(function (c) {
      if (errorCompilar) return { ok: false, salida: '', error: errorCompilar };
      const r = ejecutarConEntradas(codigo, c.entradas, opciones);
      return { ok: !r.error && coincide(r.salida, c.esperado), salida: r.salida, error: r.error };
    });
  }

  return {
    analizar: analizar,
    crearMaquina: crearMaquina,
    ejecutarConEntradas: ejecutarConEntradas,
    probarCasos: probarCasos,
    coincide: coincide,
    texto: texto,
    base: base
  };
})();
if (typeof window !== 'undefined') window.PseInt = PseInt;
if (typeof module !== 'undefined' && module.exports) module.exports = PseInt;
