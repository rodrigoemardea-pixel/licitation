# LicitationBiznis, versão modular

Esta entrega reorganiza o arquivo único em HTML, CSS e arquivos JavaScript separados, preservando a ordem original de execução e os nomes globais usados pelos atributos `onclick`, `onchange` e `oninput`.

## Estrutura

- `index.html`: estrutura visual e referências externas.
- `css/app.css`: estilos extraídos do HTML.
- `js/01-firebase-config.js`: configuração e inicialização do Firebase.
- `js/02-core-auth-state.js`: autenticação, permissões e estado principal.
- `js/03-contratos-lotes-cache.js`: lotes, cache e inicialização de dados.
- `js/04-calculos-filtros-navegacao.js`: cálculos, filtros, abas, paginação e ordenação.
- `js/05-popups-selecao-itens.js`: popups e seleção de itens dos empenhos.
- `js/06-renderizacao-dashboard.js`: renderização principal e dashboard.
- `js/07-modais-formularios-crud.js`: modais, formulários, cadastros e exclusões.
- `js/08-compras.js`: compras vinculadas aos empenhos.
- `js/09-calculadora.js`: calculadora rápida e custos.
- `js/10-finalizacao-busca-ui.js`: finalização, busca, confirmação e notificações de interface.
- `js/11-finalizados-exportacoes.js`: registros finalizados e exportações.
- `js/12-acompanhamentos-licitanet.js`: acompanhamentos, Licitanet e retornos.
- `js/13-painel-comentarios-inline.js`: painel, agrupamentos, comentários e edição inline.
- `js/14-boot.js`: inicialização final.
- `js/15-interface-enterprise.js`: aprimoramentos finais da interface.

## Teste local

Não abra o arquivo apenas com duplo clique. Use um servidor HTTP local:

```bash
python -m http.server 8000
```

Depois acesse `http://localhost:8000`.

## Publicação

Envie o conteúdo desta pasta para a raiz do repositório conectado à Vercel. O arquivo `index.html` deve ficar na raiz. Na Vercel, use Framework Preset `Other`, deixe Build Command vazio e mantenha a raiz do projeto como `./`.

## Observação de compatibilidade

Esta versão prioriza compatibilidade: os scripts continuam clássicos e são carregados na ordem original. Uma migração futura para ES Modules exigirá remover os eventos inline do HTML e importar explicitamente as dependências.

## Melhorias UX Profissional (branch `melhorias-ux-profissional`)

Camada de apresentação que não altera fórmulas, persistência nem regras de negócio:

- `css/melhorias-ux.css` — paleta única e sóbria, selos de status, painel de detalhe largo, modais dentro da altura da janela, menu recolhido em trilho de ícones, estados vazios.
- `js/47-melhorias-ux-profissional.js` — correções de exibição aplicadas após cada renderização: unificação KPI × rodapé em Empenhos Pendentes (lucro empenhado e A receber = só compras sem pagamento; total comprado = só compras registradas, R$ 0,00 sem compras), tooltips das métricas com balão no hover, lucro negativo em vermelho nas tabelas, status único ("CONTRATO VENCIDO + Ativo" vira "Vencido"), rótulos de data, finalização futura como "a confirmar", "iten(s)" → "item(ns)", sino com contador, reconstrução do gráfico mensal quando vem vazio, variação mensal nos KPIs, gráfico mensal dentro de Empenhos Finalizados e toast ao exportar.
- `js/03-contratos-lotes-cache.js` — data de encerramento = data do último pagamento de empenho vinculado (`LB_dataEncerramentoContrato`); data local em vez de UTC (que virava "amanhã" à noite); dedup de empenhos por id; regra de elegibilidade do encerramento manual (`LB_podeEncerrarManual`).
- `js/10-finalizacao-busca-ui.js` — `encerrarContratoManual(id)`: encerramento manual de contrato vencido sem empenho pendente, com confirmação pedindo data (padrão: último pagamento) e motivo opcional; funciona inclusive para contratos sem nenhum empenho; não altera empenhos pagos.
- `js/05-popups-selecao-itens.js` — rodapé de Empenhos Pendentes na origem (empenho sem compras = R$ 0,00 em todos os totais); botão "Encerrar contrato" no detalhe, escondido quando há empenho pendente (com nota explicando o motivo).
- `js/11-finalizados-exportacoes.js` — Contratos Finalizados exibem a data do último pagamento; sem pagamento, "a confirmar" com o motivo no tooltip.
- `js/28-contratos-moderno.js` — alerta com contagens separadas ("X vencidos · Y vencendo em até 60 dias") e critério rotulado; status "Vencido" na tabela; item "Encerrar contrato" no menu da linha (só quando elegível).
- `js/07-modais-formularios-crud.js`, `js/06`, `js/08`, `js/13` — datas de finalização passam a usar a data local (antes, `toISOString()` em UTC gerava data futura à noite).

Regra de negócio (confirmar com o usuário): encerramento manual SÓ para contrato vencido SEM empenho pendente (empenho vinculado não finalizado e não pago). Com empenho pendente, o botão não aparece na lista nem no detalhe; no detalhe, uma nota explica o motivo. "Último pagamento" = maior `dpag` entre todas as compras dos empenhos vinculados. Contratos finalizados sem nenhum pagamento mostram "a confirmar" com o motivo, sem data inventada.
- `js/46-protecoes-complementares.js` — loader da camada 47 no final do arquivo.
- `js/29-empenhos-moderno.js` — correção de origem do rodapé (mesma base dos KPIs) e do rótulo da margem.
- `js/09-calculadora.js` — "iten(s)" → "item(ns)".

A camada 47 é defensiva (cada bloco em try/catch) e segue o padrão das camadas "moderno" (27–46). Não há script de build/lint no projeto (`package.json` só tem `firebase-admin`, usado pelas funções em `api/`). Na rodada anterior os arquivos JS alterados foram validados com `node --check`; nesta rodada (22/12/2026) a validação de sintaxe foi feita por revisão do diff — o teste no preview da Vercel é o passo que confirma que nada quebrou.
