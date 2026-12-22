// ===== LOTES =====
let lotesTemp = [];

function adicionarLote() {
  lotesTemp.push({ id: uid(), descricao: '', qtd: 1, vunit: 0 });
  renderLotes();
}

function removerLote(idx) {
  const lote = lotesTemp[idx];
  if (!lote) return;
  const contrato = EID && EID.disputas ? DB.disputas.find(x => x.id === EID.disputas) : null;
  const jaSalvo = !!(contrato && (contrato.lotes || []).some(x => x.id === lote.id));
  const executar = () => { lotesTemp.splice(idx, 1); renderLotes(); };
  if (!jaSalvo) { executar(); return; }
  _confirmarAcao({
    icon: '!',
    titulo: 'Remover item do contrato?',
    msg: 'O item "' + (lote.descricao || 'sem descrição') + '" será retirado do contrato ao salvar. Compras vinculadas devem ser conferidas antes da confirmação.',
    btnLabel: 'Remover item',
    btnClass: 'btn-danger',
    onConfirm: executar
  });
}

function renderLotes() {
  const c = document.getElementById('lotes-container');
  if (!c) return;
  if (!lotesTemp.length) {
    c.innerHTML = '';
    const tot = document.getElementById('lotes-totais');
    if (tot) tot.style.display = 'none';
    const av = document.getElementById('lotes-aviso');
    if (av) av.style.display = 'none';
    sincLoteVenda(0);
    return;
  }
  const disputaId = EID.disputas;
  c.innerHTML = lotesTemp.map((l, i) => {
    const qtd        = l.qtd || 1;
    const total      = qtd * (l.vunit||0);
    // compraPrev e custoPrev são valores UNITÁRIOS — multiplica pela qtd para obter o total
    const compraPrevUnit = l.compraPrev || 0;
    const custoPrevUnit  = l.custoPrev  || 0;
    const compraPrevTotal = compraPrevUnit * qtd;
    const custoPrevTotal  = custoPrevUnit  * qtd;
    const lucPrev         = total - compraPrevTotal - custoPrevTotal;
    return '<div style="display:grid;grid-template-columns:1fr 70px 100px 100px 100px 90px 100px 30px;gap:4px;align-items:center;margin-bottom:4px;" id="lote-row-'+i+'">' +
      '<input type="text" class="fc" value="'+(l.descricao||'')+'" placeholder="Ex: Armário" style="font-size:12px;padding:5px 8px;" oninput="lotesTemp['+i+'].descricao=this.value">' +
      '<input type="number" class="fc" value="'+(l.qtd||1)+'" min="1" step="1" style="font-size:12px;padding:5px 8px;" oninput="lotesTemp['+i+'].qtd=+this.value;atualizarLoteTotais('+i+')">' +
      '<input type="number" class="fc" value="'+(l.vunit||'')+'" placeholder="0,00" step="0.01" style="font-size:12px;padding:5px 8px;" oninput="lotesTemp['+i+'].vunit=+this.value;atualizarLoteTotais('+i+')">' +
      '<input type="number" class="fc" id="lote-total-'+i+'" value="'+total.toFixed(2)+'" readonly style="font-size:12px;padding:5px 8px;background:var(--bg-inset);color:var(--accent);font-weight:600;">' +
      '<input type="number" class="fc" value="'+(compraPrevUnit||'')+'" placeholder="unit." step="0.01" title="Valor unitário de compra previsto (será multiplicado pela qtd)" style="font-size:12px;padding:5px 8px;" oninput="lotesTemp['+i+'].compraPrev=+this.value;atualizarLoteTotais('+i+')">' +
      '<div style="display:flex;gap:2px;align-items:center;">' +
        '<input type="number" class="fc" id="lote-custo-prev-input-'+i+'" value="'+(custoPrevUnit||'')+'" placeholder="unit." step="0.01" title="Custo unitário previsto (será multiplicado pela qtd)" style="font-size:12px;padding:5px 8px;flex:1;" oninput="lotesTemp['+i+'].custoPrev=+this.value;atualizarLoteTotais('+i+')">' +
        '<button type="button" title="Calcular custo via calculadora rápida" onclick="abrirCalcParaLote('+i+')" style="padding:4px 7px;border:1px solid var(--border);border-radius:6px;background:var(--bg-surface);cursor:pointer;font-size:13px;white-space:nowrap;flex-shrink:0;">🧮</button>' +
      '</div>' +
      '<input type="number" class="fc" id="lote-luc-prev-'+i+'" value="'+lucPrev.toFixed(2)+'" readonly style="font-size:12px;padding:5px 8px;background:var(--bg-inset);color:var(--success);font-weight:700;" title="Lucro previsto total = Vl.Total - (Compra × Qtd) - (Custo × Qtd)">' +
      '<button class="btn-lote-del" onclick="removerLote('+i+')">✕</button>' +
    '</div>';
  }).join('');
  atualizarTotalContrato();
}

// Atualiza só os campos calculados de uma linha, SEM re-renderizar (preserva o foco)
function atualizarLoteTotais(i) {
  const l = lotesTemp[i];
  const qtd   = l.qtd  || 0;
  const total = qtd * (l.vunit||0);
  const totEl = document.getElementById('lote-total-'+i);
  if (totEl) totEl.value = total.toFixed(2);
  // compraPrev e custoPrev são unitários — multiplica pela qtd
  const compraPrevTotal = (l.compraPrev||0) * qtd;
  const custoPrevTotal  = (l.custoPrev||0)  * qtd;
  const lucPrev = total - compraPrevTotal - custoPrevTotal;
  const lucEl = document.getElementById('lote-luc-prev-'+i);
  if (lucEl) lucEl.value = lucPrev.toFixed(2);
  atualizarTotalContrato();
}

function atualizarTotalContrato() {
  const total    = lotesTemp.reduce((s, l) => s + (l.qtd||0)*(l.vunit||0), 0);
  const lucPrevTotal = lotesTemp.reduce((s, l) => {
    const qtd = l.qtd || 0;
    const t   = qtd * (l.vunit||0);
    return s + t - (l.compraPrev||0)*qtd - (l.custoPrev||0)*qtd;
  }, 0);
  const totEl = document.getElementById('lotes-totais');
  if (totEl) {
    totEl.style.display = 'flex';
    document.getElementById('lt-count').textContent = lotesTemp.length;
    document.getElementById('lt-total').textContent = fmt(total);
    const lpEl = document.getElementById('lt-luc-prev');
    if (lpEl) lpEl.textContent = fmt(lucPrevTotal);
  }
  const aviso = document.getElementById('lotes-aviso');
  if (aviso) aviso.style.display = 'none';
  sincLoteVenda(total);
}

function sincLoteVenda(total) {
  // d-venda removido junto com seção financeira — nada a sincronizar
}

// ===== EXCEL =====

// Dias sem recebimento (desde dcomp ou, se vazio, data mais antiga das compras)
function situacaoPrazoPagamento(r) {
  const compras = (r && r.compras) || [];
  if (!compras.length) return { codigo: 'sem-compras', rotulo: 'SEM COMPRAS', dataInicio: '' };
  if (empenhoEstaPago(r)) return { codigo: 'pago', rotulo: 'PAGO', dataInicio: '' };
  const pendente = compras.find(c => c.statusEntrega !== 'recebida');
  if (pendente) {
    const rotulos = { aguardando_envio: 'AGUARDANDO ENVIO', em_transito: 'EM TRÂNSITO', nao_recebida: 'NÃO RECEBIDA' };
    return { codigo: 'entrega-pendente', rotulo: rotulos[pendente.statusEntrega] || 'ENTREGA PENDENTE', dataInicio: '' };
  }
  const semData = compras.find(c => !c.dataRecebimentoMercadoria);
  if (semData) return { codigo: 'data-pendente', rotulo: 'DATA DE RECEBIMENTO PENDENTE', dataInicio: '' };
  const dataInicio = compras.reduce((maior, c) => c.dataRecebimentoMercadoria > maior ? c.dataRecebimentoMercadoria : maior, '');
  return { codigo: 'contando', rotulo: '', dataInicio };
}

function diasSemPagamento(r) {
  if (r && r.id) {
    const cached = _memoCache.diasSemPag.get(r.id);
    if (cached !== undefined) return cached;
  }
  const situacao = situacaoPrazoPagamento(r);
  if (situacao.codigo !== 'contando' || !situacao.dataInicio) {
    if (r && r.id) _memoCache.diasSemPag.set(r.id, 0);
    return 0;
  }
  const hojeMs = _memoCache.hojeMs || Date.now();
  const inicioMs = new Date(situacao.dataInicio + 'T12:00:00').getTime();
  const dias = Math.max(0, Math.floor((hojeMs - inicioMs) / 86400000));
  if (r && r.id) _memoCache.diasSemPag.set(r.id, dias);
  return dias;
}

// Empenho pago = todos os itens têm ao menos uma compra com dpag preenchido
function disputaEstaFinalizada(disputaId) {
  const d = DB.disputas.find(x => x.id === disputaId);
  if (!d) return false;
  const emps = DB.empenhos.filter(e => e.disputaId === disputaId && !e.finalizado === false);
  // Critério 1: precisa ter ao menos 1 empenho
  const todosEmpenhos = _empenhosDaDisputa(disputaId);
  if (!todosEmpenhos.length) return false;
  // Critério 2: todos os empenhos precisam estar pagos
  if (!todosEmpenhos.every(e => empenhoEstaPago(e))) return false;
  // Critério 3: não pode haver saldo restante nos lotes
  const lotes = d.lotes || [];
  const saldoRestante = lotes.reduce((s, l) => s + Math.max(0, (l.qtd||0) - calcQtdEnviada(disputaId, l.id)), 0);
  return saldoRestante === 0;
}

function verificarAutoFinalizarDisputa(disputaId) {
  const d = DB.disputas.find(x => x.id === disputaId);
  if (!d) return;
  if (disputaEstaFinalizada(disputaId)) {
    if (!d.finalizada) {
      d.finalizada = true;
      // Encerramento = data do último pagamento (regra do usuário); sem
      // pagamento, a data local de hoje (não UTC, que vira "amanhã" à noite).
      const enc = (typeof LB_dataEncerramentoContrato === 'function')
        ? LB_dataEncerramentoContrato(disputaId) : null;
      d.dataFinalizacao = (enc && enc.iso) || d.dataFinalizacao || LB_hojeLocal();
      d.finalizadaAuto = true;
    } else if (d.dataFinalizacao) {
      // Corrige data de encerramento futura/UTC gravada antes.
      const enc = (typeof LB_dataEncerramentoContrato === 'function')
        ? LB_dataEncerramentoContrato(disputaId) : null;
      if (enc && enc.iso && d.dataFinalizacao !== enc.iso) d.dataFinalizacao = enc.iso;
    }
  } else {
    // Se não atende mais os critérios e foi finalizada automaticamente, reabre
    if (d.finalizada && d.finalizadaAuto) {
      d.finalizada = false;
      d.dataFinalizacao = null;
      d.finalizadaAuto = false;
    }
  }
}

function empenhoEstaPago(r) {
  if (r && r.id) {
    const cached = _memoCache.empenhoPago.get(r.id);
    if (cached !== undefined) return cached;
  }
  const itens = (r.itens && r.itens.length) ? r.itens : (r.loteId ? [{id:'leg1'}] : []);
  if (!itens.length) {
    if (r && r.id) _memoCache.empenhoPago.set(r.id, false);
    return false;
  }
  const compras = r.compras || [];
  let result = true;
  for (let i = 0; i < itens.length; i++) {
    const item = itens[i];
    let ok = false;
    for (let j = 0; j < compras.length; j++) {
      const c = compras[j];
      if (c.itemId === item.id && c.dpag && (c.rec || 0) > 0) { ok = true; break; }
    }
    if (!ok) { result = false; break; }
  }
  if (r && r.id) _memoCache.empenhoPago.set(r.id, result);
  return result;
}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
const fmt=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const fmtP=v=>(Number(v||0)*100).toFixed(1)+'%';
const fmtD=s=>{if(!s)return'—';const[y,m,d]=s.split('-');return`${d}/${m}/${y}`;};
const parseAliq = (v) => {
  if (!v) return 0;
  return parseFloat(v.replace(',', '.')) / 100;
};

// ─── Repositório completo (todos os analistas) ───────────────────────────────
let _fullDB = { disputas:[], empenhos:[], acomp:[], comentarios:[], tarefas:[] };

// === PASSO 2: Versionamento e cache de cálculos derivados ===
let _dbVersion = 0;
let _memoCache = {
  version: 0,
  empenhosByDisputa: null,
  qtdEnviada: new Map(),
  diasSemPag: new Map(),
  empenhoPago: new Map(),
  valorContrato: new Map(),
  hojeMs: 0
};

function _bumpDbVersion() {
  _dbVersion++;
  _memoCache.version = _dbVersion;
  _memoCache.empenhosByDisputa = null;
  _memoCache.qtdEnviada.clear();
  _memoCache.diasSemPag.clear();
  _memoCache.empenhoPago.clear();
  _memoCache.valorContrato.clear();
  _memoCache.hojeMs = Date.now();
}

function _getEmpenhosByDisputa() {
  if (_memoCache.empenhosByDisputa) return _memoCache.empenhosByDisputa;
  const map = new Map();
  (_fullDB.empenhos || []).forEach(e => {
    if (!e.disputaId) return;
    let arr = map.get(e.disputaId);
    if (!arr) { arr = []; map.set(e.disputaId, arr); }
    arr.push(e);
  });
  _memoCache.empenhosByDisputa = map;
  return map;
}

function _empenhosDaDisputa(disputaId) {
  if (!disputaId) return [];
  const lista = _getEmpenhosByDisputa().get(disputaId) || [];
  // Defesa contra duplicação na exibição: mesmo empenho (mesmo id) só
  // aparece uma vez, mesmo que exista registro duplicado na base.
  const vistos = new Set();
  return lista.filter(function (e) {
    if (!e || vistos.has(e.id)) return false;
    vistos.add(e.id);
    return true;
  });
}

// Data local (America/Sao_Paulo na prática do usuário): toISOString() é UTC
// e, após as 21h no Brasil, devolve o dia seguinte — foi a origem das
// finalizações "a confirmar" com data futura.
function LB_hojeLocal() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function LB_ultimoPagamentoContrato(disputaId) {
  if (!disputaId || typeof DB === 'undefined' || !DB.empenhos) return '';
  let max = '';
  DB.empenhos.forEach(function (e) {
    if (e.disputaId !== disputaId) return;
    (e.compras || []).forEach(function (c) {
      if (c.dpag && (!max || c.dpag > max)) max = c.dpag;
    });
  });
  return max;
}
// Data de encerramento de um contrato, pela regra do usuário:
// a data do último pagamento de empenho vinculado. Retorna a origem para
// a tela explicar quando não há pagamento registrado.
function LB_dataEncerramentoContrato(disputaId) {
  const d = (typeof DB !== 'undefined' && DB.disputas)
    ? DB.disputas.find(function (x) { return x.id === disputaId; }) : null;
  const ultimo = LB_ultimoPagamentoContrato(disputaId);
  if (ultimo) return { iso: ultimo, origem: 'ultimo-pagamento' };
  if (d && d.dataFinalizacao && d.dataFinalizacao <= LB_hojeLocal())
    return { iso: d.dataFinalizacao, origem: 'data-registrada' };
  return { iso: '', origem: 'sem-pagamento' };
}
// Empenho pendente = vinculado ao contrato, não finalizado e não pago
// (nem todas as compras com dpag). Usado para liberar/bloquear o
// encerramento manual: com empenho pendente, o contrato NÃO pode ser
// encerrado manualmente.
function LB_empenhosPendentesDoContrato(disputaId) {
  if (!disputaId || typeof DB === 'undefined' || !DB.empenhos) return [];
  return _empenhosDaDisputa(disputaId).filter(function (e) {
    return !e.finalizado && !(typeof empenhoEstaPago === 'function' && empenhoEstaPago(e));
  });
}
function LB_contratoVencido(d) {
  if (!d || !d.contratoVencimento) return false;
  const v = d.contratoVencimento;
  const iso = v.indexOf('/') >= 0 ? v.split('/').reverse().join('-') : v;
  return iso < LB_hojeLocal();
}
function LB_podeEncerrarManual(d) {
  if (!d || d.finalizada) return { pode: false, motivo: 'Contrato já finalizado.' };
  if (!LB_contratoVencido(d)) return { pode: false, motivo: 'Só contratos vencidos podem ser encerrados manualmente.' };
  const pend = LB_empenhosPendentesDoContrato(d.id);
  if (pend.length) return { pode: false, motivo: 'Há ' + pend.length + ' empenho(s) pendente(s) sem pagamento — quite ou finalize os empenhos antes de encerrar o contrato.' };
  return { pode: true, motivo: '' };
}

// ─── DB: proxy com getters — SEMPRE retorna os dados filtrados para o usuário ─
// Quando isAdmin=true  → retorna tudo.
// Quando isAdmin=false → retorna só os registros cujo analista === analistaDoUsuario.
// Assim, NENHUMA função de renderização precisa ser alterada.
const DB = {
  get disputas()    { return isAdmin ? _fullDB.disputas    : _fullDB.disputas.filter(r => r.analista === analistaDoUsuario); },
  get empenhos()    { return isAdmin ? _fullDB.empenhos    : _fullDB.empenhos.filter(r => r.analista === analistaDoUsuario); },
  get acomp()       { return isAdmin ? _fullDB.acomp       : _fullDB.acomp.filter(r => r.analista === analistaDoUsuario); },
  get comentarios() { return _fullDB.comentarios; },
  get tarefas()     { return _fullDB.tarefas; },
  // Setters: usados por código legado que faz DB[k] = array.
  set disputas(v)    { _fullDB.disputas    = v; },
  set empenhos(v)    { _fullDB.empenhos    = v; },
  set acomp(v)       { _fullDB.acomp       = v; },
  set comentarios(v) { _fullDB.comentarios = v; },
  set tarefas(v)     { _fullDB.tarefas     = v; },
};

let graficos = {};

// ===== INICIALIZAÇÃO =====
function inicializarApp(dadosSalvos) {
  const temDados = dadosSalvos &&
    (dadosSalvos.initialized ||
     (Array.isArray(dadosSalvos.disputas) && dadosSalvos.disputas.length > 0) ||
     (Array.isArray(dadosSalvos.empenhos) && dadosSalvos.empenhos.length > 0));

  if (temDados) {
    DB.disputas = dadosSalvos.disputas || [];
    DB.empenhos = dadosSalvos.empenhos || [];
    renderAll();
  } else {
    // Nenhum dado — mostra tela de boas-vindas
    const tela = document.getElementById('tela-boasvindas');
    if (tela) tela.style.display = 'flex';
    renderAll();
  }
}

function iniciarSemDados() {
  DB.disputas = [];
  DB.empenhos = [];
  save('disputas', DB.disputas);
  save('empenhos', DB.empenhos);
  document.getElementById('tela-boasvindas').style.display = 'none';
  renderActive();
  toast('Sistema iniciado! Cadastre sua primeiro contrato.', 'info');
}

// (boot movido para o final do script)

