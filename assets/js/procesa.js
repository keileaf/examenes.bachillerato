/**
 * Processing en el examen: traduce el código de Processing (Java) a JavaScript y lo ejecuta en un lienzo,
 * con un subconjunto de ControlP5 (Button, Slider, Toggle, Textfield, Textlabel, Knob, Bang, RadioButton,
 * CheckBox, ScrollableList/DropdownList, Numberbox). Corre dentro de un marco aislado del examen.
 */
var Procesa = (function () {
  'use strict';

  const TIPOS = 'int|float|double|long|short|byte|boolean|char|String|color|PVector|PImage|PFont|PShape|ControlP5|ControlFont|ControlEvent|CallbackEvent|' +
    'Controller|Button|Slider|Toggle|Textfield|Textlabel|Textarea|Knob|Bang|RadioButton|CheckBox|ScrollableList|DropdownList|Numberbox|Group|' +
    'ArrayList|HashMap|IntList|FloatList|StringList|Object|Integer|Float|Boolean|Character|Double';
  const ENTEROS = /^(int|long|short|byte|char)$/;
  const EVENTOS = ['mousePressed', 'mouseReleased', 'mouseClicked', 'mouseMoved', 'mouseDragged', 'mouseWheel', 'keyPressed', 'keyReleased', 'keyTyped'];

  /** Oculta textos y comentarios para que las transformaciones no los toquen (conserva los saltos de línea). */
  function enmascarar(src) {
    const guard = [];
    const out = src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (m) => {
      if (m[0] === '/') return m.replace(/[^\n]/g, ' ');
      guard.push(m);
      return '\u0000' + (guard.length - 1) + '\u0000';
    });
    return { out, guard };
  }
  function desenmascarar(src, guard) { return src.replace(/\u0000(\d+)\u0000/g, (m, i) => guard[Number(i)]); }

  /** Cambia las llaves de un inicializador de arreglo {1,2,3} por corchetes [1,2,3]. */
  function llavesArreglo(s, inicio) {
    let prof = 0;
    for (let i = inicio; i < s.length; i++) {
      if (s[i] === '{') prof++;
      else if (s[i] === '}') { prof--; if (prof === 0) return s.slice(0, inicio) + s.slice(inicio, i + 1).replace(/\{/g, '[').replace(/\}/g, ']') + s.slice(i + 1); }
    }
    return s;
  }

  function traducir(codigo) {
    const src = String(codigo || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
    const m = enmascarar(src);
    let s = m.out;
    if (/\bclass\s+[A-Z_a-z]\w*/.test(s)) return { error: 'Las clases (class) todavía no se pueden ejecutar aquí. Escribe tu programa sin clases.', linea: s.slice(0, s.search(/\bclass\s/)).split('\n').length };
    const T = TIPOS;
    // float.isNaN(x) en minúscula: en Java la clase se escribe con mayúscula (Float.isNaN)
    {
      const mal = s.match(/\b(float|int|double|boolean|char|long)\s*\.\s*([A-Za-z_]\w*)/);
      if (mal) {
        const clase = { float: 'Float', int: 'Integer', double: 'Double', boolean: 'Boolean', char: 'Character', long: 'Long' }[mal[1]];
        return { error: '«' + mal[1] + '.' + mal[2] + '» no existe: se escribe ' + clase + '.' + mal[2] + ' (con mayúscula inicial).', linea: s.slice(0, mal.index).split('\n').length };
      }
    }
    // import, modificadores y anotaciones
    s = s.replace(/^[ \t]*import\s+[\w.*]+\s*;/gm, (x) => ' '.repeat(x.length));
    s = s.replace(/@\w+/g, '').replace(/\b(public|private|protected|static|final|synchronized)\s+/g, '');
    // números 1.5f, 10L y colores #FF0000
    s = s.replace(/\b(\d+\.?\d*|\.\d+)[fFdDlL]\b/g, '$1');
    s = s.replace(/#([0-9A-Fa-f]{6})\b/g, '(0xFF$1|0)');
    s = s.replace(/\b(\w+)\.class\b/g, '"$1"');
    // casts: (int) x  (float) x  (char) x  (String) x
    const operando = '([A-Za-z_][\\w.]*\\s*\\((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*\\)|\\((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*\\)|[A-Za-z_][\\w.]*(?:\\[[^\\]]*\\])*|-?\\d+(?:\\.\\d+)?|\\u0000\\d+\\u0000)';
    s = s.replace(new RegExp('\\(\\s*(int|long|short|byte)\\s*\\)\\s*' + operando, 'g'), '__int($2)');
    s = s.replace(new RegExp('\\(\\s*(float|double)\\s*\\)\\s*' + operando, 'g'), '($2)');
    s = s.replace(new RegExp('\\(\\s*char\\s*\\)\\s*' + operando, 'g'), '__char($1)');
    s = s.replace(new RegExp('\\(\\s*(String|Textfield|Slider|Button|Toggle|Knob|Controller)\\s*\\)\\s*', 'g'), '');
    // arreglos: new int[3][4], new int[5], new int[]{1,2}
    const defecto = (t) => /^(int|float|double|long|short|byte|color)$/.test(t) ? '0' : t === 'boolean' ? 'false' : t === 'char' ? '"\\u0000"' : 'null';
    s = s.replace(new RegExp('new\\s+(' + T + ')\\s*\\[([^\\]]+)\\]\\s*\\[([^\\]]+)\\]', 'g'), (x, t, a, b) => '__arr2(' + a + ',' + b + ',' + defecto(t) + ')');
    s = s.replace(new RegExp('new\\s+(' + T + ')\\s*\\[([^\\]]+)\\]', 'g'), (x, t, a) => '__arr(' + a + ',' + defecto(t) + ')');
    s = s.replace(new RegExp('new\\s+(' + T + ')\\s*(\\[\\s*\\]\\s*)+(?=\\{)', 'g'), '\u0001');
    s = s.replace(/\bArrays\.asList\s*\(/g, '__lista(');
    // genéricos: ArrayList<Integer> → ArrayList
    s = s.replace(/\b(ArrayList|HashMap|List|Map)\s*<[^<>]*(?:<[^<>]*>[^<>]*)*>/g, '$1');
    s = s.replace(/new\s+(ArrayList|HashMap)\s*<\s*>/g, 'new $1');
    // funciones: void setup() {  →  function setup() {
    const funciones = [];
    s = s.replace(new RegExp('(^|[\\n;}])([ \\t]*)(void|' + T + ')([ \\t]*\\[[ \\t]*\\])*[ \\t]+([A-Za-z_]\\w*)[ \\t]*\\(([^()]*)\\)(\\s*)\\{', 'g'), (x, pre, sp, tipo, arr, nombre, params, esp) => {
      const ps = params.trim() ? params.split(',').map((p) => p.trim().replace(/\[\s*\]/g, '').split(/\s+/).pop()) : [];
      const n = EVENTOS.indexOf(nombre) >= 0 ? '__' + nombre : nombre;
      funciones.push(n);
      return pre + sp + 'function ' + n + '(' + ps.join(', ') + ')' + esp + '{';
    });
    // declaraciones: int x = 0;  float[] v;  String s, t;  for (int i…)  for (int x : arr)
    const flotantes = new Set();
    const enteros = new Set(['width', 'height', 'mouseX', 'mouseY', 'pmouseX', 'pmouseY', 'frameCount', 'keyCode']);
    s = s.replace(new RegExp('\\b(' + T + ')((?:[ \\t]*\\[[ \\t]*\\])*)[ \\t]+([A-Za-z_]\\w*)[ \\t]*((?:\\[[ \\t]*\\])*)(?=[ \\t]*[=;,):\\n])', 'g'), (x, tipo, a, nombre, b) => {
      if (ENTEROS.test(tipo) && !a && !b) enteros.add(nombre);
      if (/^(float|double|Float|Double)$/.test(tipo) && !a && !b) flotantes.add(nombre);
      return 'var ' + nombre;
    });
    // continuación de declaraciones múltiples:  int a = 1, b = 2;  (las siguientes ya quedan bajo el mismo var)
    s = s.replace(/for\s*\(\s*var\s+(\w+)\s*:\s*/g, 'for (var $1 of ');
    // inicializadores de arreglo: var a = {1, 2, 3};  foo(new int[]{1, 2})
    {
      const pos = [];
      for (let i = 0; i < s.length; i++) {
        if (s[i] !== '{') continue;
        let j = i - 1;
        while (j >= 0 && /[ \t\n]/.test(s[j])) j--;
        if (s[j] === '=' && s[j - 1] !== '=' && s[j - 1] !== '>' && s[j - 1] !== '<' && s[j - 1] !== '!') pos.push(i);
        else if (s[j] === '\u0001') pos.push(i);
      }
      for (let k = pos.length - 1; k >= 0; k--) s = llavesArreglo(s, pos[k]);
      s = s.replace(/\u0001/g, '');
    }
    // conversiones de Processing: int(x) float(x) str(x) char(x) boolean(x)
    s = s.replace(/\bint\s*\(/g, '__int(').replace(/\bfloat\s*\(/g, '__float(').replace(/\bchar\s*\(/g, '__char(').replace(/\bboolean\s*\(/g, '__bool(').replace(/\bbyte\s*\(/g, '__int(');
    s = s.replace(/\bInteger\.parseInt\s*\(/g, '__int(').replace(/\bFloat\.parseFloat\s*\(/g, '__float(').replace(/\bDouble\.parseDouble\s*\(/g, '__float(')
      .replace(/\bString\.valueOf\s*\(/g, 'String(').replace(/\bMath\.(abs|sqrt|pow|sin|cos|tan|floor|ceil|round|max|min|random|PI|atan2|log|exp)\b/g, 'Math.$1');
    s = s.replace(/\.length\s*\(\s*\)/g, '.length');
    s = s.replace(/\bsuper\s*\.\s*/g, '').replace(/\bthis\s*\./g, '');
    // división entera entre variables o números enteros:  a / b  →  __div(a, b)
    const esEntero = (t) => /^\d+$/.test(t) || enteros.has(t);
    s = s.replace(/(^|[^\w.])([A-Za-z_]\w*|\d+)[ \t]*\/[ \t]*([A-Za-z_]\w*|\d+)\b(?![\w.(\[])/g, (x, pre, a, b) => (esEntero(a) && esEntero(b) ? pre + '__div(' + a + ', ' + b + ')' : x));
    // asignaciones a variables enteras:  x = y / 2;   x /= 2;
    s = s.replace(/(^|[;{}\n])(\s*)([A-Za-z_]\w*)\s*(\/=|\*=)\s*([^;\n]+);/g, (x, pre, sp, v, op, e) => enteros.has(v) ? pre + sp + v + ' = __int(' + v + ' ' + op[0] + ' (' + e + '));' : x);
    // ciclos protegidos: si tardan más de 3 s se cortan con un aviso (para que la página no se congele)
    s = s.replace(/\b(for|while)\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)\s*\{/g, (x) => x + ' if (__lp()) break;')
      .replace(/\bdo\s*\{/g, (x) => x + ' if (__lp()) break;');
    s = s.replace(/\b(for|while)\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)[ \t]*(?=[^\s{;])/g, (x) => x + 'if (__lp()) break; else ');
    // Una variable float pegada a un texto se escribe como en Java: "Total: " + 4.0  →  "Total: 4.0"
    flotantes.forEach((v) => { if (enteros.has(v)) flotantes.delete(v); });
    if (flotantes.size) {
      const fv = '(' + [...flotantes].join('|') + ')';
      s = s.replace(new RegExp('(\\u0000\\d+\\u0000[ \\t]*\\+[ \\t]*)' + fv + '\\b(?![\\w.(\\[])', 'g'), '$1__fs($2)');
      s = s.replace(new RegExp('(^|[^\\w.])' + fv + '([ \\t]*\\+[ \\t]*\\u0000\\d+\\u0000)', 'g'), '$1__fs($2)$3');
      s = s.replace(new RegExp('\\b(str|println|print|text)[ \\t]*\\([ \\t]*' + fv + '[ \\t]*(?=[,)])', 'g'), '$1(__fs($2)');
    }
    s = desenmascarar(s, m.guard);
    // variables globales (nivel 0) para que ControlP5 las actualice
    const globales = [];
    {
      const mm = enmascarar(s).out;
      let prof = 0;
      for (let i = 0; i < mm.length; i++) {
        const c = mm[i];
        if (c === '{') prof++;
        else if (c === '}') prof--;
        else if (prof === 0 && mm.startsWith('var ', i) && !/[\w$]/.test(mm[i - 1] || ' ')) {
          // nombres separados por comas hasta el ; (sin contar comas dentro de paréntesis o corchetes)
          let j = i + 4, p = 0, seg = '';
          const partes = [];
          for (; j < mm.length; j++) {
            const d = mm[j];
            if (d === '(' || d === '[' || d === '{') p++;
            else if (d === ')' || d === ']' || d === '}') p--;
            if ((d === ';' || d === '\n') && p <= 0) break;
            if (d === ',' && p === 0) { partes.push(seg); seg = ''; } else seg += d;
          }
          partes.push(seg);
          partes.forEach((q) => { const n = (q.trim().match(/^([A-Za-z_]\w*)/) || [])[1]; if (n && globales.indexOf(n) < 0) globales.push(n); });
          i = j;
        }
      }
    }
    // Un método con el mismo nombre que una variable (típico de ControlP5): se renombra el método
    const nombreFn = {};
    funciones.forEach((f) => { nombreFn[f] = globales.indexOf(f) >= 0 ? '__fn_' + f : f; });
    if (funciones.some((f) => nombreFn[f] !== f)) {
      const mk = enmascarar(s);
      let t = mk.out;
      funciones.forEach((f) => { if (nombreFn[f] !== f) t = t.replace(new RegExp('(^|[^\\w.$])' + f + '(\\s*\\()', 'g'), (x, a, b) => a + nombreFn[f] + b); });
      s = desenmascarar(t, mk.guard);
    }
    const exportar = 'return { fns: {' + funciones.map((f) => JSON.stringify(f) + ': (typeof ' + nombreFn[f] + ' === "function" ? ' + nombreFn[f] + ' : undefined)').join(', ') + '}, ' +
      'vars: {' + globales.map((v) => 'get ' + v + '() { return ' + v + '; }, set ' + v + '(__v) { ' + v + ' = __v; }').join(', ') + '}, globales: ' + JSON.stringify(globales) + ' };';
    return { js: s, exportar };
  }

  // ─────────────────────────────── Motor (corre dentro del marco) ───────────────────────────────
  function motor() {
    const W = window;
    const enviar = (t, x) => parent.postMessage({ __vista: 1, t, x }, '*');
    const cv = document.createElement('canvas');
    cv.width = 100; cv.height = 100; cv.tabIndex = 0;
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d');
    let est = { fill: 'rgba(255,255,255,1)', stroke: 'rgba(0,0,0,1)', hayFill: true, hayStroke: true, peso: 1, tam: 12, alH: 'left', alV: 'alphabetic', modoE: 3, modoR: 0, modoC: 1, maxC: [255, 255, 255, 255] };
    const pila = [];
    let sk = null, fps = 60, enCiclo = true, temporizador = null, inicio = Date.now(), forma = null;
    W.onerror = (msg, src, linea, col, err) => { fallo(err && err.message ? err : msg, linea ? linea - W.__OFF : 0); return true; };
    W.__t0 = Date.now();
    W.__lp = () => { if (Date.now() - W.__t0 > 3000) throw new Error('El programa tardó demasiado: ¿un ciclo que nunca termina?'); return false; };
    const C = { PI: Math.PI, TWO_PI: Math.PI * 2, TAU: Math.PI * 2, HALF_PI: Math.PI / 2, QUARTER_PI: Math.PI / 4, CENTER: 3, CORNER: 0, CORNERS: 1, RADIUS: 2,
      LEFT: 37, RIGHT: 39, UP: 38, DOWN: 40, TOP: 101, BOTTOM: 102, BASELINE: 0, CLOSE: 2, OPEN: 1, CHORD: 2, PIE: 3, RGB: 1, HSB: 3,
      CODED: 0xffff, ENTER: 10, RETURN: 13, BACKSPACE: 8, TAB: 9, DELETE: 127, ESC: 27, SHIFT: 16, CONTROL: 17, ALT: 18, ROUND: 'round', SQUARE: 'butt', PROJECT: 'square',
      POINTS: 'p', LINES: 'l', TRIANGLES: 't', QUADS: 'q', TRIANGLE_STRIP: 'ts', TRIANGLE_FAN: 'tf', ARROW: 'default', CROSS: 'crosshair', HAND: 'pointer', MOVE: 'move', TEXT: 'text', WAIT: 'wait' };
    Object.assign(W, C);
    Object.assign(W, { width: 100, height: 100, mouseX: 0, mouseY: 0, pmouseX: 0, pmouseY: 0, mousePressed: false, mouseButton: 0, keyPressed: false, key: '', keyCode: 0, frameCount: 0 });

    // ── colores ──
    const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
    function hsb(h, s, b) {
      h = (h % 360 + 360) % 360 / 60; s /= 100; b /= 100;
      const c = b * s, x = c * (1 - Math.abs(h % 2 - 1)), m0 = b - c;
      const [r, g, bl] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
      return [(r + m0) * 255, (g + m0) * 255, (bl + m0) * 255];
    }
    function rgba(args) {
      let r, g, b, a = 255;
      const mx = est.maxC;
      if (args.length === 1 && typeof args[0] === 'string') return args[0];
      if (args.length === 1 && typeof args[0] === 'object' && args[0] && args[0].__css) return args[0].__css;
      if (args.length <= 2 && typeof args[0] === 'number' && (args[0] > mx[0] || args[0] < 0) && Number.isInteger(args[0])) {
        const v = args[0] >>> 0;
        a = (v >>> 24) & 255; r = (v >> 16) & 255; g = (v >> 8) & 255; b = v & 255;
        if (a === 0) a = 255;
        if (args.length === 2) a = args[1] / mx[3] * 255;
        return 'rgba(' + r + ',' + g + ',' + b + ',' + (a / 255) + ')';
      }
      if (args.length <= 2) { r = g = b = args[0] / mx[0] * 255; if (args.length === 2) a = args[1] / mx[3] * 255; }
      else {
        if (est.modoC === 3) { [r, g, b] = hsb(args[0] / mx[0] * 360, args[1] / mx[1] * 100, args[2] / mx[2] * 100); }
        else { r = args[0] / mx[0] * 255; g = args[1] / mx[1] * 255; b = args[2] / mx[2] * 255; }
        if (args.length >= 4) a = args[3] / mx[3] * 255;
      }
      return 'rgba(' + Math.round(limitar(r, 0, 255)) + ',' + Math.round(limitar(g, 0, 255)) + ',' + Math.round(limitar(b, 0, 255)) + ',' + limitar(a, 0, 255) / 255 + ')';
    }
    function aEntero(css) {
      const p = css.match(/[\d.]+/g).map(Number);
      return ((Math.round((p[3] == null ? 1 : p[3]) * 255) << 24) | (p[0] << 16) | (p[1] << 8) | p[2]) | 0;
    }
    W.color = (...a) => aEntero(rgba(a));
    W.red = (c) => (c >> 16) & 255; W.green = (c) => (c >> 8) & 255; W.blue = (c) => c & 255; W.alpha = (c) => (c >>> 24) & 255;
    W.brightness = (c) => Math.max(W.red(c), W.green(c), W.blue(c)) / 255 * est.maxC[2];
    W.lerpColor = (a, b, t) => W.color(W.red(a) + (W.red(b) - W.red(a)) * t, W.green(a) + (W.green(b) - W.green(a)) * t, W.blue(a) + (W.blue(b) - W.blue(a)) * t, W.alpha(a) + (W.alpha(b) - W.alpha(a)) * t);
    W.colorMode = (m, a, b, c, d) => { est.modoC = m; if (a != null) est.maxC = b == null ? [a, a, a, a] : [a, b, c, d == null ? 255 : d]; else est.maxC = m === 3 ? [360, 100, 100, 1] : [255, 255, 255, 255]; };
    W.fill = (...a) => { est.fill = rgba(a); est.hayFill = true; };
    W.noFill = () => { est.hayFill = false; };
    W.stroke = (...a) => { est.stroke = rgba(a); est.hayStroke = true; };
    W.noStroke = () => { est.hayStroke = false; };
    W.strokeWeight = (w) => { est.peso = w; };
    W.strokeCap = (c) => { ctx.lineCap = c; }; W.strokeJoin = (j) => { ctx.lineJoin = j === 'butt' ? 'miter' : j; };
    W.background = (...a) => {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (a.length === 1 && a[0] && a[0].__img) ctx.drawImage(a[0].__img, 0, 0, cv.width, cv.height);
      else { ctx.fillStyle = rgba(a); ctx.clearRect(0, 0, cv.width, cv.height); ctx.fillRect(0, 0, cv.width, cv.height); }
      ctx.restore();
    };
    W.clear = () => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore(); };
    const pintar = () => {
      if (est.hayFill) { ctx.fillStyle = est.fill; ctx.fill(); }
      if (est.hayStroke && est.peso > 0) { ctx.strokeStyle = est.stroke; ctx.lineWidth = est.peso; ctx.stroke(); }
    };

    // ── lienzo ──
    W.size = (w, h) => {
      cv.width = Math.max(1, Math.min(1600, Math.round(w))); cv.height = Math.max(1, Math.min(1600, Math.round(h)));
      W.width = cv.width; W.height = cv.height;
      ctx.lineCap = 'round';
      W.background(204);
      enviar('tam', [cv.width, cv.height]);
    };
    W.fullScreen = () => W.size(600, 400);
    W.smooth = W.noSmooth = W.cursor = W.noCursor = W.textFont = W.save = W.saveFrame = W.hint = W.pixelDensity = W.imageMode = W.tint = W.noTint = W.blendMode = () => {};
    W.frameRate = (f) => { fps = Math.max(1, Math.min(60, f)); };
    W.noLoop = () => { enCiclo = false; }; W.loop = () => { if (!enCiclo) { enCiclo = true; ciclo(); } }; W.redraw = () => { if (sk && sk.fns.draw) cuadro(); };
    W.exit = () => { enCiclo = false; parar(); enviar('aviso', '(El programa terminó con exit())'); };
    W.millis = () => Date.now() - inicio;
    W.second = () => new Date().getSeconds(); W.minute = () => new Date().getMinutes(); W.hour = () => new Date().getHours();
    W.day = () => new Date().getDate(); W.month = () => new Date().getMonth() + 1; W.year = () => new Date().getFullYear();
    W.delay = () => {};

    // ── figuras ──
    function caja(modo, x, y, w, h) {
      if (modo === 3) return [x - w / 2, y - h / 2, w, h];
      if (modo === 2) return [x - w, y - h, w * 2, h * 2];
      if (modo === 1) return [x, y, w - x, h - y];
      return [x, y, w, h];
    }
    W.ellipseMode = (m) => { est.modoE = m; }; W.rectMode = (m) => { est.modoR = m; };
    W.ellipse = (x, y, w, h) => { const [a, b, c, d] = caja(est.modoE, x, y, w, h == null ? w : h); ctx.beginPath(); ctx.ellipse(a + c / 2, b + d / 2, Math.abs(c / 2), Math.abs(d / 2), 0, 0, Math.PI * 2); pintar(); };
    W.circle = (x, y, d) => W.ellipse(x, y, d, d);
    W.rect = (x, y, w, h, r) => { const [a, b, c, d] = caja(est.modoR, x, y, w, h == null ? w : h); ctx.beginPath(); if (r && ctx.roundRect) ctx.roundRect(a, b, c, d, r); else ctx.rect(a, b, c, d); pintar(); };
    W.square = (x, y, s) => W.rect(x, y, s, s);
    W.line = (x1, y1, x2, y2) => { if (!est.hayStroke) return; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = est.stroke; ctx.lineWidth = est.peso; ctx.stroke(); };
    W.point = (x, y) => { if (!est.hayStroke) return; ctx.beginPath(); ctx.fillStyle = est.stroke; ctx.arc(x, y, Math.max(0.5, est.peso / 2), 0, Math.PI * 2); ctx.fill(); };
    W.triangle = (a, b, c, d, e, f) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.closePath(); pintar(); };
    W.quad = (a, b, c, d, e, f, g, h) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.lineTo(g, h); ctx.closePath(); pintar(); };
    W.arc = (x, y, w, h, i, f, modo) => {
      const [a, b, c, d] = caja(est.modoE, x, y, w, h);
      const cx = a + c / 2, cy = b + d / 2;
      ctx.beginPath();
      if (modo === 3 || (modo == null && est.hayFill)) ctx.moveTo(cx, cy);
      ctx.ellipse(cx, cy, Math.abs(c / 2), Math.abs(d / 2), 0, i, f);
      if (modo === 2 || modo === 3) ctx.closePath();
      if (est.hayFill) { ctx.fillStyle = est.fill; ctx.fill(); }
      if (est.hayStroke) {
        if (modo == null) { ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(c / 2), Math.abs(d / 2), 0, i, f); }
        ctx.strokeStyle = est.stroke; ctx.lineWidth = est.peso; ctx.stroke();
      }
    };
    W.bezier = (a, b, c, d, e, f, g, h) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.bezierCurveTo(c, d, e, f, g, h); if (est.hayStroke) { ctx.strokeStyle = est.stroke; ctx.lineWidth = est.peso; ctx.stroke(); } };
    W.curve = (a, b, c, d, e, f, g, h) => W.line(c, d, e, f);
    W.beginShape = (tipo) => { forma = { tipo, pts: [] }; };
    W.vertex = (x, y) => { if (forma) forma.pts.push([x, y]); };
    W.curveVertex = W.vertex;
    W.endShape = (modo) => {
      if (!forma || !forma.pts.length) return;
      const p = forma.pts;
      if (forma.tipo === 'p') { p.forEach((q) => W.point(q[0], q[1])); forma = null; return; }
      if (forma.tipo === 'l') { for (let i = 0; i + 1 < p.length; i += 2) W.line(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]); forma = null; return; }
      ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      if (modo === 2) ctx.closePath();
      pintar(); forma = null;
    };
    // ── texto ──
    W.textSize = (t) => { est.tam = t; };
    W.textAlign = (h, v) => { est.alH = h === 3 ? 'center' : h === 39 ? 'right' : 'left'; est.alV = v === 101 ? 'top' : v === 102 ? 'bottom' : v === 3 ? 'middle' : 'alphabetic'; };
    W.textWidth = (t) => { ctx.font = est.tam + 'px sans-serif'; return ctx.measureText(String(t)).width; };
    W.textAscent = () => est.tam * 0.8; W.textDescent = () => est.tam * 0.2; W.textLeading = () => {};
    W.createFont = (n, t) => ({ __fuente: true, nombre: n, tam: t || 12 });
    W.loadFont = (n) => ({ __fuente: true, nombre: n, tam: 12 });
    W.textFont = (f, t) => { if (t) est.tam = t; else if (f && f.tam) est.tam = f.tam; };
    W.text = (t, x, y, w, h) => {
      ctx.font = est.tam + 'px sans-serif'; ctx.textAlign = est.alH; ctx.textBaseline = est.alV; ctx.fillStyle = est.fill;
      let s = typeof t === 'number' && !Number.isInteger(t) ? String(Math.round(t * 1000) / 1000) : String(t);
      if (w != null) { ctx.textBaseline = 'top'; let yy = y; const pal = s.split(' '); let lin = ''; pal.forEach((p) => { const pr = lin ? lin + ' ' + p : p; if (ctx.measureText(pr).width > w && lin) { ctx.fillText(lin, x, yy); yy += est.tam * 1.2; lin = p; } else lin = pr; }); ctx.fillText(lin, x, yy); return; }
      s.split('\n').forEach((l, i) => ctx.fillText(l, x, y + i * est.tam * 1.2));
    };
    // ── imágenes (no disponibles sin archivos) ──
    W.loadImage = () => { enviar('aviso', 'loadImage(): en el examen no se pueden cargar imágenes.'); return null; };
    W.image = () => {};
    // ── transformaciones ──
    W.translate = (x, y) => ctx.translate(x, y); W.rotate = (a) => ctx.rotate(a); W.scale = (x, y) => ctx.scale(x, y == null ? x : y);
    W.pushMatrix = () => ctx.save(); W.popMatrix = () => ctx.restore();
    W.push = () => { ctx.save(); pila.push(Object.assign({}, est)); }; W.pop = () => { ctx.restore(); if (pila.length) est = pila.pop(); };
    W.resetMatrix = () => ctx.setTransform(1, 0, 0, 1, 0, 0);
    // ── matemáticas ──
    W.random = (a, b) => b == null ? (Array.isArray(a) ? a[Math.floor(Math.random() * a.length)] : Math.random() * (a == null ? 1 : a)) : a + Math.random() * (b - a);
    W.randomSeed = () => {}; W.noiseSeed = () => {};
    const perm = []; for (let i = 0; i < 512; i++) perm.push(Math.floor(Math.random() * 256));
    const suave = (t) => t * t * (3 - 2 * t);
    const r1 = (i) => perm[(i & 255)] / 255;
    W.noise = (x, y) => { y = y || 0; const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const v = (a, b) => r1(a + perm[b & 255]); const u = suave(xf), w = suave(yf); return (v(xi, yi) * (1 - u) + v(xi + 1, yi) * u) * (1 - w) + (v(xi, yi + 1) * (1 - u) + v(xi + 1, yi + 1) * u) * w; };
    W.map = (v, a, b, c, d) => c + (d - c) * ((v - a) / (b - a));
    W.constrain = (v, a, b) => Math.max(a, Math.min(b, v));
    W.dist = (a, b, c, d, e, f) => e == null ? Math.hypot(c - a, d - b) : Math.hypot(d - a, e - b, f - c);
    W.lerp = (a, b, t) => a + (b - a) * t; W.norm = (v, a, b) => (v - a) / (b - a); W.mag = (a, b) => Math.hypot(a, b);
    W.sq = (x) => x * x; W.sqrt = Math.sqrt; W.pow = Math.pow; W.abs = Math.abs; W.exp = Math.exp; W.log = Math.log;
    W.sin = Math.sin; W.cos = Math.cos; W.tan = Math.tan; W.asin = Math.asin; W.acos = Math.acos; W.atan = Math.atan; W.atan2 = Math.atan2;
    W.radians = (d) => d * Math.PI / 180; W.degrees = (r) => r * 180 / Math.PI;
    W.floor = Math.floor; W.ceil = Math.ceil; W.round = Math.round;
    W.min = (...a) => Math.min(...(Array.isArray(a[0]) ? a[0] : a)); W.max = (...a) => Math.max(...(Array.isArray(a[0]) ? a[0] : a));
    W.__int = (v) => typeof v === 'string' ? (v.length === 1 && isNaN(parseInt(v, 10)) ? v.charCodeAt(0) : parseInt(v, 10) || 0) : (typeof v === 'boolean' ? (v ? 1 : 0) : (Math.trunc(v) || 0));
    // Como Processing: float("abc") o float("") da NaN (no 0)
    W.__float = (v) => { if (typeof v !== 'string') return typeof v === 'boolean' ? (v ? 1 : 0) : Number(v); const t = v.trim(); return t !== '' && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[fFdD]?$/.test(t) ? parseFloat(t) : NaN; };
    // Cómo escribe Java un float: 4 → "4.0", 0.1 + 0.2 → "0.3"
    W.__fs = (v) => {
      if (typeof v !== 'number') return String(v);
      if (v !== v) return 'NaN';
      if (!isFinite(v)) return v > 0 ? 'Infinity' : '-Infinity';
      const f = Math.fround(v);
      let t = String(f);
      for (let p = 1; p <= 9; p++) { const c = Number(f.toPrecision(p)); if (Math.fround(c) === f) { t = String(c); break; } }
      const a = Math.abs(Number(t));
      if (a !== 0 && (a >= 1e7 || a < 1e-3)) { const [m, e] = Number(t).toExponential().split('e'); return (m.indexOf('.') < 0 ? m + '.0' : m) + 'E' + Number(e); }
      return /[.e]/.test(t) ? t : t + '.0';
    };
    const numeros = (nan) => ({ isNaN: (v) => v !== v, isInfinite: (v) => v === Infinity || v === -Infinity, parseFloat: W.__float, parseDouble: W.__float,
      valueOf: (v) => typeof v === 'string' ? W.__float(v) : Number(v), toString: W.__fs, compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
      MAX_VALUE: nan ? 3.4028235e38 : Number.MAX_VALUE, MIN_VALUE: nan ? 1.4e-45 : Number.MIN_VALUE, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity, NaN: NaN });
    W.Float = numeros(true); W.Double = numeros(false);
    W.Integer = { parseInt: (v, b) => { const n = parseInt(String(v).trim(), b || 10); return n === n ? n : 0; }, valueOf: (v) => W.__int(v), toString: (v) => String(v),
      MAX_VALUE: 2147483647, MIN_VALUE: -2147483648, compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0), sum: (a, b) => a + b, max: Math.max, min: Math.min };
    W.Long = W.Integer;
    const ch = (v) => String(v || '');
    W.Character = { isDigit: (c) => /^[0-9]$/.test(ch(c)), isLetter: (c) => /^\p{L}$/u.test(ch(c)), isLetterOrDigit: (c) => /^[\p{L}0-9]$/u.test(ch(c)),
      isUpperCase: (c) => ch(c) !== ch(c).toLowerCase(), isLowerCase: (c) => ch(c) !== ch(c).toUpperCase(), isWhitespace: (c) => /^\s$/.test(ch(c)),
      toUpperCase: (c) => ch(c).toUpperCase(), toLowerCase: (c) => ch(c).toLowerCase(), getNumericValue: (c) => parseInt(ch(c), 36) };
    W.Boolean = { parseBoolean: (v) => String(v).toLowerCase() === 'true', valueOf: (v) => String(v).toLowerCase() === 'true' || v === true, toString: (v) => String(v) };
    W.__char = (v) => typeof v === 'number' ? String.fromCharCode(v) : String(v);
    W.__bool = (v) => typeof v === 'string' ? v.toLowerCase() === 'true' : !!v;
    W.__div = (a, b) => { if (b === 0) throw new Error('División entre cero (ArithmeticException: / by zero)'); return Math.trunc(a / b); };
    W.__arr = (n, d) => new Array(Math.max(0, n | 0)).fill(d);
    W.__arr2 = (n, m, d) => Array.from({ length: Math.max(0, n | 0) }, () => new Array(Math.max(0, m | 0)).fill(d));
    W.__lista = (...a) => a;
    // ── texto y listas ──
    W.str = (v) => String(v);
    W.nf = (n, iz, de) => { let s = de != null ? Number(n).toFixed(de) : String(Math.trunc(n)); const [e, d] = s.split('.'); const neg = e[0] === '-'; let ent = neg ? e.slice(1) : e; while (ent.length < (iz || 0)) ent = '0' + ent; return (neg ? '-' : '') + ent + (d != null ? '.' + d : ''); };
    W.nfc = (n, d) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
    W.nfs = (n, i, d) => (n >= 0 ? ' ' : '') + W.nf(n, i, d); W.nfp = (n, i, d) => (n >= 0 ? '+' : '') + W.nf(n, i, d);
    W.split = (s, d) => String(s).split(d); W.splitTokens = (s, d) => String(s).split(new RegExp('[' + (d || ' \\t\\n').replace(/[\]\\^-]/g, '\\$&') + ']+')).filter(Boolean);
    W.join = (a, d) => a.join(d); W.trim = (s) => String(s).trim(); W.append = (a, v) => a.concat([v]); W.shorten = (a) => a.slice(0, -1);
    W.sort = (a) => a.slice().sort((x, y) => (x > y) - (x < y)); W.reverse = (a) => a.slice().reverse(); W.concat = (a, b) => a.concat(b);
    W.subset = (a, i, n) => a.slice(i, n == null ? undefined : i + n); W.arrayCopy = (a, b) => { for (let i = 0; i < a.length && i < b.length; i++) b[i] = a[i]; };
    W.hex = (v, n) => ((v >>> 0).toString(16).toUpperCase()).slice(-(n || 8)).padStart(n || 8, '0'); W.unhex = (s) => parseInt(s, 16) | 0;
    W.binary = (v, n) => (v >>> 0).toString(2).slice(-(n || 32)); W.unbinary = (s) => parseInt(s, 2);
    String.prototype.equals = function (o) { return String(this) === String(o); };
    String.prototype.equalsIgnoreCase = function (o) { return String(this).toLowerCase() === String(o).toLowerCase(); };
    String.prototype.contains = function (o) { return String(this).indexOf(o) >= 0; };
    String.prototype.isEmpty = function () { return String(this).length === 0; };
    String.prototype.compareTo = function (o) { return String(this) < o ? -1 : String(this) > o ? 1 : 0; };
    class ArrayList {
      constructor(c) { this.a = Array.isArray(c) ? c.slice() : (c && c.a ? c.a.slice() : []); }
      add(i, v) { if (v === undefined) this.a.push(i); else this.a.splice(i, 0, v); return true; }
      get(i) { if (i < 0 || i >= this.a.length) throw new Error('IndexOutOfBoundsException: índice ' + i + ', tamaño ' + this.a.length); return this.a[i]; }
      set(i, v) { this.a[i] = v; return v; } size() { return this.a.length; } isEmpty() { return !this.a.length; } clear() { this.a.length = 0; }
      remove(x) { if (typeof x === 'number' && Number.isInteger(x)) return this.a.splice(x, 1)[0]; const i = this.a.indexOf(x); if (i >= 0) this.a.splice(i, 1); return i >= 0; }
      contains(x) { return this.a.indexOf(x) >= 0; } indexOf(x) { return this.a.indexOf(x); } toArray() { return this.a.slice(); }
      addAll(o) { (o.a || o).forEach((x) => this.a.push(x)); }
      [Symbol.iterator]() { return this.a[Symbol.iterator](); } toString() { return '[' + this.a.join(', ') + ']'; }
    }
    W.ArrayList = ArrayList;
    class Lista extends ArrayList { append(v) { this.a.push(v); } sum() { return this.a.reduce((s, x) => s + x, 0); } max() { return Math.max(...this.a); } min() { return Math.min(...this.a); }
      sort() { this.a.sort((x, y) => (x > y) - (x < y)); } hasValue(v) { return this.contains(v); } array() { return this.a.slice(); } }
    W.IntList = W.FloatList = W.StringList = Lista;
    class HashMap {
      constructor() { this.m = new Map(); } put(k, v) { this.m.set(k, v); return v; } get(k) { return this.m.has(k) ? this.m.get(k) : null; } containsKey(k) { return this.m.has(k); }
      remove(k) { const v = this.get(k); this.m.delete(k); return v; } size() { return this.m.size; } keySet() { return [...this.m.keys()]; } values() { return [...this.m.values()]; }
      entrySet() { return [...this.m.entries()].map(([k, v]) => ({ getKey: () => k, getValue: () => v })); } clear() { this.m.clear(); } isEmpty() { return !this.m.size; }
    }
    W.HashMap = HashMap;
    class PVector {
      constructor(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
      set(x, y, z) { if (x instanceof PVector) { this.x = x.x; this.y = x.y; this.z = x.z; } else { this.x = x; this.y = y; this.z = z || 0; } return this; }
      copy() { return new PVector(this.x, this.y, this.z); } get() { return this.copy(); }
      add(v, y) { if (typeof v === 'number') { this.x += v; this.y += y; } else { this.x += v.x; this.y += v.y; this.z += v.z; } return this; }
      sub(v, y) { if (typeof v === 'number') { this.x -= v; this.y -= y; } else { this.x -= v.x; this.y -= v.y; this.z -= v.z; } return this; }
      mult(n) { this.x *= n; this.y *= n; this.z *= n; return this; } div(n) { this.x /= n; this.y /= n; this.z /= n; return this; }
      mag() { return Math.hypot(this.x, this.y, this.z); } magSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
      normalize() { const m = this.mag(); if (m) this.div(m); return this; } limit(mx) { if (this.mag() > mx) this.normalize().mult(mx); return this; }
      setMag(m) { return this.normalize().mult(m); } heading() { return Math.atan2(this.y, this.x); } rotate(a) { const h = this.heading() + a, m = this.mag(); this.x = Math.cos(h) * m; this.y = Math.sin(h) * m; return this; }
      dist(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); } dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
      toString() { return '[ ' + this.x + ', ' + this.y + ', ' + this.z + ' ]'; }
      static add(a, b) { return a.copy().add(b); } static sub(a, b) { return a.copy().sub(b); } static mult(a, n) { return a.copy().mult(n); } static div(a, n) { return a.copy().div(n); }
      static dist(a, b) { return a.dist(b); } static random2D() { const t = Math.random() * Math.PI * 2; return new PVector(Math.cos(t), Math.sin(t)); } static fromAngle(t) { return new PVector(Math.cos(t), Math.sin(t)); }
    }
    W.PVector = PVector;
    // ── consola ──
    const fmt = (v) => v === null ? 'null' : typeof v === 'number' && !Number.isInteger(v) ? String(Math.round(v * 1e6) / 1e6) : Array.isArray(v) ? '[' + v.join(', ') + ']' : String(v);
    let lineaPend = '';
    W.println = (...a) => { enviar('log', lineaPend + a.map(fmt).join(' ')); lineaPend = ''; };
    W.print = (...a) => { lineaPend += a.map(fmt).join(' '); };
    W.printArray = (a) => (a.a || a).forEach((v, i) => enviar('log', '[' + i + '] ' + fmt(v)));
    W.System = { out: { println: W.println, print: W.print } };

    // ─────────────── ControlP5 ───────────────
    const TEMA = { fondo: 'rgb(0,45,90)', frente: 'rgb(0,105,140)', activo: 'rgb(8,162,207)', etiqueta: '#fff', valor: '#fff' };
    const cps = [];
    let foco = null, arrastre = null;
    const css = (c) => rgba([c]);
    class Etiqueta {
      constructor(ctl, cual) { this.ctl = ctl; this.cual = cual; }
      setText(t) { this.ctl[this.cual] = String(t); return this; } getText() { return this.ctl[this.cual]; } toString() { return this.ctl[this.cual]; }
    }
    class Ctl {
      constructor(cp, tipo, nombre, w, h) {
        Object.assign(this, { cp, tipo, nombre: String(nombre), x: 0, y: 0, w, h, valor: 0, min: 0, max: 100, etiqueta: String(nombre).toUpperCase(), visible: true, bloqueado: false,
          fondo: TEMA.fondo, frente: TEMA.frente, activo: TEMA.activo, colEt: TEMA.etiqueta, colValor: TEMA.valor, texto: '', autoLimpiar: true, items: [], abierto: false, decimales: 2,
          id: -1, presion: false, encima: false, radio: 0, estado: false, tamLetra: 10, multi: false, porFila: 1, altoItem: 18, altoBarra: 18, emite: true, interruptor: true });
        this.cap = new Etiqueta(this, 'etiqueta'); this.val = new Etiqueta(this, 'texto');
      }
      setPosition(x, y) { if (Array.isArray(x)) { y = x[1]; x = x[0]; } this.x = x; this.y = y; return this.px; }
      getPosition() { return [this.x, this.y]; }
      setSize(w, h) { this.w = w; if (h != null) this.h = h; return this.px; } setWidth(w) { this.w = w; return this.px; } setHeight(h) { this.h = h; return this.px; }
      getWidth() { return this.w; } getHeight() { return this.h; }
      setRadius(r) { this.radio = r; this.w = this.h = r * 2; return this.px; }
      setValue(v) { this.valor = typeof v === 'boolean' ? (v ? 1 : 0) : Number(v); if (this.tipo === 'toggle') this.estado = !!this.valor; if (this.emite && this.cp.listo) emitir(this); return this.px; }
      setValueLabel(t) { this.texto = String(t); return this.px; }
      setDefaultValue(v) { this.valor = Number(v); return this.px; }
      getValue() { return this.tipo === 'toggle' ? (this.estado ? 1 : 0) : this.valor; }
      setState(b) { this.estado = !!b; this.valor = b ? 1 : 0; if (this.emite && this.cp.listo) emitir(this); return this.px; } getState() { return this.estado; }
      toggle() { return this.setState(!this.estado); }
      setRange(a, b) { this.min = a; this.max = b; if (this.valor < a || this.valor > b) this.valor = a; return this.px; }
      setMin(a) { this.min = a; return this.px; } setMax(b) { this.max = b; return this.px; } getMin() { return this.min; } getMax() { return this.max; }
      setLabel(t) { this.etiqueta = String(t); return this.px; } setCaptionLabel(t) { this.etiqueta = String(t); return this.px; } getCaptionLabel() { return this.cap; } getValueLabel() { return this.val; }
      getLabel() { return this.etiqueta; } getName() { return this.nombre; } setId(i) { this.id = i; return this.px; } getId() { return this.id; }
      setColorBackground(c) { this.fondo = css(c); return this.px; } setColorForeground(c) { this.frente = css(c); return this.px; } setColorActive(c) { this.activo = css(c); return this.px; }
      setColorLabel(c) { this.colEt = css(c); return this.px; } setColorCaptionLabel(c) { this.colEt = css(c); return this.px; } setColorValue(c) { this.colValor = css(c); this.colEt = css(c); return this.px; }
      setColorValueLabel(c) { this.colValor = css(c); return this.px; } setColor(c) { return this.px; }
      setFont(f) { if (f && (f.tam || (f.f && f.f.tam))) this.tamLetra = f.tam || f.f.tam; return this.px; }
      setText(t) { this.texto = String(t); return this.px; } getText() { return this.texto; } getStringValue() { return this.tipo === 'textfield' ? this.texto : String(this.valor); }
      setAutoClear(b) { this.autoLimpiar = !!b; return this.px; } setFocus(b) { foco = b ? this : (foco === this ? null : foco); return this.px; } isFocus() { return foco === this; }
      submit() { emitir(this); if (this.autoLimpiar) this.texto = ''; return this.px; } clear() { this.texto = ''; return this.px; }
      setDecimalPrecision(n) { this.decimales = n; return this.px; }
      setVisible(b) { this.visible = !!b; return this.px; } show() { this.visible = true; return this.px; } hide() { this.visible = false; return this.px; } isVisible() { return this.visible; }
      setLock(b) { this.bloqueado = !!b; return this.px; } lock() { this.bloqueado = true; return this.px; } unlock() { this.bloqueado = false; return this.px; } isLock() { return this.bloqueado; }
      setBroadcast(b) { this.emite = !!b; return this.px; }
      setMode(m) { return this.px; } setSwitch(b) { this.interruptor = !!b; return this.px; }
      setItemsPerRow(n) { this.porFila = Math.max(1, n); return this.px; } setSpacingColumn() { return this.px; } setSpacingRow() { return this.px; }
      setItemHeight(h) { this.altoItem = h; return this.px; } setBarHeight(h) { this.altoBarra = h; return this.px; }
      setType() { return this.px; } setOpen(b) { this.abierto = !!b; return this.px; } open() { this.abierto = true; return this.px; } close() { this.abierto = false; return this.px; } isOpen() { return this.abierto; }
      addItem(n, v) { this.items.push({ nombre: String(n), valor: v == null ? this.items.length : v, activo: false }); return this.px; }
      addItems(l) { (l.a || l).forEach((n) => this.addItem(n)); return this.px; } setItems(l) { this.items = []; return this.addItems(l); } clear() { this.items = []; this.texto = ''; return this.px; }
      getItem(i) { const it = this.items[typeof i === 'number' ? i : this.items.findIndex((x) => x.nombre === i)]; return it ? { get: (k) => it[k === 'name' ? 'nombre' : k === 'value' ? 'valor' : k], getName: () => it.nombre, getValue: () => it.valor } : null; }
      getItems() { return this.items.map((x) => x.nombre); }
      activate(i) { const it = typeof i === 'number' ? this.items[i] : this.items.find((x) => x.nombre === i); if (it) { if (!this.multi) this.items.forEach((x) => { x.activo = false; }); it.activo = true; this.valor = it.valor; } return this.px; }
      deactivate(i) { const it = typeof i === 'number' ? this.items[i] : this.items.find((x) => x.nombre === i); if (it) it.activo = false; return this.px; }
      deactivateAll() { this.items.forEach((x) => { x.activo = false; }); this.valor = -1; return this.px; } activateAll() { this.items.forEach((x) => { x.activo = true; }); return this.px; }
      getState(i) { if (i == null) return this.estado; const it = typeof i === 'number' ? this.items[i] : this.items.find((x) => x.nombre === i); return it ? it.activo : false; }
      getArrayValue() { return this.items.map((x) => (x.activo ? 1 : 0)); }
      isMouseOver() { return dentro(this, W.mouseX, W.mouseY); }
      plugTo() { return this.px; } addCallback(f) { this.cb = f; return this.px; } onClick(f) { this.cbClick = f; return this.px; } onChange(f) { this.cbCambio = f; return this.px; } onRelease(f) { this.cbSuelta = f; return this.px; }
      getController() { return this.px; } getParent() { return this.px; } moveTo() { return this.px; }
    }
    function crearCtl(cp, tipo, nombre, w, h) {
      const c = new Ctl(cp, tipo, nombre, w, h);
      const px = new Proxy(c, {
        get(t, p) {
          if (p in t) return typeof t[p] === 'function' ? t[p].bind(t) : t[p];
          if (typeof p === 'string' && /^(set|enable|disable|activate|deactivate|plug|align|toUpperCase|keep|snap|show|hide|lock|unlock|bring|add|remove|close|open|moveTo|linebreak|scroll|update|clear|getCaptionLabel)/.test(p)) return () => px;
          return undefined;
        },
        set(t, p, v) { t[p] = v; return true; }
      });
      c.px = px;
      cp.ctls.push(c);
      return px;
    }
    class ControlP5 {
      constructor() { this.ctls = []; this.listo = false; this.visible = true; cps.push(this); }
      addButton(n) { return crearCtl(this, 'button', n, 99, 19); } addBang(n) { return crearCtl(this, 'bang', n, 20, 20); }
      addSlider(n, a, b, v, x, y, w, h) { const c = crearCtl(this, 'slider', n, 99, 9); if (a != null) { c.setRange(a, b); c.valor = v; c.x = x; c.y = y; c.w = w; c.h = h; } return c; }
      addToggle(n, v) { const c = crearCtl(this, 'toggle', n, 49, 19); if (v != null) c.estado = !!v; return c; }
      addTextfield(n) { return crearCtl(this, 'textfield', n, 199, 19); } addTextlabel(n, t, x, y) { const c = crearCtl(this, 'textlabel', n, 99, 19); if (t != null) { c.texto = String(t); c.x = x || 0; c.y = y || 0; } return c; }
      addTextarea(n) { const c = crearCtl(this, 'textlabel', n, 199, 99); return c; }
      addKnob(n) { const c = crearCtl(this, 'knob', n, 40, 40); c.radio = 20; return c; } addNumberbox(n) { return crearCtl(this, 'numberbox', n, 99, 19); }
      addRadioButton(n) { const c = crearCtl(this, 'radio', n, 9, 9); c.valor = -1; return c; } addRadio(n) { return this.addRadioButton(n); }
      addCheckBox(n) { const c = crearCtl(this, 'radio', n, 9, 9); c.multi = true; return c; }
      addScrollableList(n) { const c = crearCtl(this, 'lista', n, 99, 99); c.abierto = true; c.valor = -1; return c; }
      addDropdownList(n) { const c = crearCtl(this, 'lista', n, 99, 99); c.abierto = false; c.valor = -1; c.esDropdown = true; return c; }
      addListBox(n) { return this.addScrollableList(n); }
      addGroup(n) { return crearCtl(this, 'grupo', n, 0, 0); } addTab() { return crearCtl(this, 'grupo', 'tab', 0, 0); }
      getController(n) { const c = this.ctls.find((x) => x.nombre === n); return c ? c.px : null; }
      get(a, b) { return this.getController(b == null ? a : b); } getValue(n) { const c = this.getController(n); return c ? c.getValue() : 0; }
      remove(n) { this.ctls = this.ctls.filter((x) => x.nombre !== n); } isMouseOver() { return this.ctls.some((c) => c.visible && dentro(c, W.mouseX, W.mouseY)); }
      setAutoDraw(b) { this.visible = !!b; } draw() { pintarCp5(this, true); } hide() { this.visible = false; } show() { this.visible = true; }
      setFont() {} setColorBackground() {} setColorForeground() {} setColorActive() {} setColorLabel() {} enableShortcuts() {} disableShortcuts() {} getTab() { return crearCtl(this, 'grupo', 'tab', 0, 0); }
      addListener(f) { this.oyente = f; } addCallback(f) { this.oyente = f; } setBroadcast() {} mapKeyFor() {}
    }
    W.ControlP5 = ControlP5;
    W.ControlFont = function (f, t) { return { tam: t || (f && f.tam) || 12, f }; };
    W.CColor = function () { return {}; };
    function dentro(c, x, y) {
      if (!c.visible) return false;
      if (c.tipo === 'knob') return Math.hypot(x - (c.x + c.radio), y - (c.y + c.radio)) <= c.radio;
      if (c.tipo === 'radio') return itemEn(c, x, y) >= 0;
      if (c.tipo === 'lista') return x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.altoBarra + (c.abierto ? Math.min(c.items.length * (c.altoItem + 1), c.h - c.altoBarra) : 0);
      return x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h;
    }
    function itemEn(c, x, y) {
      for (let i = 0; i < c.items.length; i++) {
        const col = i % c.porFila, fil = Math.floor(i / c.porFila);
        const ix = c.x + col * (c.w + 60), iy = c.y + fil * (c.h + 4);
        if (x >= ix && x <= ix + c.w && y >= iy && y <= iy + c.h) return i;
      }
      return -1;
    }
    class ControlEvent {
      constructor(c) { this.c = c; }
      getController() { return this.c.px; } getName() { return this.c.nombre; } getValue() { return this.c.getValue(); } getStringValue() { return this.c.getStringValue(); }
      getText() { return this.c.texto; } getLabel() { return this.c.etiqueta; } getId() { return this.c.id; } getArrayValue() { return this.c.getArrayValue(); }
      isFrom(x) { return x === this.c.px || x === this.c || x === this.c.nombre; } isController() { return this.c.tipo !== 'radio' && this.c.tipo !== 'lista'; } isGroup() { return this.c.tipo === 'radio' || this.c.tipo === 'lista'; }
      isAssignableFrom() { return true; } getGroup() { return this.c.px; } getAction() { return 0; } getType() { return 0; }
    }
    W.ControlEvent = ControlEvent;
    function emitir(c) {
      if (!c.emite || !sk) return;
      const valorArg = c.tipo === 'textfield' ? c.texto : c.tipo === 'toggle' ? c.estado : c.getValue();
      try {
        const f = sk.fns[c.nombre];
        if (typeof f === 'function') { W.__t0 = Date.now(); f.length ? f(valorArg) : f(); }
        else if (sk.globales.indexOf(c.nombre) >= 0) {
          const actual = sk.vars[c.nombre];
          sk.vars[c.nombre] = typeof actual === 'boolean' ? !!(c.tipo === 'toggle' ? c.estado : c.valor) : typeof actual === 'string' ? String(valorArg) : (c.tipo === 'toggle' ? (c.estado ? 1 : 0) : Number(c.tipo === 'textfield' ? parseFloat(c.texto) || 0 : c.valor));
        }
        const ev = new ControlEvent(c);
        if (typeof sk.fns.controlEvent === 'function') { W.__t0 = Date.now(); sk.fns.controlEvent(ev); }
        if (c.cp.oyente) (typeof c.cp.oyente === 'function' ? c.cp.oyente : c.cp.oyente.controlEvent).call(null, ev);
        if (c.cb) (typeof c.cb === 'function' ? c.cb : c.cb.controlEvent).call(null, ev);
      } catch (e) { fallo(e); }
    }
    function textoValor(c) { const v = c.valor; return Number.isInteger(v) && c.decimales === 0 ? String(v) : Number(v).toFixed(Number.isInteger(c.min) && Number.isInteger(c.max) && c.decimales === 2 && Number.isInteger(v) ? 0 : c.decimales); }
    function pintarCp5(cp, forzar) {
      if (!cp.visible && !forzar) return;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.textBaseline = 'middle'; ctx.lineWidth = 1;
      cp.ctls.forEach((c) => {
        if (!c.visible || c.tipo === 'grupo') return;
        const fuente = c.tamLetra + 'px sans-serif';
        ctx.font = fuente;
        const et = (t, x, y, al) => { ctx.fillStyle = c.colEt; ctx.textAlign = al || 'left'; ctx.fillText(t, x, y); };
        const sobre = dentro(c, W.mouseX, W.mouseY);
        if (c.tipo === 'button' || c.tipo === 'bang') {
          ctx.fillStyle = c.presion ? c.activo : sobre ? c.frente : c.fondo;
          if (c.tipo === 'bang' && c.flash && Date.now() - c.flash < 120) ctx.fillStyle = c.activo;
          ctx.fillRect(c.x, c.y, c.w, c.h);
          if (c.tipo === 'button') et(c.etiqueta, c.x + 5, c.y + c.h / 2); else et(c.etiqueta, c.x, c.y + c.h + 8);
        } else if (c.tipo === 'slider') {
          ctx.fillStyle = c.fondo; ctx.fillRect(c.x, c.y, c.w, c.h);
          const t = c.max === c.min ? 0 : (c.valor - c.min) / (c.max - c.min);
          ctx.fillStyle = sobre || arrastre === c ? c.activo : c.frente;
          if (c.w >= c.h) ctx.fillRect(c.x, c.y, c.w * limitar(t, 0, 1), c.h); else ctx.fillRect(c.x, c.y + c.h * (1 - limitar(t, 0, 1)), c.w, c.h * limitar(t, 0, 1));
          ctx.fillStyle = c.colValor; ctx.textAlign = 'left'; ctx.fillText(textoValor(c), c.x + 3, c.y + c.h / 2);
          if (c.w >= c.h) et(c.etiqueta, c.x + c.w + 4, c.y + c.h / 2); else et(c.etiqueta, c.x, c.y + c.h + 8);
        } else if (c.tipo === 'toggle') {
          ctx.fillStyle = c.estado ? c.activo : (sobre ? c.frente : c.fondo); ctx.fillRect(c.x, c.y, c.w, c.h);
          et(c.etiqueta, c.x, c.y + c.h + 8);
        } else if (c.tipo === 'textfield') {
          ctx.fillStyle = c.fondo; ctx.fillRect(c.x, c.y, c.w, c.h);
          ctx.strokeStyle = foco === c ? c.activo : c.frente; ctx.strokeRect(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
          ctx.fillStyle = c.colValor; ctx.textAlign = 'left';
          ctx.save(); ctx.beginPath(); ctx.rect(c.x, c.y, c.w, c.h); ctx.clip();
          const tw = ctx.measureText(c.texto).width;
          const dx = Math.min(0, c.w - 8 - tw);
          ctx.fillText(c.texto, c.x + 4 + dx, c.y + c.h / 2);
          if (foco === c && Math.floor(Date.now() / 500) % 2 === 0) ctx.fillRect(c.x + 5 + dx + tw, c.y + 3, 1, c.h - 6);
          ctx.restore();
          et(c.etiqueta, c.x, c.y + c.h + 8);
        } else if (c.tipo === 'textlabel') {
          ctx.fillStyle = c.colValor; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
          String(c.texto).split('\n').forEach((l, i) => ctx.fillText(l, c.x, c.y + i * c.tamLetra * 1.3));
          ctx.textBaseline = 'middle';
        } else if (c.tipo === 'knob') {
          const r = c.radio, cx = c.x + r, cy = c.y + r;
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = c.fondo; ctx.fill();
          const t = c.max === c.min ? 0 : limitar((c.valor - c.min) / (c.max - c.min), 0, 1);
          const a0 = Math.PI * 0.75, a1 = a0 + t * Math.PI * 1.5;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a0, a1); ctx.closePath(); ctx.fillStyle = sobre || arrastre === c ? c.activo : c.frente; ctx.fill();
          ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.fillStyle = c.fondo; ctx.fill();
          ctx.fillStyle = c.colValor; ctx.textAlign = 'center'; ctx.fillText(textoValor(c), cx, cy);
          et(c.etiqueta, cx, c.y + 2 * r + 8, 'center');
        } else if (c.tipo === 'numberbox') {
          ctx.fillStyle = sobre ? c.frente : c.fondo; ctx.fillRect(c.x, c.y, c.w, c.h);
          ctx.fillStyle = c.colValor; ctx.textAlign = 'left'; ctx.fillText(textoValor(c), c.x + 4, c.y + c.h / 2);
          et(c.etiqueta, c.x, c.y + c.h + 8);
        } else if (c.tipo === 'radio') {
          c.items.forEach((it, i) => {
            const col = i % c.porFila, fil = Math.floor(i / c.porFila);
            const ix = c.x + col * (c.w + 60), iy = c.y + fil * (c.h + 4);
            ctx.fillStyle = it.activo ? c.activo : c.fondo; ctx.fillRect(ix, iy, c.w, c.h);
            et(it.nombre, ix + c.w + 4, iy + c.h / 2);
          });
        } else if (c.tipo === 'lista') {
          ctx.fillStyle = c.fondo; ctx.fillRect(c.x, c.y, c.w, c.altoBarra);
          const sel = c.items[c.valor];
          et(sel ? sel.nombre.toUpperCase() : c.etiqueta, c.x + 4, c.y + c.altoBarra / 2);
          ctx.fillStyle = c.colEt; ctx.textAlign = 'right'; ctx.fillText(c.abierto ? '▲' : '▼', c.x + c.w - 4, c.y + c.altoBarra / 2);
          if (c.abierto) {
            const visibles = Math.max(0, Math.floor((c.h - c.altoBarra) / (c.altoItem + 1)));
            c.items.slice(0, visibles).forEach((it, i) => {
              const iy = c.y + c.altoBarra + 1 + i * (c.altoItem + 1);
              const sobreIt = W.mouseX >= c.x && W.mouseX <= c.x + c.w && W.mouseY >= iy && W.mouseY < iy + c.altoItem;
              ctx.fillStyle = i === c.valor ? c.activo : sobreIt ? c.frente : c.fondo; ctx.fillRect(c.x, iy, c.w, c.altoItem);
              et(it.nombre, c.x + 4, iy + c.altoItem / 2);
            });
          }
        }
      });
      ctx.restore();
    }
    function cp5Presiona(x, y) {
      for (const cp of cps) for (let i = cp.ctls.length - 1; i >= 0; i--) {
        const c = cp.ctls[i];
        if (!dentro(c, x, y) || c.bloqueado || c.tipo === 'textlabel' || c.tipo === 'grupo') continue;
        if (c.tipo !== 'textfield') foco = null;
        if (c.tipo === 'button') { c.presion = true; arrastre = c; }
        else if (c.tipo === 'bang') { c.flash = Date.now(); emitir(c); }
        else if (c.tipo === 'slider' || c.tipo === 'knob' || c.tipo === 'numberbox') { arrastre = c; c.y0 = y; c.v0 = c.valor; if (c.tipo === 'slider') moverSlider(c, x, y); }
        else if (c.tipo === 'toggle') { c.estado = !c.estado; c.valor = c.estado ? 1 : 0; emitir(c); }
        else if (c.tipo === 'textfield') { foco = c; }
        else if (c.tipo === 'radio') {
          const k = itemEn(c, x, y), it = c.items[k];
          if (c.multi) { it.activo = !it.activo; c.valor = it.valor; }
          else { const ya = it.activo; c.items.forEach((q) => { q.activo = false; }); it.activo = !ya || c.interruptor === false; c.valor = it.activo ? it.valor : -1; }
          emitir(c);
        } else if (c.tipo === 'lista') {
          if (y <= c.y + c.altoBarra) c.abierto = !c.abierto;
          else { const k = Math.floor((y - c.y - c.altoBarra - 1) / (c.altoItem + 1)); if (c.items[k]) { c.valor = k; if (c.esDropdown) c.abierto = false; emitir(c); } }
        }
        return true;
      }
      foco = null;
      return false;
    }
    function moverSlider(c, x, y) {
      const t = c.w >= c.h ? (x - c.x) / c.w : 1 - (y - c.y) / c.h;
      const v = c.min + limitar(t, 0, 1) * (c.max - c.min);
      if (v !== c.valor) { c.valor = v; emitir(c); }
    }
    function cp5Arrastra(x, y) {
      const c = arrastre;
      if (!c) return false;
      if (c.tipo === 'slider') moverSlider(c, x, y);
      else if (c.tipo === 'knob' || c.tipo === 'numberbox') {
        const v = limitar(c.v0 + (c.y0 - y) * (c.max - c.min) / 100, c.tipo === 'numberbox' && c.min === 0 && c.max === 100 ? -1e9 : c.min, c.tipo === 'numberbox' && c.min === 0 && c.max === 100 ? 1e9 : c.max);
        if (v !== c.valor) { c.valor = c.tipo === 'numberbox' ? Math.round(v) : v; emitir(c); }
      }
      return true;
    }
    function cp5Suelta(x, y) {
      const c = arrastre;
      arrastre = null;
      if (c && c.tipo === 'button') { c.presion = false; if (dentro(c, x, y)) emitir(c); return true; }
      return !!c;
    }
    function cp5Tecla(e) {
      if (!foco) return false;
      const c = foco;
      if (e.key === 'Enter') { emitir(c); if (c.autoLimpiar) c.texto = ''; }
      else if (e.key === 'Backspace') c.texto = c.texto.slice(0, -1);
      else if (e.key.length === 1) c.texto += e.key;
      else return true;
      return true;
    }

    // ─────────────── eventos del lienzo ───────────────
    const posicion = (e) => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * cv.width / r.width), Math.round((e.clientY - r.top) * cv.height / r.height)]; };
    const llamarEv = (n, arg) => { const f = sk && sk.fns['__' + n]; if (typeof f === 'function') { W.__t0 = Date.now(); try { f(arg); } catch (e) { fallo(e); } } };
    cv.addEventListener('mousemove', (e) => {
      [W.mouseX, W.mouseY] = posicion(e);
      if (W.mousePressed) { if (!cp5Arrastra(W.mouseX, W.mouseY)) llamarEv('mouseDragged'); } else llamarEv('mouseMoved');
      if (!sk || !sk.fns.draw) pintarTodoCp5();
    });
    cv.addEventListener('mousedown', (e) => {
      cv.focus();
      [W.mouseX, W.mouseY] = posicion(e);
      W.mousePressed = true; W.mouseButton = e.button === 2 ? 39 : e.button === 1 ? 3 : 37;
      cp5Presiona(W.mouseX, W.mouseY);
      llamarEv('mousePressed');
      if (!sk || !sk.fns.draw) pintarTodoCp5();
    });
    W.addEventListener('mouseup', (e) => {
      if (!W.mousePressed) return;
      W.mousePressed = false;
      cp5Suelta(W.mouseX, W.mouseY);
      llamarEv('mouseReleased'); llamarEv('mouseClicked');
      if (!sk || !sk.fns.draw) pintarTodoCp5();
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => { const f = sk && sk.fns.__mouseWheel; if (f) { e.preventDefault(); llamarEv('mouseWheel', { getCount: () => Math.sign(e.deltaY) }); } }, { passive: false });
    const CODIGOS = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Shift: 16, Control: 17, Alt: 18 };
    W.addEventListener('keydown', (e) => {
      if (cp5Tecla(e)) { e.preventDefault(); if (!sk || !sk.fns.draw) pintarTodoCp5(); return; }
      if (/^Arrow| /.test(e.key)) e.preventDefault();
      W.keyPressed = true;
      if (CODIGOS[e.key]) { W.key = 0xffff; W.keyCode = CODIGOS[e.key]; }
      else if (e.key === 'Enter') { W.key = '\n'; W.keyCode = 10; } else if (e.key === 'Backspace') { W.key = '\b'; W.keyCode = 8; } else if (e.key === 'Tab') { W.key = '\t'; W.keyCode = 9; e.preventDefault(); }
      else if (e.key === 'Escape') { W.key = '\u001b'; W.keyCode = 27; } else if (e.key === 'Delete') { W.key = '\u007f'; W.keyCode = 127; }
      else if (e.key.length === 1) { W.key = e.key; W.keyCode = e.key.toUpperCase().charCodeAt(0); } else return;
      llamarEv('keyPressed'); if (e.key.length === 1) llamarEv('keyTyped');
    });
    W.addEventListener('keyup', () => { W.keyPressed = false; llamarEv('keyReleased'); });

    // ─────────────── ciclo ───────────────
    function lineaDe(e) {
      const pila = String(e && e.stack || '');
      const re = /(?:srcdoc|<anonymous>)[^\n]*?:(\d+):\d+/g;
      let m;
      while ((m = re.exec(pila))) { const l = Number(m[1]) - W.__OFF; if (l > 0 && l <= W.__LINEAS) return l; }
      return 0;
    }
    function traducirError(msg) {
      let m;
      msg = String(msg).replace(/^Uncaught /, '').replace(/^(Reference|Type|Syntax|Range)Error: /, '');
      if ((m = msg.match(/^(\w+) is not defined/))) return '«' + m[1].replace(/^__/, '') + '» no existe: ¿la declaraste o la escribiste bien? (Processing distingue mayúsculas)';
      if ((m = msg.match(/^(?:[\w.]+\.)?(\w+) is not a function/))) return '«' + m[1].replace(/^__/, '') + '» no es una función disponible aquí (¿está bien escrita?)';
      if ((m = msg.match(/Cannot read propert(?:y|ies) of (null|undefined) \(reading '(\w+)'\)/))) return 'Se usó «.' + m[2] + '» sobre algo que está vacío (' + m[1] + '): ¿le diste valor con new o con cp5.add…?';
      if (/Unexpected end of input/.test(msg)) return 'Falta cerrar una llave } o un paréntesis';
      if (/missing \) after argument list/.test(msg)) return 'Falta cerrar un paréntesis ) o falta una coma entre los valores';
      if (/Invalid or unexpected token/.test(msg)) return 'Hay un símbolo que no se entiende (¿comillas sin cerrar?)';
      if ((m = msg.match(/Unexpected token '?([^']*)'?/))) return 'Error de sintaxis cerca de «' + m[1] + '»: revisa paréntesis, llaves, comas y punto y coma';
      if (/Unexpected identifier/.test(msg)) return 'Error de sintaxis: falta un operador, coma o punto y coma (' + msg.replace(/Unexpected identifier/, '').trim() + ')';
      if (/Maximum call stack/.test(msg)) return 'Una función se llama a sí misma sin parar';
      if (/Invalid array length/.test(msg)) return 'Tamaño de arreglo inválido';
      if (/Identifier '(\w+)' has already been declared/.test(msg)) return 'La variable ' + msg.match(/'(\w+)'/)[0] + ' está declarada dos veces';
      return msg;
    }
    let fallado = false;
    function fallo(e, lineaForzada) {
      if (fallado) return;
      fallado = true; parar();
      const l = lineaForzada || lineaDe(e);
      enviar('err', [traducirError(e && e.message || e), l]);
    }
    W.__fallo = fallo; W.__traducirError = traducirError;
    function pintarTodoCp5() { cps.forEach((cp) => pintarCp5(cp)); }
    function cuadro() {
      W.frameCount++;
      W.__t0 = Date.now();
      ctx.save();
      try { sk.fns.draw(); } catch (e) { ctx.restore(); fallo(e); return; }
      ctx.restore();
      pintarTodoCp5();
      W.pmouseX = W.mouseX; W.pmouseY = W.mouseY;
    }
    function ciclo() {
      clearTimeout(temporizador);
      if (!enCiclo || fallado) return;
      const t = Date.now();
      cuadro();
      temporizador = setTimeout(ciclo, Math.max(0, 1000 / fps - (Date.now() - t)));
    }
    function parar() { enCiclo = false; clearTimeout(temporizador); }
    W.__iniciar = (crear) => {
      try {
        W.__t0 = Date.now();
        sk = crear();
        if (sk.fns.setup) { W.__t0 = Date.now(); sk.fns.setup(); }
        cps.forEach((cp) => { cp.listo = true; });
      } catch (e) { fallo(e); return; }
      if (sk.fns.draw) { W.frameCount = 0; ciclo(); }
      else { pintarTodoCp5(); if (cps.length) setInterval(() => { if (!fallado) pintarTodoCp5(); }, 500); }
      cv.focus();
    };
  }

  /** Arma la página que ejecuta el sketch. */
  function pagina(codigo, shimMarco) {
    const t = traducir(codigo);
    if (t.error) return { error: t.error, linea: t.linea };
    const cab = '<!DOCTYPE html><html><head><meta charset="UTF-8"><style>html,body{margin:0;background:#fff;overflow:hidden}canvas{display:block;max-width:100%;height:auto;outline:none}</style>' +
      (shimMarco || '') + '</head><body><script>window.__OFF=@OFF@;window.__LINEAS=@LIN@;(' + motor.toString() + ')();<\/script>\n<script>\nfunction __sketch() {\n';
    const off = cab.split('\n').length - 1;
    const lineas = String(codigo).split('\n').length;
    const cuerpo = t.js.replace(/<\/script/gi, '<\\/script') + '\n;' + t.exportar + '\n}\n<\/script>\n' +
      '<script>if (typeof __sketch === "function") __iniciar(__sketch);<\/script></body></html>';
    return { html: cab.replace('@OFF@', off).replace('@LIN@', lineas) + cuerpo, off, lineas };
  }

  return { traducir, pagina, motor };
})();
if (typeof window !== 'undefined') window.Procesa = Procesa;
if (typeof module !== 'undefined' && module.exports) module.exports = Procesa;
