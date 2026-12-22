/* ==========================================================================
   LicitationBiznis — Melhorias UX Profissional (camada 47)
   --------------------------------------------------------------------------
   Camada de apresentação carregada por último (via loader no fim de
   js/46-protecoes-complementares.js). Segue o padrão das camadas
   "moderno" (27–46): envolve funções existentes, não reescreve fórmulas,
   não muda persistência e não toca em dados. Tudo aqui é defensivo:
   cada bloco roda em try/catch e só atua quando encontra os elementos.
   --------------------------------------------------------------------------
   1. Unifica lucro/custo/a receber em Empenhos Pendentes (KPI = rodapé),
      com tooltip em cada métrica e lucro negativo em vermelho.
   2. Painel de detalhe largo (CSS) + rótulos de data no detalhe.
   3. Status único: "CONTRATO VENCIDO + Ativo" vira "Vencido";
      "Sem compras" some quando há compras registradas.
   4. Rotula cada data e sinaliza finalização futura como "a confirmar".
   5. "iten(s)" -> "item(ns)" em todo o texto visível.
   6. Menu recolhido com ícones + tooltip; sino com contador.
   7. Gráfico mensal de empenhos: reconstrói os dados quando vem vazio.
   8. Modais dentro da altura da janela (CSS) + placeholder com title.
   9. Paleta sóbria, selos consistentes, hover nas tabelas, estados vazios,
      variação mensal nos KPIs de lucro e feedback ao exportar.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__lbMelhoriasUX) return;
  window.__lbMelhoriasUX = true;

  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function safe(label, fn) { try { fn(); } catch (e) { if (window.console) console.warn('[melhorias-ux] ' + label + ':', e); } }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parseBRL(text) {
    if (text == null) return NaN;
    var t = String(text).replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.');
    var v = parseFloat(t);
    return isNaN(v) ? NaN : v;
  }
  function isNegativeMoney(text) {
    var t = String(text || '').trim();
    return /^-\s*R\$/.test(t) || /^\(\s*R\$/.test(t) || /-\s*[\d.,]+\s*$/.test(t) && t.indexOf('-') === 0;
  }
  function lucroCompra(c) {
    if (c.luc !== undefined && c.luc !== null) return Number(c.luc) || 0;
    return (Number(c.rec) || 0) - (Number(c.vtotal) || 0) - (Number(c.custo) || 0);
  }
  function comprasSemPagamento(e) {
    return (e.compras || []).filter(function (c) { return !c.dpag || c.dpag === ''; });
  }

  /* ------------------------------------------------------------------ 5 */
  /* "iten(s)" -> "item(ns)" em todo o texto visível, inclusive conteúdo
     renderizado depois (MutationObserver com debounce). */
  function corrigirItens(root) {
    var walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || node.nodeValue.indexOf('iten(s)') < 0) return NodeFilter.FILTER_REJECT;
        var p = node.parentElement;
        if (p && /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) { node.nodeValue = node.nodeValue.split('iten(s)').join('item(ns)').split('Iten(s)').join('Item(ns)'); });
  }
  var itensTimer = null;
  function observarItens() {
    corrigirItens(document.body);
    if (!window.MutationObserver) return;
    new MutationObserver(function () {
      if (itensTimer) return;
      itensTimer = setTimeout(function () { itensTimer = null; corrigirItens(document.body); }, 250);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /* ------------------------------------------------------------- 1 e 9 */
  /* Definições únicas das métricas de empenho (a mesma base em KPI e rodapé):
     - Total comprado: soma do vtotal das compras registradas; empenho sem
       compra soma R$ 0,00 (antes o rodapé somava o valor do empenho).
     - Lucro empenhado: lucro das compras AINDA SEM PAGAMENTO.
     - Lucro total das compras: lucro de TODAS as compras.
     - A receber: valor a receber das compras sem pagamento. */
  var DEFINICOES_METRICAS = {
    'Lucro empenhado': 'Lucro das compras ainda sem pagamento: recebido − custo − impostos. Não inclui compras já pagas.',
    'Lucro total das compras': 'Lucro de todas as compras do empenho, pagas ou não.',
    'Lucro recebido': 'Lucro das compras com data de pagamento registrada.',
    'Total comprado': 'Soma dos valores das compras registradas. Empenho sem compras soma R$ 0,00.',
    'A receber': 'Valor a receber das compras ainda sem pagamento.',
    'Total empenhado': 'Soma dos valores dos empenhos filtrados.',
    'Lucro no mês': 'Lucro das compras pagas no mês exibido, pela data de pagamento.'
  };
  function aplicarTooltipsMetricas() {
    $$('.em-label, .ef-label, .card-label, .dm-label').forEach(function (label) {
      var texto = (label.textContent || '').trim();
      var def = DEFINICOES_METRICAS[texto];
      if (!def || label.querySelector('.lb-metric-help')) return;
      label.title = def;
      var ajuda = document.createElement('span');
      ajuda.className = 'lb-metric-help';
      ajuda.textContent = '?';
      ajuda.title = def;
      ajuda.setAttribute('aria-label', def);
      label.appendChild(ajuda);
    });
    // Rótulo ambíguo do KPI (índice 2 de Empenhos Pendentes / Finalizados):
    // era "Lucro empenhado / total comprado" sem dizer que é uma margem.
    $$('#tab-empenhos .em-label, #tab-emp-finalizados .ef-label').forEach(function (label) {
      var t = (label.textContent || '').trim();
      if (t.indexOf('Lucro empenhado / total comprado') === 0 || t.indexOf('Lucro recebido / total comprado') === 0) {
        var base = t.split('?')[0];
        label.childNodes[0].textContent = base.replace(' / total comprado', ' (margem sobre o total comprado)');
        label.title = 'Margem: lucro dividido pelo total comprado, na mesma base do indicador.';
      }
    });
  }

  /* Confere e, se preciso, corrige o rodapé de Empenhos Pendentes para usar
     exatamente a mesma base dos KPIs. Roda depois de cada renderE(). */
  function conferirTotaisEmpenhos() {
    var pane = $('tab-empenhos');
    if (!pane || typeof window.DB === 'undefined' || !DB.empenhos) return;
    var linhas = $$('#tbody-empenhos > tr').filter(function (tr) { return tr.cells.length >= 8; });
    if (!linhas.length) return;
    var porNum = {};
    DB.empenhos.forEach(function (e) { porNum[String(e.num)] = e; });
    var totalComprado = 0, lucroEmpenhado = 0, lucroTotal = 0, aReceber = 0, totalEmpenhado = 0;
    linhas.forEach(function (tr) {
      var num = (tr.cells[0] && tr.cells[0].textContent || '').trim();
      var e = porNum[num];
      if (!e) return;
      var compras = e.compras || [];
      var comprado = compras.reduce(function (s, c) { return s + (Number(c.vtotal) || 0); }, 0);
      totalComprado += comprado;
      lucroTotal += compras.reduce(function (s, c) { return s + lucroCompra(c); }, 0);
      lucroEmpenhado += comprasSemPagamento(e).reduce(function (s, c) { return s + lucroCompra(c); }, 0);
      aReceber += comprasSemPagamento(e).reduce(function (s, c) { return s + (Number(c.rec) || 0); }, 0);
      totalEmpenhado += Number(e.vem) || Number(e.vunit) * Number(e.qtd) || 0;
    });
    // Só os dois totais cuja divergência foi comprovada são reescritos:
    // - Total comprado: o rodapé original somava o valor do empenho
    //   (eVals.tot) quando não havia compras; o KPI soma só as compras.
    // - Lucro: o rodapé original somava TODAS as compras; o KPI
    //   "Lucro empenhado" soma só as compras sem pagamento.
    // "Total empenhado" e "A receber" mantêm o cálculo original; aqui só
    // ganham tooltip explicando a base.
    var ids = { 'tfoot-e-compra': totalComprado, 'tfoot-e-lucro': lucroEmpenhado };
    Object.keys(ids).forEach(function (id) {
      var cel = $(id);
      if (!cel || typeof window.fmt !== 'function') return;
      var esperado = fmt(ids[id]);
      if (cel.textContent.trim() !== esperado) cel.textContent = esperado;
      cel.title = id === 'tfoot-e-lucro'
        ? 'Lucro empenhado: apenas compras sem pagamento (mesma base do KPI).'
        : 'Total comprado: soma das compras registradas; sem compras soma R$ 0,00.';
    });
    var vem = $('tfoot-e-vem');
    if (vem) vem.title = 'Total empenhado: soma dos valores dos empenhos filtrados.';
    var areceber = $('tfoot-e-areceber');
    if (areceber) areceber.title = 'A receber: valor a receber dos empenhos filtrados.';
    var tf = $('tfoot-empenhos-row');
    if (tf) tf.title = 'Totais dos resultados filtrados, na mesma base dos indicadores acima. Lucro empenhado = apenas compras sem pagamento; total comprado = apenas compras registradas.';
    // Por linha: a coluna "Total comprado" também herdava o valor do empenho
    // (eVals.tot) quando não havia compras; corrige para a soma das compras.
    var head = $$('#tab-empenhos thead th');
    var idxCompra = -1;
    head.forEach(function (th, i) { if ((th.textContent || '').trim() === 'Total comprado') idxCompra = i; });
    if (idxCompra >= 0 && typeof window.fmt === 'function') {
      linhas.forEach(function (tr) {
        var num = (tr.cells[0] && tr.cells[0].textContent || '').trim();
        var e = porNum[num];
        if (!e || !tr.cells[idxCompra]) return;
        var comprado = (e.compras || []).reduce(function (s, c) { return s + (Number(c.vtotal) || 0); }, 0);
        var cel = tr.cells[idxCompra];
        if (cel.textContent.trim() !== fmt(comprado)) cel.textContent = fmt(comprado);
        cel.title = 'Soma das compras registradas; empenho sem compras soma R$ 0,00.';
      });
    }
    // Cabeçalho da coluna de lucro: deixa explícita a base (sem pagamento).
    var thLucro = $('sort-empenhos-lucroCompras');
    if (thLucro && thLucro.textContent.trim() === 'Lucro das compras') {
      thLucro.textContent = 'Lucro empenhado (sem pagto.)';
      thLucro.title = 'Lucro das compras ainda sem pagamento — mesma base do KPI "Lucro empenhado".';
    }
    var nota = pane.querySelector('.em-note');
    if (nota) nota.textContent = 'Indicadores e totais refletem todos os resultados filtrados, na mesma base. Lucro empenhado = apenas compras sem pagamento; total comprado = soma das compras registradas.';
  }

  /* ------------------------------------------------------------- 1 e 9 */
  /* Lucro negativo em vermelho (KPI, tabelas e dashboard). */
  function destacarLucroNegativo() {
    $$('.em-value, .ef-value, .card-value, td.money, .dm-value, td').forEach(function (el) {
      if (el.children.length) return;
      if (isNegativeMoney(el.textContent)) el.classList.add('lb-negativo');
      else el.classList.remove('lb-negativo');
    });
  }

  /* ------------------------------------------------------------------ 3 */
  /* Status único e claro. */
  function normalizarStatus() {
    // Contratos Ativos: linha com "CONTRATO VENCIDO" não pode ter status "Ativo".
    $$('#tbody-disputas > tr').forEach(function (tr) {
      var texto = tr.textContent || '';
      if (/CONTRATO\s+VENCIDO/i.test(texto)) {
        $$('td', tr).forEach(function (td) {
          if (td.textContent.trim() === 'Ativo') {
            td.innerHTML = '<span class="lb-badge lb-badge--vencido">Vencido</span>';
            td.title = 'Contrato vencido (prazo encerrado).';
          }
        });
      }
    });
    // Empenhos Pendentes: "Sem compras" só vale quando não há compras.
    if (typeof window.DB !== 'undefined' && DB.empenhos) {
      var porNum = {};
      DB.empenhos.forEach(function (e) { porNum[String(e.num)] = e; });
      $$('#tbody-empenhos > tr').forEach(function (tr) {
        var num = (tr.cells[0] && tr.cells[0].textContent || '').trim();
        var e = porNum[num];
        if (!e || !(e.compras || []).length) return;
        $$('td', tr).forEach(function (td) {
          var t = td.textContent.trim();
          if (/^sem compras$/i.test(t) || /^sem contagem$/i.test(t)) {
            td.innerHTML = '<span class="lb-badge lb-badge--pendente">Compras registradas</span>';
            td.title = (e.compras || []).length + ' compra(s) registrada(s) neste empenho.';
          }
        });
      });
    }
    // Selos genéricos de situação passam a usar a paleta única.
    $$('.estado-badge, .em-state, .ef-state').forEach(function (el) {
      var t = (el.textContent || '').trim().toLowerCase();
      if (/vencid/.test(t)) el.classList.add('lb-badge--vencido');
      else if (/pago|recebido|finalizad/.test(t)) el.classList.add('lb-badge--ativo');
      else if (/pendente|aguard/.test(t)) el.classList.add('lb-badge--pendente');
      else if (/recurso/.test(t)) el.classList.add('lb-badge--recurso');
    });
  }

  /* ------------------------------------------------------------------ 4 */
  /* Rotular cada data e sinalizar finalização futura ("a confirmar"). */
  function rotularDatas() {
    // Cabeçalhos de tabela: "Data" genérico vira "Data de assinatura".
    $$('th').forEach(function (th) {
      var t = (th.textContent || '').trim();
      if (t === 'Data') { th.textContent = 'Data de assinatura'; th.title = 'Data de assinatura do contrato.'; }
      else if (t === 'Finalizada em') { th.title = 'Data de encerramento do contrato.'; }
      else if (/^Dt\.?\s*Pagamento$/i.test(t)) { th.textContent = 'Data de pagamento'; th.title = 'Data em que o pagamento foi recebido.'; }
      else if (t === 'Data de cadastro') { th.title = 'Data em que o registro foi criado no sistema.'; }
    });
    // Finalização futura: data maior que hoje não é fato — mostra "a confirmar".
    var hoje = todayISO();
    $$('#tbody-finalizadas > tr').forEach(function (tr) {
      var head = $$('#tab-finalizadas thead th');
      var idx = -1;
      head.forEach(function (th, i) { if (/Finalizada em/i.test(th.textContent)) idx = i; });
      if (idx < 0 || !tr.cells[idx]) return;
      var cel = tr.cells[idx];
      var txt = (cel.textContent || '').trim();
      var m = txt.match(/(\d{2})\/(\d{2})\/(\d{4})/);
      if (!m) return;
      var iso = m[3] + '-' + m[2] + '-' + m[1];
      if (iso > hoje) {
        cel.innerHTML = '<span class="lb-data-futura" title="Data de finalização futura (' + txt + ') — a confirmar. O registro indica uma data posterior a hoje.">a confirmar</span>';
      }
    });
    // Detalhe do contrato: "Data do contrato" ganha o rótulo "(assinatura)".
    $$('#popup-d-body [class*="label"], #popup-d-body dt, #popup-e-body [class*="label"], #popup-e-body dt').forEach(function (el) {
      var t = (el.textContent || '').trim();
      if (t === 'Data do contrato') el.textContent = 'Data do contrato (assinatura)';
      else if (t === 'Data de finalização') el.textContent = 'Data de finalização (encerramento)';
    });
  }

  /* ------------------------------------------------------------------ 6 */
  /* Menu recolhido: tooltips com o nome de cada item; sino com contador. */
  function prepararMenuENotificacoes() {
    $$('.tabs .tab-btn').forEach(function (btn) {
      var nome = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      if (nome && !btn.title) btn.title = nome;
      if (nome) btn.setAttribute('aria-label', nome);
    });
    var toggle = document.querySelector('.sidebar-toggle');
    if (toggle && !toggle.title) toggle.title = 'Mostrar/ocultar menu (ícones)';
    var bell = $('notif-bell');
    if (bell && !bell.title) bell.title = 'Notificações';
    atualizarBadgeNotificacoes();
    var lista = $('notif-list');
    if (lista && window.MutationObserver) {
      new MutationObserver(function () { atualizarBadgeNotificacoes(); }).observe(lista, { childList: true, subtree: true, characterData: true });
    }
  }
  function atualizarBadgeNotificacoes() {
    var badge = $('notif-badge'), lista = $('notif-list');
    if (!badge || !lista) return;
    var texto = (lista.textContent || '');
    if (/Sem alertas/i.test(texto)) { badge.classList.remove('lb-on'); badge.style.display = 'none'; badge.textContent = '0'; return; }
    var itens = $$('.notif-item, li, .notif-card', lista).filter(function (el) { return (el.textContent || '').trim().length > 3; });
    var n = itens.length || (texto.trim() ? 1 : 0);
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.classList.toggle('lb-on', n > 0);
    badge.style.display = n > 0 ? 'inline-flex' : 'none';
    var bell = $('notif-bell');
    if (bell) bell.title = n > 0 ? n + ' notificação(ões)' : 'Notificações';
  }

  /* ------------------------------------------------------------------ 7 */
  /* Gráfico mensal: se vier vazio mas há empenhos finalizados com pagamento,
     reconstrói a série a partir das datas de pagamento (dpag, dreceb ou
     data de finalização), nos últimos 12 meses. */
  function corrigirGraficoMensal() {
    if (typeof window.graficos === 'undefined' || !window.Chart) return;
    var canvas = $('grafico-lucro-mensal');
    if (!canvas) return;
    var chart = null;
    Object.keys(graficos).forEach(function (k) {
      var c = graficos[k];
      if (c && c.canvas === canvas) chart = c;
    });
    if (!chart || !DB || !DB.empenhos) return;
    var dados = (chart.data.datasets || []).reduce(function (s, ds) { return s + (ds.data || []).reduce(function (a, v) { return a + (Number(v) || 0); }, 0); }, 0);
    if (dados !== 0) return; // já tem dados: não mexe
    var porMes = {};
    DB.empenhos.filter(function (e) { return e.finalizado; }).forEach(function (e) {
      (e.compras || []).forEach(function (c) {
        var d = c.dpag || c.dreceb || e.dataFinalizacao || e.data || '';
        if (!d || d.length < 7) return;
        var mes = String(d).substring(0, 7);
        porMes[mes] = porMes[mes] || { rec: 0, luc: 0 };
        porMes[mes].rec += Number(c.rec) || 0;
        porMes[mes].luc += lucroCompra(c);
      });
    });
    var meses = Object.keys(porMes).sort().slice(-12);
    if (!meses.length) return; // sem nenhuma data de pagamento: mantém o estado vazio desenhado
    var nomes = meses.map(function (m) {
      var p = m.split('-');
      return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
    });
    chart.data.labels = nomes;
    if (chart.data.datasets[0]) chart.data.datasets[0].data = meses.map(function (m) { return porMes[m].rec; });
    if (chart.data.datasets[1]) chart.data.datasets[1].data = meses.map(function (m) { return porMes[m].luc; });
    chart.update('none');
    var card = canvas.closest('.chart-card');
    if (card) {
      var vazio = card.querySelector('.lb-empty');
      if (vazio) vazio.remove();
      var nota = card.querySelector('.dm-note');
      if (nota) nota.textContent = 'Recebido e lucro por mês, pela data de pagamento das compras (reconstruído a partir dos empenhos finalizados).';
    }
  }

  /* ------------------------------------------------------------------ 9 */
  /* Estados vazios desenhados (em vez de "Não há dados para o gráfico"). */
  function desenharEstadosVazios() {
    $$('.chart-card').forEach(function (card) {
      var canvas = card.querySelector('canvas');
      if (!canvas || card.querySelector('.lb-empty')) return;
      var texto = (card.textContent || '');
      if (/Não há dados para o gráfico/i.test(texto)) {
        var div = document.createElement('div');
        div.className = 'lb-empty';
        div.innerHTML = '<span class="lb-empty-icon">📊</span><div class="lb-empty-title">Sem dados para este período</div><div class="lb-empty-sub">Ajuste o filtro de analista ou período, ou registre um pagamento para ver o gráfico.</div>';
        card.appendChild(div);
      }
    });
    $$('td[colspan]').forEach(function (td) {
      if (/Não há dados|Nenhum .* encontrado/i.test(td.textContent || '')) td.classList.add('lb-empty-cell');
    });
  }

  /* ------------------------------------------------------------------ 9 */
  /* Variação mensal nos KPIs de lucro (mês atual vs mês anterior). */
  function adicionarVariacaoLucro() {
    if (typeof window.DB === 'undefined' || !DB.empenhos || typeof window.fmt !== 'function') return;
    var hoje = new Date();
    var mesAtual = hoje.toISOString().substring(0, 7);
    var mesAnt = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1).toISOString().substring(0, 7);
    function somaLucro(mes) {
      var total = 0;
      DB.empenhos.forEach(function (e) {
        (e.compras || []).forEach(function (c) {
          if (c.dpag && String(c.dpag).substring(0, 7) === mes) total += lucroCompra(c);
        });
      });
      return total;
    }
    var cur = somaLucro(mesAtual), prev = somaLucro(mesAnt);
    var texto;
    if (!prev) texto = cur ? 'sem base no mês anterior' : 'sem movimento nos dois meses';
    else {
      var p = ((cur - prev) / Math.abs(prev)) * 100;
      texto = (p >= 0 ? '▲ +' : '▼ −') + Math.abs(p).toFixed(1).replace('.', ',') + '% vs mês anterior';
    }
    $$('.em-label, .ef-label, .card-label').forEach(function (label) {
      if (/^Lucro no mês/.test((label.textContent || '').trim()) && !label.parentElement.querySelector('.lb-variacao')) {
        var span = document.createElement('div');
        span.className = 'lb-variacao em-sub';
        span.style.cssText = 'font-size:11px;color:var(--lb-muted,#566779);margin-top:2px;';
        span.textContent = texto + ' · ' + fmt(cur) + ' em ' + mesAtual.substring(5) + '/' + mesAtual.substring(0, 4);
        label.parentElement.appendChild(span);
      }
    });
  }

  /* ------------------------------------------------------------------ 9 */
  /* Feedback visual ao exportar (toast de confirmação). */
  function envolverExportacao() {
    ['exportXLSX', 'exportCSV'].forEach(function (nome) {
      var orig = window[nome];
      if (typeof orig !== 'function' || orig.__lbMelhorias) return;
      function wrapped() {
        var r = orig.apply(this, arguments);
        setTimeout(function () {
          if (typeof window.toast === 'function') toast('Exportação concluída. Verifique o download.', 'success');
        }, 600);
        return r;
      }
      wrapped.__lbMelhorias = true;
      window[nome] = wrapped;
    });
  }

  /* ------------------------------------------------------------------ 8 */
  /* Placeholder cortado: title com o texto completo. */
  function corrigirPlaceholders() {
    $$('input[placeholder], textarea[placeholder]').forEach(function (el) {
      if (el.placeholder && !el.title) el.title = el.placeholder;
    });
  }

  /* Roda depois de cada renderização principal. */
  function aposRender() {
    safe('tooltips-metricas', aplicarTooltipsMetricas);
    safe('totais-empenhos', conferirTotaisEmpenhos);
    safe('lucro-negativo', destacarLucroNegativo);
    safe('status', normalizarStatus);
    safe('datas', rotularDatas);
    safe('grafico-mensal', corrigirGraficoMensal);
    safe('estados-vazios', desenharEstadosVazios);
    safe('variacao-lucro', adicionarVariacaoLucro);
    safe('placeholders', corrigirPlaceholders);
    safe('badge-notificacoes', atualizarBadgeNotificacoes);
  }

  function envolverRenderizadores() {
    ['renderE', 'renderEmpFinalizados', 'renderFinalizadas', 'renderD', 'atualizarDashboard', 'atualizarPainel', 'renderAcomp'].forEach(function (nome) {
      var orig = window[nome];
      if (typeof orig !== 'function' || orig.__lbMelhorias) return;
      function wrapped() {
        var r = orig.apply(this, arguments);
        setTimeout(aposRender, 0);
        return r;
      }
      wrapped.__lbMelhorias = true;
      window[nome] = wrapped;
    });
  }

  function init() {
    safe('itens', observarItens);
    safe('menu-notificacoes', prepararMenuENotificacoes);
    safe('exportacao', envolverExportacao);
    // Os renderizadores das camadas "moderno" são definidos depois deste
    // arquivo em alguns carregamentos: tenta envolver agora e de novo.
    envolverRenderizadores();
    var tentativas = 0;
    var t = setInterval(function () {
      envolverRenderizadores();
      if (++tentativas >= 20) clearInterval(t);
    }, 250);
    safe('pos-render-inicial', function () { setTimeout(aposRender, 400); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
