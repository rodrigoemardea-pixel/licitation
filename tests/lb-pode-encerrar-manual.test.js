// Teste unitário — LB_podeEncerrarManual (js/03)
// Regra do usuário: o contrato SÓ pode ser encerrado manualmente se
// estiver vencido E não tiver nenhum empenho pendente. Com empenho
// pendente, o botão nem aparece (lista e detalhe).
// Sem Firebase e sem navegador: extrai as funções puras de js/03 e as
// executa num sandbox com um DB em memória.
// Rodar: node tests/lb-pode-encerrar-manual.test.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert/strict');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'js', '03-contratos-lotes-cache.js'), 'utf8');

// Extrai "function NOME(...) { ... }" contando chaves, sem executar o
// resto do arquivo (que depende de Firebase/DOM).
function extract(name) {
  const start = SRC.indexOf('function ' + name + '(');
  assert.notEqual(start, -1, 'função não encontrada em js/03: ' + name);
  let i = SRC.indexOf('{', start);
  let depth = 0;
  for (; i < SRC.length; i++) {
    if (SRC[i] === '{') depth++;
    else if (SRC[i] === '}') { depth--; if (depth === 0) return SRC.slice(start, i + 1); }
  }
  throw new Error('chaves desbalanceadas em ' + name);
}

const FUNCOES = [
  'empenhoEstaPago',
  'LB_hojeLocal',
  '_empenhosDaDisputa',
  'LB_empenhosPendentesDoContrato',
  'LB_contratoVencido',
  'LB_podeEncerrarManual',
].map(extract).join('\n\n');

// Sandbox: DB em memória. _fullDB e DB.empenhos compartilham o mesmo array.
const _fullDB = { empenhos: [] };
const sandbox = {
  DB: { empenhos: _fullDB.empenhos },
  _fullDB,
  _memoCache: { empenhosByDisputa: null, empenhoPago: new Map() },
  _getEmpenhosByDisputa() {
    if (sandbox._memoCache.empenhosByDisputa) return sandbox._memoCache.empenhosByDisputa;
    const map = new Map();
    (_fullDB.empenhos || []).forEach(e => {
      if (!e.disputaId) return;
      if (!map.has(e.disputaId)) map.set(e.disputaId, []);
      map.get(e.disputaId).push(e);
    });
    sandbox._memoCache.empenhosByDisputa = map;
    return map;
  },
  console,
};
vm.createContext(sandbox);
vm.runInContext(FUNCOES, sandbox, { filename: 'js/03-extraido.js' });
const LB_podeEncerrarManual = sandbox.LB_podeEncerrarManual;

function iso(offsetDias) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDias);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function resetDB(empenhos) {
  _fullDB.empenhos.length = 0;
  _fullDB.empenhos.push(...empenhos);
  sandbox.DB.empenhos = _fullDB.empenhos;
  sandbox._memoCache.empenhosByDisputa = null;
  sandbox._memoCache.empenhoPago.clear();
}
const contrato = (over = {}) => Object.assign({ id: 'd1', finalizada: false, contratoVencimento: iso(-10) }, over);
const pago = { id: 'e-pago', disputaId: 'd1', finalizado: false, itens: [{ id: 'i1' }], compras: [{ itemId: 'i1', dpag: '2026-12-10', rec: 100 }] };
const pendente = { id: 'e-pend', disputaId: 'd1', finalizado: false, itens: [{ id: 'i1' }], compras: [] };
const finalizado = { id: 'e-fin', disputaId: 'd1', finalizado: true, itens: [{ id: 'i1' }], compras: [] };

let n = 0;
function caso(nome, fn) { n++; fn(); console.log('ok ' + n + ' - ' + nome); }

// 1. Vencido sem empenho: pode encerrar (inclusive nunca empenhado).
caso('vencido sem empenho pode encerrar', () => {
  resetDB([]);
  assert.equal(LB_podeEncerrarManual(contrato()).pode, true);
});

// 2. Vencido com empenho pendente: NÃO pode; motivo cita o pendente.
caso('vencido com empenho pendente não pode encerrar', () => {
  resetDB([pendente]);
  const r = LB_podeEncerrarManual(contrato());
  assert.equal(r.pode, false);
  assert.match(r.motivo, /pendente/i);
});

// 3. Vencido com empenho pago e com empenho finalizado: pode encerrar.
caso('vencido com empenho pago/finalizado pode encerrar', () => {
  resetDB([pago, finalizado]);
  assert.equal(LB_podeEncerrarManual(contrato()).pode, true);
});

// 4. Não vencido (vigência futura), sem empenho: NÃO pode encerrar.
caso('não vencido não pode encerrar', () => {
  resetDB([]);
  const r = LB_podeEncerrarManual(contrato({ contratoVencimento: iso(30) }));
  assert.equal(r.pode, false);
  assert.match(r.motivo, /vencido/i);
});

// 5. Já finalizado (mesmo vencido): NÃO pode encerrar de novo.
caso('já finalizado não pode encerrar', () => {
  resetDB([]);
  assert.equal(LB_podeEncerrarManual(contrato({ finalizada: true })).pode, false);
});

console.log('LB_podeEncerrarManual: ' + n + '/' + n + ' casos passaram.');
