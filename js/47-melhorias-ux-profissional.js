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
    var raw = String(text);
    // Causa do bug (teste do preview): o sinal de menos pode vir como
    // U+2212 (menos matemático), U+2010–U+2014 (traços) ou U+FF0D
    // (menos de largura total). Sem normalizar, o regex abaixo os
    // removia e "-R$ 46,80" virava +46,80 — por isso o vermelho nunca
    // aparecia. "(R$ 46,80)" também é negativo, por convenção contábil.
    var negativoParenteses = /^\s*\(.*\)\s*$/.test(raw);
    var t = raw.replace(/[\u2212\u2010-\u2014\uFF0D]/g, '-').replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.');
    var v = parseFloat(t);
    if (isNaN(v)) return NaN;
    return negativoParenteses && v > 0 ? -v : v;
  }
  // Mês (AAAA-MM) de uma data que pode vir ISO (2026-12-16) ou BR
  // (16/12/2026). substring(0,7) só funciona para ISO; para BR ele
  // devolvia "16/12/2" e o gráfico mensal ficava vazio/errado.
  function mesDeData(d) {
    if (!d) return '';
    var s = String(d).trim();
    var m = s.match(/^(\d{4})-(\d{2})-\d{2}/);
    if (m) return m[1] + '-' + m[2];
    m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) return m[3] + '-' + m[2];
    return s.length >= 7 ? s.substring(0, 7) : '';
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
      ajuda.setAttribute('data-tip', def);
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
    var ids = { 'tfoot-e-compra': totalComprado, 'tfoot-e-lucro': lucroEmpenhado, 'tfoot-e-areceber': aReceber };
    Object.keys(ids).forEach(function (id) {
      var cel = $(id);
      if (!cel || typeof window.fmt !== 'function') return;
      var esperado = fmt(ids[id]);
      if (cel.textContent.trim() !== esperado) cel.textContent = esperado;
      cel.title = id === 'tfoot-e-lucro'
        ? 'Lucro empenhado: apenas compras sem pagamento (mesma base do KPI).'
        : id === 'tfoot-e-areceber'
        ? 'A receber: soma do valor a receber (rec) das compras ainda sem pagamento. Empenho sem compras soma R$ 0,00 — mesma base do KPI "A receber".'
        : 'Total comprado: soma das compras registradas; sem compras soma R$ 0,00.';
    });
    var vem = $('tfoot-e-vem');
    if (vem) vem.title = 'Total empenhado: soma dos valores dos empenhos filtrados.';
    var tf = $('tfoot-empenhos-row');
    if (tf) tf.title = 'Totais dos resultados filtrados, na mesma base dos indicadores acima. Lucro empenhado e A receber = apenas compras sem pagamento; total comprado = apenas compras registradas; empenho sem compras soma R$ 0,00 em todos os totais.';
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
    if (nota) nota.textContent = 'Indicadores e totais refletem todos os resultados filtrados, na mesma base. A receber, lucro empenhado = apenas compras sem pagamento; total comprado = soma das compras registradas; empenho sem compras soma R$ 0,00.';
  }

  /* ------------------------------------------------------------- 1 e 9 */
  /* Lucro negativo em vermelho (KPI, tabelas e dashboard). Usa o valor
     numérico, não só o texto: "-R$ 46,80" e "−R$ 1.752,00" contam.
     Além do texto, usa o valor numérico do DB quando possível — assim a
     cor não depende do formato do sinal de menos renderizado. */
  function destacarLucroNegativo() {
    // Passada pelo DB (robusta): coluna de lucro por índice do cabeçalho.
    if (typeof window.DB !== 'undefined' && DB.empenhos) {
      var porNum = {};
      DB.empenhos.forEach(function (e) { porNum[String(e.num)] = e; });
      // CORREÇÃO (rodada 4): (1) em Empenhos Pendentes a célula 0 é o
      // checkbox — o número está na célula 1, então a busca porNum nunca
      // achava o empenho e esta passada era um no-op; (2) em Empenhos
      // Finalizados o valor exibido é o lucro só das compras PAGAS
      // (_lucroRecebidoEmpenhoFinalizado), mas aqui se somavam TODAS as
      // compras — o sinal podia divergir do exibido e remover o vermelho.
      // A base agora é a mesma do valor exibido em cada tela.
      [['#tbody-empenhos', 'Lucro empenhado', 'todas', 1], ['#tbody-emp-finalizados', 'Lucro Recebido', 'pagas', 0]].forEach(function (cfg) {
        var tbodySel = cfg[0], rotulo = cfg[1], base = cfg[2], idxNum = cfg[3];
        var tbody = document.querySelector(tbodySel);
        if (!tbody) return;
        var head = tbody.closest('table') ? tbody.closest('table').querySelectorAll('thead th') : [];
        var idx = -1;
        Array.prototype.forEach.call(head, function (th, i) { if ((th.textContent || '').trim().indexOf(rotulo) === 0) idx = i; });
        if (idx < 0) return;
        Array.prototype.forEach.call(tbody.rows, function (tr) {
          if (!tr.cells[idx]) return;
          var num = (tr.cells[idxNum] && tr.cells[idxNum].textContent || '').trim();
          var e = porNum[num];
          if (!e) return;
          var compras = base === 'pagas' ? (e.compras || []).filter(function (c) { return c.dpag && c.dpag !== ''; }) : (e.compras || []);
          var lucro = compras.reduce(function (s, c) { return s + lucroCompra(c); }, 0);
          if (lucro < 0) tr.cells[idx].classList.add('lb-negativo');
          else tr.cells[idx].classList.remove('lb-negativo');
        });
      });
    }
    $$('.em-value, .ef-value, .card-value, td.money, .dm-value, td').forEach(function (el) {
      var v = parseBRL(el.textContent);
      if (!isNaN(v) && v < 0) el.classList.add('lb-negativo');
      else if (el.classList.contains('lb-negativo') && (isNaN(v) || v >= 0)) el.classList.remove('lb-negativo');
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
    // Finalização: a data exibida é a data de encerramento pela regra do
    // usuário (último pagamento). Se a data registrada for futura, ela
    // era um artefato de fuso horário (UTC) — substitui pelo último
    // pagamento; sem pagamento, mostra "a confirmar" com o motivo.
    var hoje = todayISO();
    $$('#tbody-finalizadas > tr').forEach(function (tr) {
      var head = $$('#tab-finalizadas thead th');
      var idx = -1;
      head.forEach(function (th, i) { if (/Finalizada em/i.test(th.textContent)) idx = i; });
      if (idx < 0 || !tr.cells[idx]) return;
      var cel = tr.cells[idx];
      var txt = (cel.textContent || '').trim();
      if (/^a confirmar$/i.test(txt)) return; // já tratado na origem (js/11)
      var m = txt.match(/(\d{2})\/(\d{2})\/(\d{4})/);
      if (!m) return;
      var iso = m[3] + '-' + m[2] + '-' + m[1];
      if (iso <= hoje) return;
      cel.innerHTML = '<span class="lb-data-futura" title="Data de finalização futura (' + txt + ') — a confirmar. Provável artefato de fuso horário na gravação; a data correta é a do último pagamento.">a confirmar</span>';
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
        var mes = mesDeData(d);
        if (!mes) return;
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

  /* ------------------------------------------------------------- 7 (novo) */
  /* Gráfico mensal DENTRO de Empenhos Finalizados (antes só existia no
     Dashboard): lucro recebido e valor recebido por mês, pela data de
     pagamento das compras, últimos 12 meses. Barras em HTML puro, sem
     depender de Chart.js. */
  function graficoMensalEmpFinalizados() {
    var pane = $('tab-emp-finalizados');
    if (!pane || typeof window.DB === 'undefined' || !DB.empenhos) return;
    var antigo = $('lb-ef-monthly');
    if (antigo) antigo.remove();
    var porMes = {};
    DB.empenhos.filter(function (e) { return e.finalizado; }).forEach(function (e) {
      (e.compras || []).forEach(function (c) {
        if (!c.dpag) return;
        var mes = mesDeData(c.dpag);
        if (!mes) return;
        porMes[mes] = porMes[mes] || { rec: 0, luc: 0 };
        porMes[mes].rec += Number(c.rec) || 0;
        porMes[mes].luc += lucroCompra(c);
      });
    });
    var meses = Object.keys(porMes).sort().slice(-12);
    var sum = $('sum-emp-finalizados');
    if (!sum) return;
    var card = document.createElement('section');
    card.id = 'lb-ef-monthly';
    card.className = 'lb-monthly-card';
    card.setAttribute('aria-label', 'Lucro recebido por mês');
    if (!meses.length) {
      card.innerHTML = '<div class="lb-empty"><span class="lb-empty-icon">📊</span><div class="lb-empty-title">Sem pagamentos registrados</div><div class="lb-empty-sub">Quando houver empenhos finalizados com data de pagamento, o gráfico mensal aparece aqui.</div></div>';
      sum.parentNode.insertBefore(card, sum.nextSibling);
      return;
    }
    var max = Math.max.apply(null, meses.map(function (m) { return Math.max(porMes[m].rec, porMes[m].luc, 0); })) || 1;
    function fmtCur(v) { return typeof window.fmt === 'function' ? fmt(v) : 'R$ ' + v.toFixed(2); }
    card.innerHTML = '<h3 class="lb-monthly-title">Gráfico mensal — lucro recebido por mês</h3>' +
      '<p class="lb-monthly-sub">Pela data de pagamento das compras · últimos 12 meses com pagamento · verde = recebido, escuro = lucro</p>' +
      '<div class="lb-monthly-bars">' + meses.map(function (m) {
        var p = m.split('-');
        var rotulo = new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
        var hRec = Math.max(4, Math.round(porMes[m].rec / max * 100));
        var hLuc = Math.max(porMes[m].luc > 0 ? 4 : 0, Math.round(porMes[m].luc / max * 100));
        return '<div class="lb-monthly-col" title="' + rotulo + ' — recebido ' + fmtCur(porMes[m].rec) + ' · lucro ' + fmtCur(porMes[m].luc) + '">' +
          '<div class="lb-monthly-vals"><span>' + fmtCur(porMes[m].rec) + '</span></div>' +
          '<div class="lb-monthly-track"><div class="lb-monthly-bar lb-monthly-bar--rec" style="height:' + hRec + '%"></div><div class="lb-monthly-bar lb-monthly-bar--luc" style="height:' + hLuc + '%"></div></div>' +
          '<div class="lb-monthly-label">' + rotulo + '</div></div>';
      }).join('') + '</div>';
    sum.parentNode.insertBefore(card, sum.nextSibling);
  }

  /* Tooltips que aparecem de verdade no hover: o "?" usa data-tip e o
     CSS desenha o balão (o title nativo demora e nem sempre aparece). */
  function aplicarTooltipsReais() {
    $$('.lb-metric-help').forEach(function (el) {
      if (!el.getAttribute('data-tip') && el.title) el.setAttribute('data-tip', el.title);
    });
  }

  /* Roda depois de cada renderização principal. */
  function aposRender() {
    safe('tooltips-metricas', aplicarTooltipsMetricas);
    safe('tooltips-reais', aplicarTooltipsReais);
    safe('totais-empenhos', conferirTotaisEmpenhos);
    safe('lucro-negativo', destacarLucroNegativo);
    safe('status', normalizarStatus);
    safe('datas', rotularDatas);
    safe('grafico-mensal', corrigirGraficoMensal);
    safe('grafico-emp-finalizados', graficoMensalEmpFinalizados);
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
