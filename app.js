function removerComentariosJs(codigo) {
  var resultado = '';
  var i = 0;

  while (i < codigo.length) {
    var ch = codigo[i];
    var prox = codigo[i + 1];

    if (ch === '"' || ch === "'" || ch === '`') {
      var aspas = ch;
      resultado += ch;
      i++;
      while (i < codigo.length) {
        if (codigo[i] === '\\') {
          resultado += codigo[i] + (codigo[i + 1] || '');
          i += 2;
          continue;
        }
        resultado += codigo[i];
        if (codigo[i] === aspas) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    if (ch === '/' && prox === '/') {
      while (i < codigo.length && codigo[i] !== '\n') i++;
      continue;
    }

    if (ch === '/' && prox === '*') {
      i += 2;
      while (i < codigo.length && !(codigo[i] === '*' && codigo[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    resultado += ch;
    i++;
  }

  return resultado;
}

function colapsarEspacos(texto) {
  return texto.replace(/\s+/g, '');
}

function sanitizarEntrada(texto) {
  if (texto == null) return '';
  if (typeof texto !== 'string') texto = String(texto);

  texto = texto.replace(/\uFEFF/g, '');
  texto = texto.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  if (texto.normalize) {
    texto = texto.normalize('NFC');
  }

  texto = texto.replace(/[\u00A0\u1680\u180E\u2000-\u200A\u202F\u205F\u3000]/g, ' ');
  texto = texto.replace(/[\u200B-\u200D\u200E\u200F\u202A-\u202E\u2060-\u2069]/g, '');
  texto = texto.replace(/\u00AD/g, '');
  texto = texto.replace(/[\u2018\u2019\u2032]/g, "'");
  texto = texto.replace(/[\u201C\u201D\u2033]/g, '"');
  texto = texto.replace(/[\u2013\u2014\u2212]/g, '-');
  texto = texto.replace(/[\uFF01-\uFF5E]/g, function (c) {
    return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
  });

  return texto;
}

function normalizarEspacosHtml(val) {
  return val.replace(/\s+/g, ' ').trim();
}

function normalizarValorHtml(val) {
  val = normalizarEspacosHtml(sanitizarEntrada(val));
  return val.replace(/#([0-9A-F]{3,8})/g, function (m) {
    return m.toLowerCase();
  });
}

function normalizarHtml(html) {
  html = sanitizarEntrada(html);
  html = html.replace(/<!--[\s\S]*?-->/g, '');

  var doc = new DOMParser().parseFromString(html, 'text/html');

  function percorrer(no) {
    if (no.nodeType === Node.TEXT_NODE) {
      var t = normalizarValorHtml(no.textContent);
      return t || '';
    }

    if (no.nodeType !== Node.ELEMENT_NODE) return '';

    var tag = no.tagName.toLowerCase();
    var attrs = Array.from(no.attributes)
      .sort(function (a, b) { return a.name.localeCompare(b.name); })
      .map(function (a) {
        return a.name.toLowerCase() + '=' + normalizarValorHtml(a.value);
      })
      .join('|');

    var filhos = Array.from(no.childNodes)
      .map(percorrer)
      .filter(Boolean)
      .join('');

    return '<' + tag + (attrs ? ' ' + attrs : '') + '>' + filhos + '</' + tag + '>';
  }

  return colapsarEspacos(percorrer(doc.documentElement));
}

function normalizarCss(css) {
  var regras = extrairRegrasCss(css);
  return Object.keys(regras).sort().map(function (sel) {
    var props = Object.keys(regras[sel]).sort().map(function (p) {
      return p + ':' + regras[sel][p];
    }).join(';');
    return sel + '{' + props + '}';
  }).join('');
}

function extrairRegrasCss(css) {
  css = sanitizarEntrada(css);
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  var mapa = {};
  var re = /([^{]+)\{([^}]*)\}/g;
  var m;

  while ((m = re.exec(css)) !== null) {
    var seletor = colapsarEspacos(m[1]);
    mapa[seletor] = {};
    m[2].split(';').forEach(function (p) {
      p = p.trim();
      if (!p) return;
      var partes = p.split(':');
      var prop = colapsarEspacos(partes[0]);
      var val = colapsarEspacos(partes.slice(1).join(':'));
      val = val.replace(/#([0-9A-F]{3,8})/g, function (m) {
        return m.toLowerCase();
      });
      val = val.replace(/"/g, "'");
      mapa[seletor][prop] = val;
    });
  }

  return mapa;
}

function normalizarJs(js) {
  js = sanitizarEntrada(js);
  js = removerComentariosJs(js);
  return colapsarEspacos(js);
}

var normalizadores = {
  html: normalizarHtml,
  css: normalizarCss,
  js: normalizarJs
};

function escaparHtml(texto) {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

var ehHost = /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname)
  || /\.local$/i.test(location.hostname);

function linhaDeTermo(texto, termo) {
  if (!texto || !termo || termo.length < 2) return null;
  var idx = texto.indexOf(termo);
  if (idx === -1) return null;
  return texto.slice(0, idx).split('\n').length;
}

function linhaDeTextoHtml(texto, valor) {
  if (!texto || !valor || valor.length < 2) return null;
  var direto = linhaDeTermo(texto, valor);
  if (direto) return direto;

  var norm = colapsarEspacos(valor);
  if (norm.length < 8) return null;

  var pedaco = norm.slice(0, Math.min(48, norm.length));
  var linhas = texto.split('\n');
  var i;
  for (i = 0; i < linhas.length; i++) {
    if (colapsarEspacos(linhas[i]).indexOf(pedaco) !== -1) return i + 1;
  }

  var acum = '';
  for (i = 0; i < linhas.length; i++) {
    acum = colapsarEspacos(acum + ' ' + linhas[i]);
    if (acum.indexOf(pedaco) !== -1) return i + 1;
  }

  return null;
}

function linhaDeTag(texto, tag, indice) {
  var re = new RegExp('<' + tag + '(\\s|>|/)', 'gi');
  var m;
  var count = 0;
  while ((m = re.exec(texto)) !== null) {
    count++;
    if (count === indice) {
      return texto.slice(0, m.index).split('\n').length;
    }
  }
  return null;
}

function elementoHtmlPorCaminho(caminho, html) {
  html = sanitizarEntrada(html);
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  var doc = new DOMParser().parseFromString(html, 'text/html');
  var partes = caminho.split('/').filter(Boolean);
  var no = doc.documentElement;

  for (var i = 0; i < partes.length; i++) {
    var parte = partes[i];
    if (parte === '#text') {
      return { pai: no, tipo: 'texto' };
    }
    var tagMatch = parte.match(/^([a-z0-9]+)(?:\[(\d+)\])?$/i);
    if (!tagMatch) continue;
    var tag = tagMatch[1].toLowerCase();
    var idx = tagMatch[2] ? parseInt(tagMatch[2], 10) : 1;

    if (no.tagName && no.tagName.toLowerCase() === tag && idx === 1) continue;

    var count = 0;
    var encontrado = null;
    Array.from(no.childNodes).forEach(function (filho) {
      if (filho.nodeType === Node.ELEMENT_NODE && filho.tagName.toLowerCase() === tag) {
        count++;
        if (count === idx) encontrado = filho;
      }
    });
    if (!encontrado) return null;
    no = encontrado;
  }
  return { el: no, tipo: 'elemento' };
}

function linhaDeElementoNoTexto(texto, el) {
  if (!el || !el.tagName) return null;
  if (el.id) {
    var l = linhaDeTermo(texto, 'id="' + el.id + '"') || linhaDeTermo(texto, "id='" + el.id + "'");
    if (l) return l;
  }
  var tag = el.tagName.toLowerCase();
  if (tag === 'h1' && el.textContent) {
    var lh = linhaDeTermo(texto, '<h1>' + normalizarValorHtml(el.textContent));
    if (lh) return lh;
  }
  if (el.className) {
    var cls = String(el.className).trim().split(/\s+/)[0];
    if (cls) {
      var lc = linhaDeTermo(texto, 'class="' + cls + '"');
      if (lc) return lc;
    }
  }
  return null;
}

function linhaPorCaminhoHtml(caminho, texto) {
  if (!caminho || !texto) return null;
  var alvo = elementoHtmlPorCaminho(caminho, texto);
  if (!alvo) return null;

  if (alvo.tipo === 'texto' && alvo.pai) {
    var h1s = alvo.pai.getElementsByTagName('h1');
    if (h1s.length) {
      var lh = linhaDeTermo(texto, '<h1>' + normalizarValorHtml(h1s[0].textContent));
      if (lh) return lh;
    }

    var anc = alvo.pai;
    while (anc && anc.tagName) {
      if (anc.id && anc.id.indexOf('ERROR_') === 0) {
        var lid = linhaDeTermo(texto, 'id="' + anc.id + '"');
        if (lid) {
          var linhas = texto.split('\n');
          var viH1 = false;
          var li;
          for (li = lid - 1; li < linhas.length; li++) {
            if (li > lid && linhas[li].indexOf('id="ERROR_') !== -1) break;
            if (linhas[li].indexOf('<h1') !== -1) viH1 = true;
            if (viH1 && linhas[li].indexOf('<p') !== -1) return li + 1;
            if (viH1 && linhas[li].indexOf('<') === -1 && colapsarEspacos(linhas[li]).length > 12) {
              return li + 1;
            }
          }
        }
        break;
      }
      anc = anc.parentElement;
    }

    return linhaDeElementoNoTexto(texto, alvo.pai);
  }

  return linhaDeElementoNoTexto(texto, alvo.el);
}

function linhaNorm(linha) {
  return colapsarEspacos(linha || '');
}

function diffLinhasAluno(a, b) {
  var la = sanitizarEntrada(a).split('\n');
  var lb = sanitizarEntrada(b).split('\n');
  var res = [];
  var ia = 0;
  var ib = 0;
  var limite = 40;
  var alcance = 30;

  while ((ia < la.length || ib < lb.length) && res.length < limite) {
    if (ia >= la.length) {
      res.push({
        linha: ib + 1,
        tipo: 'so-b',
        rotulo: 'Conteúdo a mais aqui',
        trecho: trechoLinha(b, ib + 1)
      });
      ib++;
      continue;
    }

    if (ib >= lb.length) {
      res.push({
        linha: lb.length || 1,
        tipo: 'so-a',
        rotulo: 'Falta conteúdo aqui',
        trecho: trechoLinha(b, lb.length) || '—'
      });
      ia++;
      continue;
    }

    if (linhaNorm(la[ia]) === linhaNorm(lb[ib])) {
      ia++;
      ib++;
      continue;
    }

    var proxB = -1;
    var proxA = -1;
    var k;

    for (k = ib + 1; k < Math.min(ib + alcance, lb.length); k++) {
      if (linhaNorm(lb[k]) === linhaNorm(la[ia])) {
        proxB = k;
        break;
      }
    }

    for (k = ia + 1; k < Math.min(ia + alcance, la.length); k++) {
      if (linhaNorm(la[k]) === linhaNorm(lb[ib])) {
        proxA = k;
        break;
      }
    }

    if (proxA !== -1 && (proxB === -1 || proxA - ia <= proxB - ib)) {
      var faltam = proxA - ia;
      res.push({
        linha: ib + 1,
        tipo: 'so-a',
        rotulo: faltam > 1 ? 'Faltam linhas aqui' : 'Falta conteúdo aqui',
        trecho: trechoLinha(b, ib + 1) || '—'
      });
      ia = proxA;
    } else if (proxB !== -1) {
      while (ib < proxB) {
        res.push({
          linha: ib + 1,
          tipo: 'so-b',
          rotulo: 'Conteúdo a mais aqui',
          trecho: trechoLinha(b, ib + 1)
        });
        ib++;
      }
    } else {
      res.push({
        linha: ib + 1,
        tipo: 'alt',
        rotulo: 'Algo diferente aqui',
        trecho: trechoLinha(b, ib + 1)
      });
      ia++;
      ib++;
    }
  }

  var map = {};
  res.forEach(function (r) {
    var chave = r.linha + ':' + r.tipo;
    if (!map[chave]) map[chave] = r;
  });

  return Object.keys(map).map(function (k) { return map[k]; })
    .sort(function (x, y) { return x.linha - y.linha; });
}

function linhaPropCss(texto, seletor, prop, valBusca) {
  if (!texto || !seletor || !prop) return null;
  var ini = texto.indexOf(seletor + ' {');
  if (ini === -1) ini = texto.indexOf(seletor + '{');
  if (ini === -1) return null;

  var resto = texto.slice(ini);
  var fimRel = resto.indexOf('}');
  var bloco = fimRel === -1 ? resto : resto.slice(0, fimRel + 1);
  var busca = prop + ':';
  var idxProp = bloco.indexOf(busca);
  if (idxProp === -1) return null;

  if (valBusca) {
    var trechoVal = bloco.slice(idxProp + busca.length);
    var fimVal = trechoVal.indexOf(';');
    var valLinha = colapsarEspacos(fimVal === -1 ? trechoVal : trechoVal.slice(0, fimVal));
    if (colapsarEspacos(String(valBusca).replace(/"/g, "'")) !== valLinha) return null;
  }

  return texto.slice(0, ini + idxProp).split('\n').length;
}

function refAtributoHtml(nome, valor) {
  return nome + '="' + valor + '"';
}

function resolverLinha(diff, tipo, a, b) {
  if (diff.linha) return diff.linha;

  var msg = diff.msg;
  var alvo = diff.tipo === 'so-a' ? a : b;

  if (diff.ref) {
    var refLinha = linhaDeTextoHtml(b, diff.ref) || linhaDeTextoHtml(a, diff.ref)
      || linhaDeTermo(b, diff.ref) || linhaDeTermo(a, diff.ref);
    if (refLinha) return refLinha;
  }
  if (diff.refB) {
    var refBLinha = linhaDeTextoHtml(b, diff.refB) || linhaDeTermo(b, diff.refB);
    if (refBLinha) return refBLinha;
  }
  if (diff.refA) {
    var refALinha = linhaDeTextoHtml(a, diff.refA) || linhaDeTermo(a, diff.refA);
    if (refALinha) return refALinha;
  }

  if (tipo === 'html') {
    var caminho = diff.caminho || (msg.match(/^(\/[^\s—:]+)/) || [])[1];
    if (caminho) {
      var linhaCaminho = linhaPorCaminhoHtml(caminho, b) || linhaPorCaminhoHtml(caminho, a);
      if (linhaCaminho) return linhaCaminho;
    }
  }

  if (tipo === 'css') {
    var linha;
    var seletorCss = diff.seletor || msg.split(/\s*\{/)[0].split(' — ')[0].trim();
    var propCss = diff.prop || diff.propEncontrada;

    if (seletorCss && propCss) {
      linha = linhaPropCss(b, seletorCss, propCss, diff.valB)
        || linhaPropCss(a, seletorCss, propCss, diff.valA)
        || linhaPropCss(b, seletorCss, propCss, null)
        || linhaPropCss(a, seletorCss, propCss, null);
      if (linha) return linha;
    }

    if (diff.propEncontrada && seletorCss) {
      linha = linhaPropCss(b, seletorCss, diff.propEncontrada, null)
        || linhaPropCss(a, seletorCss, diff.propEncontrada, null);
      if (linha) return linha;
    }

    var propRegra = msg.match(/\{\s*([^:}]+):/);
    if (propRegra) {
      linha = linhaDeTermo(b, propRegra[1].trim() + ':') || linhaDeTermo(a, propRegra[1].trim() + ':');
      if (linha) return linha;
    }

    var propAlt = msg.match(/ — ([^:]+):/);
    if (propAlt) {
      linha = linhaDeTermo(b, propAlt[1].trim() + ':') || linhaDeTermo(a, propAlt[1].trim() + ':');
      if (linha) return linha;
    }

    linha = linhaDeTermo(b, seletorCss) || linhaDeTermo(a, seletorCss);
    if (linha) return linha;

    if (seletorCss.indexOf(',') !== -1) {
      var partesSel = seletorCss.split(',');
      var pi;
      for (pi = partesSel.length - 1; pi >= 0; pi--) {
        var parte = partesSel[pi].trim();
        linha = linhaDeTermo(b, parte + ' {') || linhaDeTermo(b, parte)
          || linhaDeTermo(a, parte + ' {') || linhaDeTermo(a, parte);
        if (linha) return linha;
      }
    }

    return null;
  }

  if (tipo === 'js') {
    var m = msg.match(/B:\s*(\S+)|^(\S+)\s*—\s*só em B|A:\s*(\S+)|^(\S+)\s*—\s*só em A/);
    var tok = m && (m[1] || m[2] || m[3] || m[4]);
    if (tok) {
      return linhaDeTermo(alvo, tok) || linhaDeTermo(b, tok) || linhaDeTermo(a, tok);
    }
  }

  if (tipo === 'html') {
    var attrSo = msg.match(/:\s*(\w+)="([^"]+)"\s+só em/);
    if (attrSo) {
      var buscaAttr = refAtributoHtml(attrSo[1], attrSo[2]);
      return linhaDeTermo(alvo, buscaAttr) || linhaDeTermo(b, buscaAttr) || linhaDeTermo(a, buscaAttr);
    }

    var attrAlt = msg.match(/:\s*(\w+)\s+"([^"]*)"\s*≠\s*"([^"]*)"/);
    if (attrAlt) {
      var buscaB = refAtributoHtml(attrAlt[1], attrAlt[3]);
      var buscaA = refAtributoHtml(attrAlt[1], attrAlt[2]);
      return linhaDeTermo(b, buscaB) || linhaDeTermo(b, buscaA)
        || linhaDeTermo(a, buscaB) || linhaDeTermo(a, buscaA);
    }

    var txt = msg.match(/≠ "([^"]+)"/);
    if (txt && txt[1].length >= 2) {
      return linhaDeTextoHtml(b, txt[1]) || linhaDeTextoHtml(a, txt[1])
        || linhaDeTermo(b, txt[1]) || linhaDeTermo(a, txt[1]);
    }

    var txtA = msg.match(/texto "([^"]+)"/);
    if (txtA && txtA[1].length >= 2) {
      return linhaDeTextoHtml(b, txtA[1]) || linhaDeTextoHtml(a, txtA[1])
        || linhaDeTermo(b, txtA[1]) || linhaDeTermo(a, txtA[1]);
    }

    var tag = msg.match(/<([a-z0-9]+)>/i);
    if (tag) {
      return linhaDeTermo(alvo, '<' + tag[1]) || linhaDeTermo(b, '<' + tag[1]) || linhaDeTermo(a, '<' + tag[1]);
    }
  }

  return null;
}

function trechoLinha(texto, n) {
  var linhas = texto.split('\n');
  if (n < 1 || n > linhas.length) return '';
  return linhas[n - 1];
}

function linhaDeDiffRef(diff, texto) {
  if (diff.refA) {
    var la = linhaDeTextoHtml(texto, diff.refA) || linhaDeTermo(texto, diff.refA);
    if (la) return la;
  }
  if (diff.refB) {
    var lb = linhaDeTextoHtml(texto, diff.refB) || linhaDeTermo(texto, diff.refB);
    if (lb) return lb;
  }
  if (diff.ref) {
    var lr = linhaDeTextoHtml(texto, diff.ref) || linhaDeTermo(texto, diff.ref);
    if (lr) return lr;
  }
  if (diff.caminho) {
    var lc = linhaPorCaminhoHtml(diff.caminho, texto);
    if (lc) return lc;
  }
  return null;
}

function linhaCssNoArquivo(diff, texto, ehAluno) {
  var seletorCss = diff.seletor || (diff.msg && diff.msg.split(/\s*\{/)[0].split(' — ')[0].trim());
  var propCss = diff.prop || diff.propEncontrada;
  var val = ehAluno ? diff.valB : diff.valA;
  var linha;

  if (seletorCss && propCss) {
    linha = linhaPropCss(texto, seletorCss, propCss, val)
      || linhaPropCss(texto, seletorCss, propCss, null);
    if (linha) return linha;
  }

  if (diff.propEncontrada && seletorCss) {
    linha = linhaPropCss(texto, seletorCss, diff.propEncontrada, null);
    if (linha) return linha;
  }

  if (seletorCss) {
    linha = linhaDeTermo(texto, seletorCss);
    if (linha) return linha;
  }

  return null;
}

function resolverLinhasPar(diff, tipo, a, b) {
  var nA = null;
  var nB = null;

  if (tipo === 'html') {
    if (diff.refA) nA = linhaDeTextoHtml(a, diff.refA) || linhaDeTermo(a, diff.refA);
    if (diff.refB) nB = linhaDeTextoHtml(b, diff.refB) || linhaDeTermo(b, diff.refB);
    if (diff.caminho) {
      if (!nA) nA = linhaPorCaminhoHtml(diff.caminho, a);
      if (!nB) nB = linhaPorCaminhoHtml(diff.caminho, b);
    }
    if (diff.ref) {
      if (!nA) nA = linhaDeTextoHtml(a, diff.ref) || linhaDeTermo(a, diff.ref);
      if (!nB) nB = linhaDeTextoHtml(b, diff.ref) || linhaDeTermo(b, diff.ref);
    }
  } else if (tipo === 'css') {
    nA = linhaCssNoArquivo(diff, a, false);
    nB = linhaCssNoArquivo(diff, b, true);
  } else {
    nA = linhaDeDiffRef(diff, a);
    nB = linhaDeDiffRef(diff, b);
  }

  if (!nB) nB = resolverLinha(diff, tipo, a, b);
  if (!nA) nA = resolverLinha(diff, tipo, a, b);

  if (diff.tipo === 'so-a' && nA) nB = nA;
  if (diff.tipo === 'so-b' && nB) nA = nB;

  return { nA: nA, nB: nB };
}

function trechosParaResumo(d, tipo, a, b, nA, nB) {
  var tc = trechosCssDiff(d);
  if (tc && tc.orig && tc.aluno && !nA && !nB) {
    return { trechoOrig: tc.orig, trechoAluno: tc.aluno };
  }

  if (d.propEsperada && d.propEncontrada && d.valA !== undefined && nA && nB) {
    return {
      trechoOrig: trechoLinha(a, nA),
      trechoAluno: trechoLinha(b, nB)
    };
  }

  if (nA && nB) {
    return {
      trechoOrig: trechoLinha(a, nA),
      trechoAluno: trechoLinha(b, nB)
    };
  }

  var trechoOrig = nA ? trechoLinha(a, nA) : trechoOrigemDiff(d, tipo, a, b, nB);
  var trechoAluno = nB ? trechoLinha(b, nB) : '';
  return { trechoOrig: trechoOrig, trechoAluno: trechoAluno };
}

function tokensComEspacos(texto) {
  return texto.match(/\s+|[^\s]+/g) || [];
}

function montarHighlightTokens(segs, matchPalavra) {
  var html = '';
  var wi = 0;
  var si;
  for (si = 0; si < segs.length; si++) {
    var seg = segs[si];
    if (!/\S/.test(seg)) {
      html += escaparHtml(seg);
      continue;
    }
    if (matchPalavra[wi]) html += escaparHtml(seg);
    else html += '<mark class="diff-hl">' + escaparHtml(seg) + '</mark>';
    wi++;
  }
  return html;
}

function destacarDiffPalavras(orig, aluno) {
  var segsO = tokensComEspacos(orig);
  var segsA = tokensComEspacos(aluno);
  var palO = segsO.filter(function (s) { return /\S/.test(s); });
  var palA = segsA.filter(function (s) { return /\S/.test(s); });
  var n = palO.length;
  var m = palA.length;
  if (!n || !m) return null;

  var dp = [];
  var i;
  var j;
  for (i = 0; i <= n; i++) {
    dp[i] = [];
    for (j = 0; j <= m; j++) dp[i][j] = 0;
  }
  for (i = 1; i <= n; i++) {
    for (j = 1; j <= m; j++) {
      dp[i][j] = palO[i - 1] === palA[j - 1]
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }

  var matchO = [];
  var matchA = [];
  for (i = 0; i < n; i++) matchO[i] = false;
  for (j = 0; j < m; j++) matchA[j] = false;
  i = n;
  j = m;
  while (i > 0 && j > 0) {
    if (palO[i - 1] === palA[j - 1]) {
      matchO[i - 1] = matchA[j - 1] = true;
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }

  return {
    orig: montarHighlightTokens(segsO, matchO),
    aluno: montarHighlightTokens(segsA, matchA)
  };
}

function destacarDiffChars(orig, aluno) {
  var i = 0;
  var lenO = orig.length;
  var lenA = aluno.length;
  while (i < lenO && i < lenA && orig.charAt(i) === aluno.charAt(i)) i++;
  var jo = lenO;
  var ja = lenA;
  while (jo > i && ja > i && orig.charAt(jo - 1) === aluno.charAt(ja - 1)) {
    jo--;
    ja--;
  }
  var midO = orig.slice(i, jo);
  var midA = aluno.slice(i, ja);
  return {
    orig: escaparHtml(orig.slice(0, i))
      + (midO ? '<mark class="diff-hl">' + escaparHtml(midO) + '</mark>' : '')
      + escaparHtml(orig.slice(jo)),
    aluno: escaparHtml(aluno.slice(0, i))
      + (midA ? '<mark class="diff-hl">' + escaparHtml(midA) + '</mark>' : '')
      + escaparHtml(aluno.slice(ja))
  };
}

function destacarDiffTexto(orig, aluno) {
  orig = orig || '';
  aluno = aluno || '';
  if (orig === aluno) {
    return { orig: escaparHtml(orig), aluno: escaparHtml(aluno) };
  }
  if (!orig) {
    return { orig: '', aluno: '<mark class="diff-hl diff-hl-add">' + escaparHtml(aluno) + '</mark>' };
  }
  if (!aluno) {
    return { orig: '<mark class="diff-hl diff-hl-del">' + escaparHtml(orig) + '</mark>', aluno: '' };
  }

  var leadO = orig.match(/^\s*/)[0];
  var leadA = aluno.match(/^\s*/)[0];
  var bodyO = orig.slice(leadO.length);
  var bodyA = aluno.slice(leadA.length);
  var hlBody;
  var palO = bodyO.match(/\S+/g) || [];
  var palA = bodyA.match(/\S+/g) || [];

  if ((palO.length > 1 || palA.length > 1) && bodyO.indexOf('<') === -1 && bodyA.indexOf('<') === -1) {
    hlBody = destacarDiffPalavras(bodyO, bodyA);
  }
  if (!hlBody) hlBody = destacarDiffChars(bodyO, bodyA);

  return {
    orig: escaparHtml(leadO) + hlBody.orig,
    aluno: escaparHtml(leadA) + hlBody.aluno
  };
}

function rotuloDiffAluno(diff) {
  if (diff.propEsperada && diff.propEncontrada) {
    return 'Linha alterada (esperado ' + diff.propEsperada + ')';
  }
  if (diff.rotulo) return diff.rotulo;
  if (diff.msg && diff.msg.indexOf(' { ') !== -1) {
    if (diff.tipo === 'so-a') return 'Propriedade faltando';
    if (diff.tipo === 'so-b') return 'Propriedade a mais';
    if (diff.tipo === 'alt') return 'Valor diferente da original';
  }
  if (diff.tipo === 'so-a') return 'Linha deletada';
  if (diff.tipo === 'so-b') return 'Linha criada';
  if (diff.tipo === 'alt') return 'Linha alterada';
  return 'Linha alterada';
}

function rotuloDiffResumo(tipo) {
  if (tipo === 'so-a') return 'Linha deletada';
  if (tipo === 'so-b') return 'Linha criada';
  if (tipo === 'alt') return 'Linha alterada';
  return 'Linha original';
}

function trechosCssDiff(d) {
  if (d.valA !== undefined && d.valB !== undefined && d.prop) {
    return {
      orig: d.prop + ': ' + d.valA,
      aluno: d.prop + ': ' + d.valB
    };
  }
  var m = d.msg && d.msg.match(/ — ([^:]+): "([^"]*)" ≠ "([^"]*)"/);
  if (m) {
    return { orig: m[1] + ': ' + m[2], aluno: m[1] + ': ' + m[3] };
  }
  m = d.msg && d.msg.match(/\{\s*([^:}]+):\s*([^}]+)\s*\}\s*—/);
  if (m) {
    return { orig: null, aluno: m[1].trim() + ': ' + m[2].trim() };
  }
  return null;
}
function trechoOrigemDiff(d, tipo, a, b, nB) {
  var trechos = trechosCssDiff(d);
  if (trechos && trechos.orig) return trechos.orig;
  if (d.refA) {
    var la = linhaDeTextoHtml(a, d.refA) || linhaDeTermo(a, d.refA);
    if (la) return trechoLinha(a, la);
  }
  var nA = nB;
  if (nA > a.split('\n').length) nA = a.split('\n').length;
  return trechoLinha(a, nA);
}

function trechosHtmlDiff(d) {
  if (!d.refA || !d.refB || d.refA === d.refB) return null;
  var i = 0;
  while (i < d.refA.length && i < d.refB.length && d.refA[i] === d.refB[i]) i++;
  var start = Math.max(0, i - 14);
  var orig = d.refA.slice(start, start + 58);
  var aluno = d.refB.slice(start, start + 58);
  if (start > 0) {
    orig = '...' + orig;
    aluno = '...' + aluno;
  }
  if (start + 58 < d.refA.length) orig += '...';
  if (start + 58 < d.refB.length) aluno += '...';
  return { orig: orig, aluno: aluno };
}

function resumosDeDiffsSemanticos(diffs, tipo, a, b) {
  var map = {};
  diffs.forEach(function (d) {
    if (d.msg.indexOf('... mais diferenças') === 0) return;
    var linhas = resolverLinhasPar(d, tipo, a, b);
    var nB = linhas.nB;
    var nA = linhas.nA;
    if (!nB && !nA) return;
    if (!nB) nB = nA;
    var chave = (nA || 0) + ':' + nB + ':' + d.tipo + ':' + (d.msg || '');
    if (map[chave]) return;

    var trechos = trechosParaResumo(d, tipo, a, b, nA, nB);
    var linhaIr = nB;

    if (d.tipo === 'so-a') {
      linhaIr = Math.min(nA || nB, b.split('\n').length) || 1;
    }

    map[chave] = {
      linha: linhaIr,
      rotulo: rotuloDiffAluno(d),
      trecho: trechos.trechoAluno,
      trechoOrig: trechos.trechoOrig,
      tipo: d.tipo
    };
  });
  return Object.keys(map).map(function (k) { return map[k]; })
    .sort(function (x, y) { return x.linha - y.linha; });
}

function irParaLinha(textarea, numeroLinha) {
  var linhas = textarea.value.split('\n');
  if (numeroLinha < 1 || numeroLinha > linhas.length) return;
  var inicio = 0;
  var i;
  for (i = 0; i < numeroLinha - 1; i++) inicio += linhas[i].length + 1;
  var fim = inicio + linhas[numeroLinha - 1].length;
  textarea.focus();
  textarea.setSelectionRange(inicio, fim);
  var lh = parseFloat(getComputedStyle(textarea).lineHeight) || 20;
  textarea.scrollTop = Math.max(0, (numeroLinha - 1) * lh - textarea.clientHeight / 3);
}

function coletarMapaHtml(html) {
  html = sanitizarEntrada(html);
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  var doc = new DOMParser().parseFromString(html, 'text/html');
  var mapa = {};

  function filhos(no) {
    var cont = {};
    return Array.from(no.childNodes).map(function (filho) {
      if (filho.nodeType === Node.ELEMENT_NODE) {
        var tag = filho.tagName.toLowerCase();
        cont[tag] = (cont[tag] || 0) + 1;
        return { no: filho, path: tag + '[' + cont[tag] + ']' };
      }
      if (filho.nodeType === Node.TEXT_NODE && normalizarValorHtml(filho.textContent)) {
        return { no: filho, path: '#text' };
      }
      return null;
    }).filter(Boolean);
  }

  function percorrer(no, caminho) {
    if (no.nodeType === Node.TEXT_NODE) {
      var t = normalizarValorHtml(no.textContent);
      if (t) mapa[caminho] = { tipo: 'texto', valor: t };
      return;
    }

    if (no.nodeType !== Node.ELEMENT_NODE) return;

    var tag = no.tagName.toLowerCase();
    var attrs = {};
    Array.from(no.attributes).forEach(function (a) {
      attrs[a.name.toLowerCase()] = normalizarValorHtml(a.value);
    });
    mapa[caminho] = { tipo: 'elemento', tag: tag, attrs: attrs };

    filhos(no).forEach(function (f) {
      percorrer(f.no, caminho + '/' + f.path);
    });
  }

  percorrer(doc.documentElement, '/' + doc.documentElement.tagName.toLowerCase());
  return mapa;
}

function diffHtml(a, b) {
  var mapA = coletarMapaHtml(a);
  var mapB = coletarMapaHtml(b);
  var caminhos = {};
  Object.keys(mapA).forEach(function (c) { caminhos[c] = true; });
  Object.keys(mapB).forEach(function (c) { caminhos[c] = true; });

  var diffs = [];

  Object.keys(caminhos).sort().forEach(function (caminho) {
    var na = mapA[caminho];
    var nb = mapB[caminho];

    if (!na) {
      var diffSoB = { tipo: 'so-b', msg: caminho + ' — presente só em B', caminho: caminho };
      if (nb.tipo === 'texto') {
        if (nb.valor === '>') {
          diffSoB.ref = '</h1>>';
        } else if (nb.valor.length >= 2) {
          diffSoB.ref = nb.valor;
        }
      }
      diffs.push(diffSoB);
      return;
    }
    if (!nb) {
      var diffSoA = { tipo: 'so-a', msg: caminho + ' — presente só em A', caminho: caminho };
      if (na.tipo === 'texto') {
        if (na.valor === '>') {
          diffSoA.ref = '</h1>>';
        } else if (na.valor.length >= 2) {
          diffSoA.ref = na.valor;
        }
      }
      diffs.push(diffSoA);
      return;
    }

    if (na.tipo === 'texto' && nb.tipo === 'texto' && na.valor !== nb.valor) {
      var refTexto = nb.valor.length >= na.valor.length ? nb.valor : na.valor;
      if (refTexto.length < 4) {
        refTexto = na.valor + nb.valor;
      }
      if (na.valor === '>' || nb.valor === '>') {
        refTexto = '</h1>>';
      }
      diffs.push({
        tipo: 'alt',
        msg: caminho + ': texto "' + na.valor + '" ≠ "' + nb.valor + '"',
        caminho: caminho,
        ref: refTexto.length >= 2 ? refTexto : null,
        refA: na.valor.length >= 2 ? na.valor : null,
        refB: nb.valor.length >= 2 ? nb.valor : null
      });
      return;
    }

    if (na.tipo !== 'elemento' || nb.tipo !== 'elemento') return;

    if (na.tag !== nb.tag) {
      diffs.push({
        tipo: 'alt',
        msg: caminho + ': tag <' + na.tag + '> ≠ <' + nb.tag + '>',
        caminho: caminho
      });
    }

    var attrs = {};
    Object.keys(na.attrs).concat(Object.keys(nb.attrs)).forEach(function (nome) {
      attrs[nome] = true;
    });

    Object.keys(attrs).forEach(function (nome) {
      var va = na.attrs[nome];
      var vb = nb.attrs[nome];

      if (va === undefined) {
        diffs.push({
          tipo: 'so-b',
          msg: caminho + ': ' + nome + '="' + vb + '" só em B',
          caminho: caminho,
          ref: refAtributoHtml(nome, vb),
          refB: refAtributoHtml(nome, vb)
        });
      } else if (vb === undefined) {
        diffs.push({
          tipo: 'so-a',
          msg: caminho + ': ' + nome + '="' + va + '" só em A',
          caminho: caminho,
          ref: refAtributoHtml(nome, va),
          refA: refAtributoHtml(nome, va)
        });
      } else if (va !== vb) {
        diffs.push({
          tipo: 'alt',
          msg: caminho + ': ' + nome + ' "' + va + '" ≠ "' + vb + '"',
          caminho: caminho,
          ref: refAtributoHtml(nome, vb),
          refA: refAtributoHtml(nome, va),
          refB: refAtributoHtml(nome, vb)
        });
      }
    });
  });

  return diffs;
}

function diffCss(a, b) {
  var mapA = extrairRegrasCss(a);
  var mapB = extrairRegrasCss(b);
  var seletores = {};
  Object.keys(mapA).forEach(function (s) { seletores[s] = true; });
  Object.keys(mapB).forEach(function (s) { seletores[s] = true; });

  var diffs = [];

  Object.keys(seletores).sort().forEach(function (sel) {
    var propsA = mapA[sel];
    var propsB = mapB[sel];

    if (!propsA) {
      diffs.push({ tipo: 'so-b', msg: sel + ' { ... } — regra só em B', seletor: sel });
      return;
    }
    if (!propsB) {
      diffs.push({ tipo: 'so-a', msg: sel + ' { ... } — regra só em A', seletor: sel });
      return;
    }

    var props = {};
    Object.keys(propsA).concat(Object.keys(propsB)).forEach(function (p) {
      props[p] = true;
    });

    var soA = [];
    var soB = [];
    var alts = [];

    Object.keys(props).sort().forEach(function (prop) {
      var va = propsA[prop];
      var vb = propsB[prop];

      if (va === undefined) {
        soB.push({ prop: prop, val: vb });
      } else if (vb === undefined) {
        soA.push({ prop: prop, val: va });
      } else if (va !== vb) {
        alts.push({
          tipo: 'alt',
          rotulo: 'Valor diferente da original',
          msg: sel + ' — ' + prop + ': "' + va + '" ≠ "' + vb + '"',
          seletor: sel,
          prop: prop,
          propEncontrada: prop,
          valA: va,
          valB: vb
        });
      }
    });

    soA.forEach(function (itemA) {
      var idx = -1;
      var i;
      for (i = 0; i < soB.length; i++) {
        if (soB[i].val === itemA.val) {
          idx = i;
          break;
        }
      }
      if (idx !== -1) {
        var encontrada = soB.splice(idx, 1)[0];
        diffs.push({
          tipo: 'alt',
          msg: sel + ' — esperado ' + itemA.prop + ', encontrado ' + encontrada.prop,
          seletor: sel,
          propEsperada: itemA.prop,
          propEncontrada: encontrada.prop,
          valA: itemA.val,
          valB: encontrada.val
        });
      } else {
        diffs.push({
          tipo: 'so-a',
          msg: sel + ' { ' + itemA.prop + ': ' + itemA.val + ' } — só em A',
          seletor: sel,
          prop: itemA.prop,
          propEncontrada: itemA.prop,
          valA: itemA.val
        });
      }
    });

    soB.forEach(function (itemB) {
      diffs.push({
        tipo: 'so-b',
        msg: sel + ' { ' + itemB.prop + ': ' + itemB.val + ' } — só em B',
        seletor: sel,
        prop: itemB.prop,
        propEncontrada: itemB.prop,
        valB: itemB.val
      });
    });

    alts.forEach(function (d) {
      diffs.push(d);
    });
  });

  return diffs;
}

function tokenizarJs(js) {
  js = removerComentariosJs(js);
  var tokens = [];
  var re = /("[^"\\]*(?:\\.[^"\\]*)*"|'[^'\\]*(?:\\.[^'\\]*)*'|`[^`\\]*(?:\\.[^`\\]*)*`|\w+|\S)/g;
  var m;

  while ((m = re.exec(js)) !== null) {
    if (!/^\s+$/.test(m[0])) tokens.push(m[0]);
  }

  return tokens;
}

function diffJs(a, b) {
  var tokA = tokenizarJs(a);
  var tokB = tokenizarJs(b);
  var diffs = [];
  var i = 0;
  var j = 0;
  var limite = 80;

  while ((i < tokA.length || j < tokB.length) && diffs.length < limite) {
    if (i >= tokA.length) {
      diffs.push({ tipo: 'so-b', msg: tokB[j] + ' — só em B' });
      j++;
      continue;
    }
    if (j >= tokB.length) {
      diffs.push({ tipo: 'so-a', msg: tokA[i] + ' — só em A' });
      i++;
      continue;
    }

    if (tokA[i] === tokB[j]) {
      i++;
      j++;
      continue;
    }

    var proxA = -1;
    var proxB = -1;
    var alcance = 15;
    var k;

    for (k = j; k < Math.min(j + alcance, tokB.length); k++) {
      if (i < tokA.length && tokA[i] === tokB[k]) {
        proxB = k;
        break;
      }
    }

    for (k = i; k < Math.min(i + alcance, tokA.length); k++) {
      if (j < tokB.length && tokA[k] === tokB[j]) {
        proxA = k;
        break;
      }
    }

    if (proxA === -1 && proxB === -1) {
      diffs.push({
        tipo: 'alt',
        msg: 'A: ' + tokA[i] + '  ≠  B: ' + tokB[j]
      });
      i++;
      j++;
    } else if (proxB !== -1 && (proxA === -1 || proxB - j <= proxA - i)) {
      while (j < proxB) {
        diffs.push({ tipo: 'so-b', msg: tokB[j] + ' — só em B' });
        j++;
      }
    } else {
      while (i < proxA) {
        diffs.push({ tipo: 'so-a', msg: tokA[i] + ' — só em A' });
        i++;
      }
    }
  }

  if (diffs.length >= limite) {
    diffs.push({ tipo: 'alt', msg: '... mais diferenças não exibidas' });
  }

  return diffs;
}

var diffFns = {
  html: diffHtml,
  css: diffCss,
  js: diffJs
};

function estiloPorcentagem(pct) {
  var r;
  var g;
  var b;

  if (pct >= 100) {
    r = 0;
    g = 118;
    b = 243;
  } else if (pct <= 31) {
    r = 255;
    g = 83;
    b = 86;
  } else if (pct >= 65) {
    var t = (pct - 65) / 35;
    r = Math.round(255 + (0 - 255) * t);
    g = Math.round(210 + (118 - 210) * t);
    b = Math.round(43 + (243 - 43) * t);
  } else {
    var t2 = (pct - 31) / 34;
    r = 255;
    g = Math.round(83 + (210 - 83) * t2);
    b = Math.round(86 + (43 - 86) * t2);
  }

  var lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return {
    background: 'rgb(' + r + ',' + g + ',' + b + ')',
    color: lum > 165 ? '#1e293b' : '#fff'
  };
}

function calcularPorcentagem(totalLinhas, divergencias, igual) {
  if (igual) return 100;
  if (!totalLinhas) return 0;
  return Math.max(0, Math.min(100, Math.round(((totalLinhas - divergencias) / totalLinhas) * 100)));
}

function textoLinhas(divergencias) {
  var n = divergencias || 0;
  if (!n) return 'difere';
  return n + ' linha' + (n === 1 ? '' : 's');
}

function linhaDiffHtml(classe, num, trechoHtml, rotulo, linhaIr) {
  var attrs = linhaIr ? ' data-linha="' + linhaIr + '" role="button" tabindex="0"' : '';
  return '<div class="diff-linha diff-' + classe + '"' + attrs + '>'
    + '<span class="diff-prefix">' + (classe === 'del' ? '−' : classe === 'orig' ? ' ' : '+') + '</span>'
    + '<span class="diff-linha-num">' + (num || '·') + '</span>'
    + '<div class="diff-linha-corpo">'
    + '<span class="diff-linha-rotulo">' + escaparHtml(rotulo) + '</span>'
    + (trechoHtml ? '<code class="diff-linha-trecho">' + trechoHtml + '</code>' : '')
    + '</div></div>';
}

function renderizarDiff(tipo, resumos, igual, a, b, divergencias) {
  var painel = document.getElementById('diff-painel');
  var tb = document.getElementById('editor-b');

  tb.classList.remove('diff-igual', 'diff-diferente');

  if (!b.trim()) {
    painel.className = 'diff-painel diff-oculto';
    painel.innerHTML = '';
    return;
  }

  if (igual) {
    painel.className = 'diff-painel diff-oculto';
    painel.innerHTML = '';
    tb.classList.add('diff-igual');
    return;
  }

  tb.classList.add('diff-diferente');
  painel.className = 'diff-painel';

  var html = '<div class="diff-cabecalho">'
    + '<div class="diff-cabecalho-texto">'
    + '<h3>Linhas para revisar</h3>'
    + '<p class="diff-dica">Clique em uma linha para ir até ela no editor.</p>'
    + '<p class="diff-legenda">'
    + '<span class="diff-legenda-item diff-legenda-orig">Original</span>'
    + '<span class="diff-legenda-item diff-legenda-alt">Alterada / Criada</span>'
    + '<span class="diff-legenda-item diff-legenda-del">Deletada</span>'
    + '</p>'
    + '</div>'
    + '<span class="badge badge-linhas">' + textoLinhas(divergencias) + '</span>'
    + '</div>'
    + '<ul class="diff-lista">';

  if (resumos.length) {
    resumos.forEach(function (r) {
      var hl = destacarDiffTexto(r.trechoOrig || '', r.trecho || '');
      html += '<li class="diff-bloco diff-tipo-' + r.tipo + '">';
      if (r.tipo === 'alt' && r.trechoOrig) {
        html += linhaDiffHtml('orig', '·', hl.orig, 'Linha original', null);
      }
      if (r.tipo === 'so-a') {
        html += linhaDiffHtml('del', r.linha, hl.orig || hl.aluno, rotuloDiffResumo('so-a'), r.linha);
      } else if (r.tipo === 'so-b') {
        html += linhaDiffHtml('add', r.linha, hl.aluno, rotuloDiffResumo('so-b'), r.linha);
      } else if (r.tipo === 'alt') {
        html += linhaDiffHtml('alt', r.linha, hl.aluno, rotuloDiffResumo('alt'), r.linha);
      }
      html += '</li>';
    });
  } else {
    html += '<li class="diff-item diff-alt">Revise o arquivo — há diferenças que não batem linha a linha.</li>';
  }

  html += '</ul>';
  painel.innerHTML = html;

  painel.querySelectorAll('[data-linha]').forEach(function (item) {
    var ir = function () {
      irParaLinha(tb, parseInt(item.getAttribute('data-linha'), 10));
    };
    item.addEventListener('click', ir);
    item.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        ir();
      }
    });
  });

  painel.querySelectorAll('.diff-linha:not([data-linha])').forEach(function (item) {
    item.style.cursor = 'default';
  });

  if (resumos.length) {
    irParaLinha(tb, resumos[0].linha);
  }
}

function atualizarBadge(resultado, divergencias, totalLinhas) {
  var badge = document.getElementById('badge');
  badge.className = 'badge';
  badge.style.background = '';
  badge.style.color = '';

  if (resultado === null) {
    badge.textContent = 'vazio';
    badge.classList.add('badge-pendente');
    return;
  }

  if (resultado === true) {
    badge.textContent = 'idêntico';
    badge.classList.add('badge-igual');
    return;
  }

  var pct = calcularPorcentagem(totalLinhas, divergencias, false);
  var estilo = estiloPorcentagem(pct);
  badge.textContent = pct + '% correto';
  badge.classList.add('badge-pct');
  badge.style.background = estilo.background;
  badge.style.color = estilo.color;
}

function compararTipo(tipo) {
  var a = sanitizarEntrada(document.getElementById(tipo + '-a').value);
  var b = sanitizarEntrada(document.getElementById('editor-b').value);

  if (!b.trim()) {
    atualizarBadge(null, 0, 0);
    renderizarDiff(tipo, [], null, a, b, 0);
    return { ok: null, divergencias: 0 };
  }

  var totalLinhas = b.split('\n').length;
  var normA = normalizadores[tipo](a);
  var normB = normalizadores[tipo](b);
  var igual = normA === normB;
  var diffsSem = igual ? [] : diffFns[tipo](a, b).filter(function (d) {
    return d.msg.indexOf('... mais diferenças') !== 0;
  });

  if (igual) {
    atualizarBadge(true, 0, totalLinhas);
    renderizarDiff(tipo, [], true, a, b, 0);
    return { ok: true, divergencias: 0 };
  }

  var resumos = resumosDeDiffsSemanticos(diffsSem, tipo, a, b);
  var divergencias = resumos.length || diffsSem.length;

  atualizarBadge(false, divergencias, totalLinhas);
  renderizarDiff(tipo, resumos, false, a, b, divergencias);
  return { ok: false, divergencias: divergencias };
}

var tipoAtual = null;
var timerCompare = null;

var logosTipo = {
  padrao: '<svg class="tipo-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#0076F3" d="M8 4h32l-3 34-13 4-13-4L8 4z"/><path fill="#fff" d="M18 14h12v3H18v7h12v3H18v7h8v3h-8z"/></svg>',
  html: '<svg class="tipo-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FF5356" d="M8 4h32l-3 34-13 4-13-4L8 4z"/><path fill="#fff" d="M24 8.5 33.2 11l-.6 6.8H24v2.9h8.5l-.8 9.2L24 33.1l-.1-.03-5.9-1.6-.4-4.4h2.9l.2 2.3 3.2.9v-9.2H18.6l-.6-6.8L24 8.5z"/></svg>',
  css: '<svg class="tipo-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#9900CC" d="M8 4h32l-3 34-13 4-13-4L8 4z"/><path fill="#fff" d="M24 8.5 33.2 11l-.6 6.8H24v2.9h8.5l-.8 9.2L24 33.1l-.1-.03-5.9-1.6-.4-4.4h2.9l.2 2.3 3.2.9v-9.2H18.6l-.6-6.8L24 8.5z"/></svg>',
  js: '<svg class="tipo-logo" viewBox="0 0 48 48" aria-hidden="true"><rect fill="#FFD22B" width="48" height="48" rx="6"/><text x="24" y="32" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="800" fill="#5c4a00">JS</text></svg>'
};

var titulosTipo = {
  padrao: 'Comparador',
  html: 'HTML',
  css: 'CSS',
  js: 'JavaScript'
};

var dropTextos = {
  padrao: { titulo: 'Arraste seu arquivo aqui', sub: 'HTML, CSS ou JavaScript — ou clique para selecionar' },
  html: { titulo: 'Arraste o .html aqui', sub: 'ou clique para selecionar' },
  css: { titulo: 'Arraste o .css aqui', sub: 'ou clique para selecionar' },
  js: { titulo: 'Arraste o .js aqui', sub: 'ou clique para selecionar' }
};

var placeholdersTipo = {
  padrao: 'Cole seu código aqui...',
  html: 'Cole seu HTML aqui...',
  css: 'Cole seu CSS aqui...',
  js: 'Cole seu JavaScript aqui...'
};

function detectarTipoPorArquivo(nome) {
  var ext = ((nome || '').match(/\.([^.]+)$/) || [])[1];
  if (!ext) return null;
  ext = ext.toLowerCase();
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'css') return 'css';
  if (ext === 'js') return 'js';
  return null;
}

function detectarTipoPorConteudo(texto) {
  if (!texto || !texto.trim()) return null;
  var t = texto.trim();

  if (/^<!DOCTYPE\s+html/i.test(t) || /^<html[\s>]/i.test(t)) return 'html';
  if (/^<\w+[\s>]/.test(t) && /<\/\w+>/.test(t)) return 'html';

  if (!/^</.test(t.slice(0, 20))) {
    if (/@(media|keyframes|import|font-face)\b/.test(t)) return 'css';
    if (/[\w#.\[\]:,-]+\s*\{[\s\S]*:[^;]+;/.test(t) && !/\b(function|const|let|var)\s+\w+\s*=/.test(t.slice(0, 200))) {
      return 'css';
    }
  }

  if (/\b(function|const|let|var)\b/.test(t)) return 'js';
  if (/=>/.test(t)) return 'js';
  if (/\b(document|window|console)\./.test(t)) return 'js';

  return null;
}

function aplicarTema(tipo) {
  var chave = tipo || 'padrao';
  var card = document.getElementById('card');
  card.className = 'tipo-card tipo-' + chave;
  document.getElementById('logo-wrap').innerHTML = logosTipo[chave];
  document.getElementById('titulo-tipo').textContent = titulosTipo[chave];
  document.getElementById('drop-titulo').textContent = dropTextos[chave].titulo;
  document.getElementById('drop-sub').textContent = dropTextos[chave].sub;
  document.getElementById('editor-b').placeholder = placeholdersTipo[chave];
}

function definirTipo(tipo) {
  tipoAtual = tipo || null;
  aplicarTema(tipoAtual);
}

function agendarComparacao() {
  clearTimeout(timerCompare);
  timerCompare = setTimeout(function () {
    if (tipoAtual) compararTipo(tipoAtual);
    else {
      atualizarBadge(null, 0, 0);
      renderizarDiff(null, [], null, '', document.getElementById('editor-b').value, 0);
    }
  }, 1000);
}

function aoEditar() {
  var texto = document.getElementById('editor-b').value;
  if (!texto.trim()) {
    definirTipo(null);
    atualizarBadge(null, 0, 0);
    renderizarDiff(null, [], null, '', '', 0);
    return;
  }
  var detectado = detectarTipoPorConteudo(texto);
  if (detectado) {
    if (tipoAtual !== detectado) definirTipo(detectado);
  } else if (!tipoAtual) {
    atualizarBadge(null, 0, 0);
    renderizarDiff(null, [], null, '', texto, 0);
    return;
  }
  agendarComparacao();
}

function lerArquivoTexto(arquivo) {
  var leitor = new FileReader();
  leitor.onload = function (e) {
    var texto = sanitizarEntrada(e.target.result);
    document.getElementById('editor-b').value = texto;
    var tipo = detectarTipoPorArquivo(arquivo.name) || detectarTipoPorConteudo(texto);
    definirTipo(tipo);
    agendarComparacao();
  };
  leitor.readAsText(arquivo, 'UTF-8');
}

function configurarEditor() {
  document.getElementById('editor-b').addEventListener('input', aoEditar);
}

function carregarArquivo(input) {
  var arquivo = input.files[0];
  if (!arquivo) return;
  lerArquivoTexto(arquivo);
}

function configurarDropzone() {
  var zona = document.getElementById('dropzone');
  var input = document.getElementById('file-b');

  zona.addEventListener('click', function () {
    input.click();
  });

  zona.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      input.click();
    }
  });

  zona.addEventListener('dragover', function (e) {
    e.preventDefault();
    zona.classList.add('drop-ativo');
  });

  zona.addEventListener('dragleave', function () {
    zona.classList.remove('drop-ativo');
  });

  zona.addEventListener('drop', function (e) {
    e.preventDefault();
    zona.classList.remove('drop-ativo');
    var arquivo = e.dataTransfer.files[0];
    if (arquivo) lerArquivoTexto(arquivo);
  });

  input.addEventListener('change', function () {
    carregarArquivo(this);
  });
}

function carregarPadroes() {
  var extensoes = { html: 'html', css: 'css', js: 'js' };

  Object.keys(extensoes).forEach(function (tipo) {
    fetch('default/A.' + extensoes[tipo])
      .then(function (res) {
        if (!res.ok) return null;
        return res.text();
      })
      .then(function (texto) {
        if (texto !== null) {
          document.getElementById(tipo + '-a').value = sanitizarEntrada(texto);
        }
      })
      .catch(function () {});
  });
}

definirTipo(null);
configurarDropzone();
configurarEditor();
carregarPadroes();

if (!ehHost) {
  document.body.classList.add('modo-aluno');
}
