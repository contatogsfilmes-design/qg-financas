/* ============================================================
   GAME MY LIFE — aba do QG Finanças (gamificação da rotina)
   Dados em db.gml (mesmo documento do Firestore do app):
     inicio, config, rotina[], clientes[], livros[], tarefas[],
     dias{ 'YYYY-MM-DD': { m:{id:{st,seg,motivo,treino}}, c:{id:seg}, cst:{id:st}, acordou, bonus } },
     moedas_usadas[], running, saude
   O MCP "financas" (yabadoo-biel/.suporte/mcp-financas) lê e grava gml.tarefas.
   ============================================================ */

const GML_BIEL_UID = 'L2yl5Eo1dMXc9Qlr1SSoTTiPaj32';
const GML_AREAS = {
  trabalho: { n: 'Trabalho',     hex: '#2F6CE5' },
  academia: { n: 'Academia',     hex: '#F26A3B' },
  leitura:  { n: 'Leitura',      hex: '#3FA765' },
  dj:       { n: 'Discotecagem', hex: '#B83F86' },
  rotina:   { n: 'Rotina',       hex: '#968B84' }
};
const GML_TIPOS = {
  pessoal: { n: 'Pessoal',    k: '' },
  cliente: { n: 'Cliente',    k: 'b' },
  conta:   { n: '💸 Conta',   k: 'y' },
  freela:  { n: '🎬 Freela',  k: 'b' },
  dj:      { n: '🎧 DJ',      k: 'p' },
  rotina:  { n: '🧠 Rotina',  k: '' }
};
const GML_FECHADOS = ['feita', 'folga', 'cancelada', 'adiada'];
const GML_DOW = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const GML_PERIODOS = { manha: '☀️ MANHÃ', tarde: '🌤️ TARDE', noite: '🌙 NOITE' };
const GML_HIST_DIAS = 180; // dias guardados (o documento do QG tem limite de 1 MB)

let gmlSemanaOffset = 0;
let gmlMesOffset = 0; // visão do mês: 0 = mês atual
let gmlKbModo = (function () { try { return localStorage.getItem('gml_kb_modo') || 'semana'; } catch (e) { return 'semana'; } })(); // 'semana' | 'mes' (por aparelho)
const GML_MES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

// ---------------- datas ----------------
function gmlD(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function gmlParse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function gmlAdd(s, n) { const d = gmlParse(s); d.setDate(d.getDate() + n); return gmlD(d); }
function gmlDow(s) { return gmlParse(s).getDay(); }
function gmlSegunda(s) { const w = gmlDow(s); return gmlAdd(s, w === 0 ? -6 : 1 - w); }
function gmlBR(s) { return s.slice(8, 10) + '/' + s.slice(5, 7); }
function gmlEsc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function gmlId() { return Math.random().toString(36).slice(2, 10); }
function gmlFmt(sec) { sec = Math.floor(sec); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s).padStart(2, '0'); }
function gmlMoney(v) { return typeof fmtMoney === 'function' ? 'R$ ' + fmtMoney(v) : 'R$ ' + Number(v || 0).toFixed(2); }

// ---------------- dados ----------------
function gmlDefault(hoje) {
  const todos = [0, 1, 2, 3, 4, 5, 6], uteis = [1, 2, 3, 4, 5];
  return {
    inicio: hoje,
    config: { xp_check: 10, xp_timer: 20, xp_tarefa: 10, xp_meta_dia: 150, bonus_dia: 50, bonus_livro: 100, moeda_dias: 7, hora_acordar: '07:00', meta_indice: 70, gcal_url: '', gcal_chave: '', gcal_hora: '09:00', gcal_alerta: 30 },
    rotina: [
      { id: 'acordar',  nome: 'Acordar às 07:00',       emoji: '⏰', area: 'rotina',   periodo: 'manha', tipo: 'check', auto: 'acordar', dias: todos },
      { id: 'remedio',  nome: 'Tomar remédio',          emoji: '💊', area: 'rotina',   periodo: 'manha', tipo: 'check', dias: todos },
      { id: 'dente-m',  nome: 'Escovar os dentes',      emoji: '🪥', area: 'rotina',   periodo: 'manha', tipo: 'check', dias: todos },
      { id: 'banho',    nome: 'Tomar banho',            emoji: '🚿', area: 'rotina',   periodo: 'manha', tipo: 'check', dias: todos },
      { id: 'academia', nome: 'Academia',               emoji: '🏋️', area: 'academia', periodo: 'manha', tipo: 'timer', meta: 60, dias: uteis },
      { id: 'leitura',  nome: 'Leitura',                emoji: '📖', area: 'leitura',  periodo: 'tarde', tipo: 'timer', meta: 30, dias: todos },
      { id: 'dj',       nome: 'Treino de discotecagem', emoji: '🎧', area: 'dj',       periodo: 'noite', tipo: 'timer', meta: 30, dias: todos },
      { id: 'dente-n',  nome: 'Escovar os dentes',      emoji: '🪥', area: 'rotina',   periodo: 'noite', tipo: 'check', dias: todos }
    ],
    clientes: [
      { id: 'beco',     nome: 'Beco',          cor: '#F26A3B', meta: 30, dias: uteis },
      { id: 'marcella', nome: 'Marcella',      cor: '#EE5FA0', meta: 30, dias: uteis },
      { id: 'rique',    nome: 'Rique',         cor: '#3FA765', meta: 30, dias: uteis },
      { id: 'beto',     nome: 'Beto Carvalho', cor: '#2F6CE5', meta: 30, dias: uteis }
    ],
    livros: [{ id: gmlId(), titulo: 'No mundo da Lua', meta_min: 30, dias: 7, inicio: hoje, fim: null }],
    tarefas: [],
    dias: {},
    moedas_usadas: [],
    running: null,
    saude: { idade: '', altura: '', peso: '', pesos: [] }
  };
}

function gmlAtivo() {
  const s = (typeof db !== 'undefined' && db.settings) || {};
  if (s.gml_ativo === false) return false;
  return s.gml_ativo === true || (typeof currentUser !== 'undefined' && currentUser && currentUser.uid === GML_BIEL_UID);
}

// Completa o que falta em db.gml (o MCP pode ter criado só gml.tarefas) e apaga dias antigos.
function gmlEnsure() {
  const hoje = gmlD();
  const def = gmlDefault(hoje);
  let mudou = false;
  if (!db.gml || typeof db.gml !== 'object') { db.gml = {}; mudou = true; }
  const g = db.gml;
  for (const k of Object.keys(def)) if (g[k] === undefined) { g[k] = def[k]; mudou = true; }
  for (const k of Object.keys(def.config)) if (g.config[k] === undefined) { g.config[k] = def.config[k]; mudou = true; }
  const corte = gmlAdd(hoje, -GML_HIST_DIAS);
  for (const d of Object.keys(g.dias)) if (d < corte) { delete g.dias[d]; mudou = true; }
  const antes = g.tarefas.length;
  g.tarefas = g.tarefas.filter(t => (t.data || '') >= corte);
  g.moedas_usadas = g.moedas_usadas.filter(u => (u.usada_em || '') >= corte);
  if (g.tarefas.length !== antes) mudou = true;
  if (g.inicio < corte) g.inicio = corte;
  return mudou;
}

function gmlDia(d, criar) {
  const g = db.gml;
  if (!g.dias[d]) { if (!criar) return null; g.dias[d] = {}; }
  const r = g.dias[d];
  if (criar) { r.m = r.m || {}; r.c = r.c || {}; r.cst = r.cst || {}; }
  return r;
}
function gmlRecM(d, id, criar) { const r = gmlDia(d, criar); if (!r) return null; if (criar) { r.m[id] = r.m[id] || {}; } return (r.m || {})[id] || null; }

// ---------------- timers ----------------
function gmlRunSecs(k, id, d) {
  const r = db.gml.running;
  return (r && r.k === k && r.id === id && r.d === d) ? Math.max(0, (Date.now() - r.desde) / 1000) : 0;
}
function gmlSecsM(d, id) { const rec = gmlRecM(d, id); return ((rec && rec.seg) || 0) + gmlRunSecs('m', id, d); }
function gmlSecsC(d, id) { const r = gmlDia(d); return ((r && r.c && r.c[id]) || 0) + gmlRunSecs('c', id, d); }

function gmlPararTimer() {
  const r = db.gml.running;
  if (!r) return null;
  const secs = Math.max(0, (Date.now() - r.desde) / 1000);
  const dia = gmlDia(r.d, true);
  if (r.k === 'm') { const rec = gmlRecM(r.d, r.id, true); rec.seg = Math.round((rec.seg || 0) + secs); }
  else dia.c[r.id] = Math.round((dia.c[r.id] || 0) + secs);
  db.gml.running = null;
  return r;
}

// ---------------- regras ----------------
function gmlLivroAtivo() { return (db.gml.livros || []).find(l => !l.fim) || null; }
function gmlMeta(r) {
  if (r.area === 'leitura') { const l = gmlLivroAtivo(); if (l && +l.meta_min) return +l.meta_min; }
  return +r.meta || 0;
}
function gmlNomeM(r) {
  if (r.area === 'leitura') { const l = gmlLivroAtivo(); if (l) return 'Leitura · ' + l.titulo; }
  return r.nome;
}
function gmlRotinaDoDia(d) { const w = gmlDow(d); return db.gml.rotina.filter(r => r.ativo !== false && (r.dias || [0, 1, 2, 3, 4, 5, 6]).includes(w)); }
function gmlClientesDoDia(d) { const w = gmlDow(d); return db.gml.clientes.filter(c => c.ativo !== false && (c.dias || [1, 2, 3, 4, 5]).includes(w)); }

function gmlStM(d, r) {
  const rec = gmlRecM(d, r.id);
  const st = rec && rec.st;
  if (st === 'folga' || st === 'cancelada' || st === 'adiada') return st;
  if (r.tipo === 'timer') return gmlSecsM(d, r.id) >= gmlMeta(r) * 60 ? 'feita' : 'pendente';
  if (st === 'feita') return 'feita';
  if (r.auto === 'acordar' && !st) { const dia = gmlDia(d); if (dia && dia.acordou && dia.acordou <= db.gml.config.hora_acordar) return 'feita'; }
  return 'pendente';
}
function gmlStC(d, c) {
  const dia = gmlDia(d);
  const st = dia && dia.cst && dia.cst[c.id];
  if (st) return st;
  return gmlSecsC(d, c.id) >= (+c.meta || 30) * 60 ? 'feita' : 'pendente';
}
function gmlAreaTarefa(t) { return t.tipo === 'cliente' || t.tipo === 'freela' ? 'trabalho' : t.tipo === 'dj' ? 'dj' : 'rotina'; }

// Contas a pagar do QG que vencem no dia d (custos mensais do perfil principal e pendências).
// Custos mensais se repetem todo mês (do mês atual em diante); o "pago" só vale para o mês atual.
// Faturas de cartão entram no dia de vencimento do cartão; o valor só aparece na próxima a vencer.
function gmlContas(d) {
  const out = [];
  const mes = d.slice(0, 7), mesAtual = gmlD().slice(0, 7);
  if (mes >= mesAtual) {
    const atual = mes === mesAtual;
    const perfil = (typeof _getPerfis === 'function' ? _getPerfis()[0] : null) || 'Eu';
    const [y, m] = mes.split('-').map(Number);
    const ult = new Date(y, m, 0).getDate();
    const noDia = dia => { dia = parseInt(dia, 10); return !!dia && mes + '-' + String(Math.min(dia, ult)).padStart(2, '0') === d; };
    (db.custos_mensais || []).forEach(c => {
      if ((c.perfil || 'Eu') !== perfil) return;
      if (typeof _custoAtivoNoMes === 'function' ? !_custoAtivoNoMes(c, mes) : (c.mes_inicio && mes < c.mes_inicio)) return;
      if (!noDia(c.dia_vencimento)) return;
      out.push({ virtual: true, id: 'custo-' + c.id, data: d, titulo: 'Pagar ' + c.nome, valor: (+c.valor || 0) + (atual ? (+c.valor_atrasado || 0) : 0), tipo: 'conta', st: atual && c.pago ? 'feita' : 'pendente', ir: 'custos' });
    });
    (db.bancos_saldo || []).filter(b => b.tipo === 'credito' && (typeof _perfilDoCartao !== 'function' || _perfilDoCartao(b) === perfil)).forEach(card => {
      if (!noDia(card.vencimento_fatura)) return;
      const aberta = typeof _faturaAbertaCartao === 'function' ? +_faturaAbertaCartao(card.id) || 0 : 0;
      const proxima = gmlProximoVenc(card.vencimento_fatura) === d;
      if (proxima && aberta <= 0.004) return; // nada a pagar nesta fatura
      out.push({ virtual: true, id: 'fatura-' + card.id, data: d, titulo: 'Pagar fatura ' + (card.nome || 'cartão'), valor: proxima ? aberta : 0, tipo: 'conta', st: 'pendente', ir: 'custos' });
    });
  }
  (db.pendencias || []).forEach(p => (p.entradas || []).forEach(e => {
    if (e.data_pagar !== d) return;
    const pago = (e.pagamentos || []).reduce((s, x) => s + (+x.valor || 0), 0);
    const falta = (+e.valor || 0) - pago;
    out.push({ virtual: true, id: 'pend-' + e.id, data: d, titulo: 'Pagar ' + (p.pessoa || 'pendência'), valor: Math.max(0, falta), tipo: 'conta', st: (e.pago || falta <= 0.01) ? 'feita' : 'pendente', ir: 'pendencias' });
  }));
  return out;
}

// Próxima data (hoje ou depois) em que cai o dia de vencimento "dia".
function gmlProximoVenc(dia) {
  dia = parseInt(dia, 10); if (!dia) return null;
  const h = gmlD(); const [y, m] = h.split('-').map(Number);
  for (let i = 0; i < 2; i++) {
    const ult = new Date(y, m - 1 + i + 1, 0);
    const d = gmlD(new Date(ult.getFullYear(), ult.getMonth(), Math.min(dia, ult.getDate())));
    if (d >= h) return d;
  }
  return null;
}

// Tudo que é obrigatório no dia d. Contas do QG só contam no dia de hoje (o app não guarda quando foram pagas).
function gmlItens(d) {
  const g = db.gml;
  if (d < g.inicio) return [];
  const its = [];
  gmlRotinaDoDia(d).forEach(r => its.push({ k: 'm', r, area: r.area, st: gmlStM(d, r) }));
  gmlClientesDoDia(d).forEach(c => its.push({ k: 'c', c, area: 'trabalho', st: gmlStC(d, c) }));
  g.tarefas.filter(t => t.data === d).forEach(t => its.push({ k: 't', t, area: gmlAreaTarefa(t), st: t.st || 'pendente' }));
  if (d === gmlD()) gmlContas(d).forEach(t => its.push({ k: 'v', t, area: 'rotina', st: t.st }));
  return its;
}
function gmlFechado(st) { return GML_FECHADOS.includes(st); }
function gmlPerfeito(d) { const its = gmlItens(d); return its.length > 0 && its.every(i => gmlFechado(i.st)); }

function gmlOfensiva(hoje) {
  let n = 0, d = gmlAdd(hoje, -1);
  while (d >= db.gml.inicio) {
    const its = gmlItens(d);
    if (its.length) { if (its.every(i => gmlFechado(i.st))) n++; else break; }
    d = gmlAdd(d, -1);
  }
  const hojeOk = gmlPerfeito(hoje);
  return { n: n + (hojeOk ? 1 : 0), base: n, hojeOk };
}

// ok | folga | neutro | falhou | pendente(hoje)
function gmlAvaliaArea(area, d, hoje) {
  const its = gmlItens(d).filter(i => i.area === area && i.k !== 't' && i.k !== 'v');
  if (!its.length || its.every(i => i.st === 'cancelada' || i.st === 'adiada')) return 'neutro';
  if (its.every(i => gmlFechado(i.st))) return its.some(i => i.st === 'feita') ? 'ok' : 'folga';
  return d === hoje ? 'pendente' : 'falhou';
}
function gmlOfensivaArea(area, hoje) {
  let n = 0, d = gmlAdd(hoje, -1);
  while (d >= db.gml.inicio) {
    const v = gmlAvaliaArea(area, d, hoje);
    if (v === 'falhou') break;
    if (v === 'ok' || v === 'folga') n++;
    d = gmlAdd(d, -1);
  }
  const vh = gmlAvaliaArea(area, hoje, hoje);
  if (vh === 'ok' || vh === 'folga') n++;
  const semana = [];
  for (let i = 6; i >= 0; i--) { const dd = gmlAdd(hoje, -i); semana.push(dd < db.gml.inicio ? 'neutro' : gmlAvaliaArea(area, dd, hoje)); }
  return { n, hoje: vh, semana };
}

// Tempo além da meta vira moeda da mesma atividade: cada meta inteira extra = 1 moeda.
function gmlMoedasGanhas(d) {
  const out = [];
  if (d < db.gml.inicio) return out;
  gmlRotinaDoDia(d).filter(r => r.tipo === 'timer').forEach(r => {
    const meta = gmlMeta(r) * 60;
    if (!meta) return;
    const n = Math.floor((gmlSecsM(d, r.id) - meta) / meta);
    for (let i = 0; i < n; i++) out.push({ id: d + ':' + r.id + ':' + i, area: r.area, ganho: d, vence: gmlAdd(d, db.gml.config.moeda_dias) });
  });
  return out;
}
function gmlCarteira(hoje) {
  const usadas = new Set((db.gml.moedas_usadas || []).map(u => u.id));
  const out = [];
  for (let i = db.gml.config.moeda_dias; i >= 0; i--) {
    gmlMoedasGanhas(gmlAdd(hoje, -i)).forEach(m => {
      if (usadas.has(m.id) || m.vence < hoje) return;
      out.push(Object.assign({}, m, { nova: m.ganho === hoje }));
    });
  }
  return out.sort((a, b) => a.vence.localeCompare(b.vence));
}

function gmlXpItem(d, i) {
  const C = db.gml.config;
  if (i.st !== 'feita') return 0;
  if (i.k === 'm') {
    if (i.r.tipo !== 'timer') return C.xp_check;
    const extra = Math.max(0, Math.floor(gmlSecsM(d, i.r.id) / 60) - gmlMeta(i.r));
    return C.xp_timer + Math.floor(extra / 3);
  }
  if (i.k === 'c') { const mm = Math.floor(gmlSecsC(d, i.c.id) / 60); return C.xp_timer + Math.max(0, Math.floor((mm - (+i.c.meta || 30)) / 15)) * 10; }
  return C.xp_tarefa;
}
function gmlXpDia(d) {
  const its = gmlItens(d);
  let x = its.reduce((a, i) => a + gmlXpItem(d, i), 0);
  if (its.length && its.every(i => gmlFechado(i.st))) x += db.gml.config.bonus_dia;
  const dia = gmlDia(d);
  return x + ((dia && dia.bonus) || 0);
}

// Índice 2027 (provisório): % do que era obrigatório e foi cumprido (feita ou folga) nos últimos 28 dias.
// Cancelada/adiada com motivo não entra na conta. Hoje só entra o que já foi fechado.
function gmlIndice(hoje) {
  let tot = 0, ok = 0;
  for (let i = 0; i < 28; i++) {
    const d = gmlAdd(hoje, -i);
    if (d < db.gml.inicio) break;
    let its = gmlItens(d).filter(x => x.st !== 'cancelada' && x.st !== 'adiada');
    if (d === hoje) its = its.filter(x => x.st === 'feita' || x.st === 'folga');
    tot += its.length;
    ok += its.filter(x => x.st === 'feita' || x.st === 'folga').length;
  }
  return tot ? Math.max(1, Math.round(ok / tot * 100)) : 1;
}

function gmlXpArea(d) {
  const out = { trabalho: 0, academia: 0, leitura: 0, dj: 0 };
  gmlItens(d).forEach(i => { if (out[i.area] !== undefined) out[i.area] += gmlXpItem(d, i); });
  return out;
}

// ---------------- boot / navegação ----------------
function gmlBoot() {
  const nav = document.getElementById('navGame');
  const evo = document.querySelector('.nav-item[data-page="evolucao"]');
  const on = gmlAtivo();
  if (nav) nav.style.display = on ? '' : 'none';
  if (evo) evo.style.display = on ? 'none' : '';
  if (!on) return false;
  let mudou = gmlEnsure();
  // "Acordar às 7h": 1ª vez que o QG abre no PC no dia.
  const hoje = gmlD();
  const desktop = (window.innerWidth || screen.width) > 760;
  if (desktop) {
    const dia = gmlDia(hoje, true);
    if (!dia.acordou) { const n = new Date(); dia.acordou = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'); mudou = true; }
  }
  if (mudou) saveData();
  gmlStartTicker();
  gmlGcalIniciar();
  return true;
}
function gmlPaginaInicial() { return gmlAtivo() && (window.innerWidth || screen.width) > 760; }

// ---------------- render ----------------
function renderGame() {
  if (!gmlAtivo()) { document.getElementById('contentArea').innerHTML = '<div class="empty-state"><div class="empty-text">Game My Life desligado nas configurações.</div></div>'; return; }
  if (gmlEnsure()) saveData();
  const hoje = gmlD();
  const its = gmlItens(hoje);
  const feitos = its.filter(i => gmlFechado(i.st)).length;
  const of = gmlOfensiva(hoje);
  const xp = gmlXpDia(hoje);
  const carteira = gmlCarteira(hoje);
  const idx = gmlIndice(hoje);
  const falta = its.length - feitos;
  const C = db.gml.config;
  const dataLbl = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  const run = db.gml.running;
  const runNome = run ? (run.k === 'm' ? gmlNomeM(db.gml.rotina.find(r => r.id === run.id) || { nome: '?' }) : (db.gml.clientes.find(c => c.id === run.id) || { nome: '?' }).nome) : '';

  document.getElementById('contentArea').innerHTML = `
  <div class="gml">
    <div class="gml-main">
      <div class="g-top">
        <div>
          <div class="g-rec g-mono">REC · <span id="gmlNow">--:--</span></div>
          <h1 class="g-anton">Game My Life</h1>
          <div class="g-mono g-date">${gmlEsc(dataLbl)}</div>
        </div>
        <div class="g-pills">
          <div class="g-pill g-click" title="Dias seguidos com tudo fechado. Clique para ver o que falta hoje" onclick="gmlVerFaltam()">🔥 ${of.n}<span>DIAS</span></div>
          <div class="g-pill g-click" title="Pontos de evolução hoje. Clique para ver o que falta" onclick="gmlVerFaltam()">⚡ <span id="gmlXpPill">${xp}</span><span>XP HOJE</span></div>
          <div class="g-pill" title="Moedas de folga guardadas (valem ${C.moeda_dias} dias)">🪙 ${carteira.length}<span>FOLGAS</span></div>
          <div class="g-pill" title="Dinheiro físico (carteira) do QG">💵 ${gmlMoney(db.dinheiro_fisico || 0)}<span>NA MÃO</span></div>
          <div class="g-pill" title="Índice Biel 2027 (provisório)">🦖 ${idx}<span>/100</span></div>
          <button class="g-icon" title="Ajustes do Game My Life" onclick="gmlAjustes()">⚙️</button>
        </div>
      </div>

      <section class="g-hero g-click" title="Ver as missões que faltam hoje" onclick="gmlVerFaltam()">
        <div class="g-ring">
          <svg width="110" height="110" viewBox="0 0 110 110"><circle cx="55" cy="55" r="46" stroke="#3A322E" stroke-width="12" fill="none"/><circle cx="55" cy="55" r="46" stroke="#3FA765" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="289" stroke-dashoffset="${289 - 289 * (its.length ? feitos / its.length : 0)}"/></svg>
          <div class="g-ringc"><b>${feitos}/${its.length}</b><span>MISSÕES</span></div>
        </div>
        <div class="g-mid">
          <div class="g-anton g-htitle">${falta === 0 && its.length ? 'Dia perfeito, Biel!' : falta <= 3 ? 'Quase lá!' : 'Bora, Biel!'}</div>
          <p>${falta === 0 && its.length ? 'Ofensiva garantida. Tempo extra agora vira moeda de folga.' : `${falta === 1 ? 'Falta 1 missão' : `Faltam ${falta} missões`} pra manter a ofensiva de ${of.base} ${of.base === 1 ? 'dia' : 'dias'}.`}</p>
          ${falta ? '<button class="g-btn sm g-verfalta">📋 Ver o que falta</button>' : ''}
          <div class="g-xpbar"><i style="width:${Math.min(100, xp / C.xp_meta_dia * 100)}%"></i></div>
          <div class="g-metaxp"><span>${xp} / ${C.xp_meta_dia} XP</span><span>DIA PERFEITO = +${C.bonus_dia} XP</span></div>
        </div>
        <img src="assets/trec-dino.png" alt="">
        <div class="g-bubble">${run ? 'Gravando: ' + gmlEsc(runNome) + ' ⏺' : falta === 0 && its.length ? 'Rugido liberado! 🦖' : 'Fecha as de hoje antes de adiantar a semana!'}</div>
      </section>

      <div class="g-sec"><span class="g-anton">Missões do dia</span><span class="g-mono">ROTINA · HÁBITOS · OFENSIVAS</span></div>
      ${gmlHtmlMissoes(hoje)}

      <div class="g-sec"><span class="g-anton">Trabalho · clientes</span><span class="g-mono">META POR CLIENTE NO DIA</span>
        <span class="g-sp"><button class="g-btn w sm" onclick="gmlFreela()">+ Freela / show</button></span></div>
      ${gmlHtmlClientes(hoje)}

      ${gmlHtmlKanban(hoje)}
    </div>

    <div class="gml-rail">
      <div class="g-card"><h3><span class="g-anton">Ofensivas</span><span class="g-mono g-ex">ÚLTIMOS 7 DIAS</span></h3>${gmlHtmlOfensivas(hoje)}</div>
      <div class="g-card"><h3><span class="g-anton">Carteira de folgas</span><span class="g-mono g-ex">VALEM ${C.moeda_dias} DIAS</span></h3>${gmlHtmlCarteira(carteira, hoje)}
        <div class="g-hint">Tempo além da meta vira moeda <b>da mesma atividade</b>: 1 h de DJ com meta de 30 min = 1 moeda de DJ, que paga 1 dia sem DJ. Moeda ganha hoje só paga a partir de amanhã.</div></div>
      <div class="g-card"><h3><span class="g-anton">Evolução pessoal</span><span class="g-mono g-ex">PROVISÓRIO</span></h3>
        <div class="g-gauge"><div class="g-num">${idx}<small>/100</small></div>
        <p><b>Índice Biel 2027.</b> Por enquanto é a % do que era obrigatório e foi cumprido nos últimos 28 dias (cancelada ou adiada com motivo não conta contra).</p></div>
        <div class="g-gtrack"><i style="width:${idx}%"></i><b style="left:${C.meta_indice}%" title="Meta: ${C.meta_indice}"></b></div>
        <div class="g-chart" id="gmlEvo"></div><div class="g-legend">${['trabalho', 'academia', 'leitura', 'dj'].map(a => `<span><i style="background:${GML_AREAS[a].hex}"></i>${GML_AREAS[a].n}</span>`).join('')}</div></div>
      <div class="g-card"><h3><span class="g-anton">Financeiro</span><span class="g-mono g-ex">DO QG</span></h3>${gmlHtmlFin()}</div>
      <div class="g-card"><h3><span class="g-anton">Saúde</span><span class="g-mono g-ex">PERFIL</span></h3>${gmlHtmlSaude()}</div>
    </div>
  </div>`;
  gmlDesenharEvo(hoje);
  gmlDesenharFin();
  if (gmlListaAberta()) gmlVerFaltam();
  gmlTick(true);
  gmlNotificarDia(hoje, its);
}

// ---------------- lista do que falta hoje (abre pelo painel do topo) ----------------
let gmlDaLista = false; // o menu ⋯ foi aberto pela lista? então volta pra ela depois da ação
function gmlListaAberta() { return !!document.getElementById('gmlFaltam') && !!document.getElementById('modalOverlay')?.classList.contains('open'); }
function gmlVerFaltam() {
  const hoje = gmlD();
  const its = gmlItens(hoje), abertas = its.filter(i => !gmlFechado(i.st));
  const n = abertas.length;
  const titulo = !its.length ? 'Nenhuma missão hoje' : !n ? 'Dia perfeito!' : n === 1 ? 'Falta 1 missão hoje' : `Faltam ${n} missões hoje`;
  const grupos = Object.keys(GML_PERIODOS).map(p => [GML_PERIODOS[p], abertas.filter(i => i.k === 'm' && (i.r.periodo || 'manha') === p)]);
  grupos.push(['💼 CLIENTES', abertas.filter(i => i.k === 'c')]);
  grupos.push(['🧠 CARDS DE HOJE', abertas.filter(i => i.k === 't').sort((a, b) => (a.t.hora || '99').localeCompare(b.t.hora || '99'))]);
  grupos.push(['💸 CONTAS QUE VENCEM HOJE', abertas.filter(i => i.k === 'v')]);
  const corpo = n
    ? `<p>${its.length - n} de ${its.length} fechadas. Feche estas e ganhe <b>+${db.gml.config.bonus_dia} XP</b> de dia perfeito.</p>`
      + grupos.filter(g => g[1].length).map(g => `<div class="g-fh">${g[0]} · ${g[1].length}</div>` + g[1].map(i => gmlHtmlFalta(hoje, i)).join('')).join('')
    : `<p>${its.length ? 'Tudo fechado por hoje. Ofensiva garantida! 🦖' : 'Ajuste a rotina em ⚙️ ou crie um card no kanban.'}</p>`;
  if (gmlListaAberta()) { // só atualiza, sem perder a rolagem
    document.getElementById('modalTitle').textContent = titulo;
    document.getElementById('gmlFaltam').innerHTML = corpo;
  } else openModal(titulo, `<div class="gml-modal" id="gmlFaltam">${corpo}</div>`);
}

function gmlHtmlFalta(hoje, i) {
  const C = db.gml.config, run = db.gml.running;
  let ic, nome, sub, acao, menu = '', on = false;
  const timer = (k, id, secs, meta) => {
    on = !!run && run.k === k && run.id === id && run.d === hoje;
    sub = `<span data-gml-clock="${k}:${id}">${gmlFmt(secs)}</span> de ${meta} min`;
    acao = `<button class="btn btn-sm ${on ? 'btn-outline' : 'btn-primary'}" onclick="gmlTimer('${k}','${id}')">${on ? '⏸ Pausar' : '▶ Iniciar'}</button>`;
  };
  if (i.k === 'm') {
    ic = gmlEsc(i.r.emoji || '•'); nome = gmlNomeM(i.r);
    if (i.r.tipo === 'timer') timer('m', i.r.id, gmlSecsM(hoje, i.r.id), gmlMeta(i.r));
    else { sub = `+${C.xp_check} XP`; acao = `<button class="btn btn-sm btn-primary" onclick="gmlCheck('${i.r.id}')">✓ Concluir</button>`; }
    menu = i.r.id;
  } else if (i.k === 'c') {
    ic = `<span class="g-fav" style="background:${gmlEsc(i.c.cor || '#968B84')}">${gmlEsc((i.c.nome || '?')[0])}</span>`; nome = i.c.nome;
    timer('c', i.c.id, gmlSecsC(hoje, i.c.id), +i.c.meta || 30);
    menu = i.c.id;
  } else if (i.k === 't') {
    const cli = i.t.cliente && db.gml.clientes.find(c => c.id === i.t.cliente);
    ic = '📌'; nome = i.t.titulo;
    sub = (i.t.hora ? i.t.hora + ' · ' : '') + gmlEsc(cli ? cli.nome : (GML_TIPOS[i.t.tipo] || GML_TIPOS.pessoal).n) + ` · +${C.xp_tarefa} XP`;
    acao = `<button class="btn btn-sm btn-primary" onclick="gmlTarefaFeita('${i.t.id}')">✓ Concluir</button>`;
    menu = i.t.id;
  } else {
    ic = '💸'; nome = i.t.titulo; sub = (i.t.valor ? gmlMoney(i.t.valor) + ' · ' : '') + 'marque como paga no QG';
    acao = `<button class="btn btn-sm btn-outline" onclick="closeModal();navigate('${i.t.ir}')">Abrir ↗</button>`;
  }
  return `<div class="g-fi ${on ? 'run' : ''}"><div class="g-fic">${ic}</div><div class="g-fn"><b>${gmlEsc(nome)}</b><small>${sub}</small></div>${acao}${menu ? `<button class="g-mini" title="Cancelar, adiar, remarcar, moeda, lançar tempo" onclick="gmlMenu('${i.k}','${menu}',true)">⋯</button>` : '<span></span>'}</div>`;
}
// Fecha o menu ⋯ e, se ele veio da lista do que falta, volta pra ela.
function gmlFecharMenu() { closeModal(); if (gmlDaLista) { gmlDaLista = false; gmlVerFaltam(); } }

function gmlHtmlMissoes(hoje) {
  const rot = gmlRotinaDoDia(hoje);
  if (!rot.length) return '<div class="g-hint">Nenhuma missão de rotina hoje. Ajuste em ⚙️.</div>';
  let h = '';
  for (const p of Object.keys(GML_PERIODOS)) {
    const list = rot.filter(r => (r.periodo || 'manha') === p);
    if (!list.length) continue;
    h += `<div class="g-period g-mono">${GML_PERIODOS[p]}</div><div class="g-ms">` + list.map(r => gmlHtmlMissao(hoje, r)).join('') + '</div>';
  }
  return h;
}

function gmlHtmlMissao(hoje, r) {
  const st = gmlStM(hoje, r), rec = gmlRecM(hoje, r.id) || {};
  const run = db.gml.running && db.gml.running.k === 'm' && db.gml.running.id === r.id && db.gml.running.d === hoje;
  const done = st === 'feita', off = st === 'cancelada' || st === 'adiada', folga = st === 'folga';
  const area = GML_AREAS[r.area] || GML_AREAS.rotina, col = area.hex;
  let sub = '', right = '', bar = '';
  if (r.tipo !== 'timer') {
    sub = r.auto === 'acordar'
      ? `<span class="g-tag b">🖥️ 1ª abertura do QG no PC</span><span>${(gmlDia(hoje) || {}).acordou ? 'hoje: ' + gmlDia(hoje).acordou : 'ainda não abriu no PC'}</span>`
      : `<span class="g-tag">${area.n}</span>`;
    right = off || folga ? '' : `<button class="g-check ${done ? 'on' : ''}" onclick="gmlCheck('${r.id}')">✓</button>`;
  } else {
    const meta = gmlMeta(r);
    const secs = gmlSecsM(hoje, r.id), mm = Math.floor(secs / 60), extra = Math.max(0, mm - meta);
    const coins = meta ? Math.max(0, Math.floor((secs - meta * 60) / (meta * 60))) : 0;
    sub = `<span class="g-tag" style="background:${col}1f;color:${col}">${area.n}</span><span>Meta ${meta} min</span>`
      + (extra ? `<span class="g-tag g">+${extra} min extra</span>` : '')
      + (coins ? `<span class="g-tag y">🪙 +${coins}</span>` : '');
    if (r.area === 'leitura') {
      const l = gmlLivroAtivo();
      if (l) {
        const feitos = gmlDiasLivro(l, hoje);
        sub += `<span class="g-tag y">📚 ofensiva dia ${feitos} de ${l.dias}</span>`;
        if (feitos >= +l.dias) sub += `<span class="g-tag g g-click" onclick="gmlConcluirLivro()">🏁 concluir livro +${db.gml.config.bonus_livro} XP</span>`;
      } else sub += `<span class="g-tag g-click" onclick="gmlAjustes()">📚 cadastrar livro</span>`;
    }
    if (r.area === 'academia') sub += `<span class="g-tag o g-click" onclick="gmlTreino('${r.id}')">🏋️ ${(rec.treino || []).length ? rec.treino.length + ' exercícios' : 'registrar treino'}</span>`;
    const pct = meta ? Math.min(100, mm / meta * 100) : 0;
    bar = `<div class="g-bar"><i data-gml-bar="m:${r.id}" style="width:${pct}%;background:${done ? 'var(--g-green)' : col}"></i></div>`;
    right = `<span class="g-clock" data-gml-clock="m:${r.id}" style="color:${run ? 'var(--g-orange)' : 'var(--g-ink2)'}">${gmlFmt(secs)}</span>`
      + (off || folga ? '' : `<button class="g-btn ${run ? '' : 'g'} sm" onclick="gmlTimer('m','${r.id}')">${run ? '⏸ Pausar' : done ? '▶ Mais' : '▶ Iniciar'}</button>`);
  }
  if (off) sub += `<span class="g-tag">${st} · ${gmlEsc(rec.motivo || '')}</span>`;
  if (folga) sub += '<span class="g-tag y">🪙 paga com moeda</span>';
  return `<div class="g-m ${done || folga ? 'done' : ''} ${run ? 'run' : ''} ${off ? 'off' : ''}">
    <div class="g-ic" style="${r.tipo === 'timer' && !done ? `background:${col}1f` : ''}">${gmlEsc(r.emoji || '•')}</div>
    <div><div class="g-t">${gmlEsc(gmlNomeM(r))}</div><div class="g-s">${sub}</div>${bar}</div>
    <div class="g-acts">${right}<button class="g-icon" title="Cancelar, adiar, remarcar, moeda, lançar tempo" onclick="gmlMenu('m','${r.id}')">⋯</button></div></div>`;
}

function gmlDiasLivro(l, hoje) {
  const r = db.gml.rotina.find(x => x.area === 'leitura');
  if (!r) return 0;
  let n = 0;
  for (let d = l.inicio; d <= hoje; d = gmlAdd(d, 1)) if (gmlStM(d, r) === 'feita') n++;
  return n;
}

function gmlHtmlClientes(hoje) {
  const cls = gmlClientesDoDia(hoje);
  if (!cls.length) return '<div class="g-hint">Sem meta de clientes hoje.</div>';
  const run = db.gml.running;
  const tot = cls.reduce((a, c) => a + Math.floor(gmlSecsC(hoje, c.id) / 60), 0);
  const metaTot = cls.reduce((a, c) => a + (+c.meta || 30), 0);
  return `<div class="g-clients">` + cls.map(c => {
    const on = run && run.k === 'c' && run.id === c.id && run.d === hoje;
    const st = gmlStC(hoje, c), secs = gmlSecsC(hoje, c.id), mm = Math.floor(secs / 60), meta = +c.meta || 30;
    const off = st === 'cancelada' || st === 'adiada';
    const xp = gmlXpItem(hoje, { k: 'c', c, st });
    return `<div class="g-cl ${on ? 'run' : ''} ${st === 'feita' ? 'done' : ''} ${off ? 'off' : ''}">
      <div class="g-clh"><div class="g-av" style="background:${gmlEsc(c.cor || '#968B84')}">${gmlEsc((c.nome || '?')[0])}</div><div><div class="g-n">${gmlEsc(c.nome)}</div><div class="g-k g-mono">${off ? st.toUpperCase() : st === 'feita' ? '✅ META OK' : 'META ' + meta + ' MIN'}</div></div>
        <button class="g-icon sm" onclick="gmlMenu('c','${c.id}')">⋯</button></div>
      <div class="g-clock big" data-gml-clock="c:${c.id}" style="color:${on ? 'var(--g-blue)' : 'var(--g-ink)'}">${gmlFmt(secs)}</div>
      <div class="g-bar"><i data-gml-bar="c:${c.id}" style="width:${Math.min(100, mm / meta * 100)}%;background:${st === 'feita' ? 'var(--g-green)' : 'var(--g-blue)'}"></i></div>
      <div class="g-row"><span class="g-tag ${xp ? 'g' : ''}">${xp ? '+' + xp + ' XP' : mm + '/' + meta + ' min'}</span>
      ${off ? '' : `<button class="g-btn ${on ? '' : 'b'} sm" onclick="gmlTimer('c','${c.id}')">${on ? '⏸' : '▶'}</button>`}</div></div>`;
  }).join('') + `</div><div class="g-hint">Hoje: <b>${Math.floor(tot / 60)}h${String(tot % 60).padStart(2, '0')}</b> de ${Math.floor(metaTot / 60)}h${String(metaTot % 60).padStart(2, '0')} em clientes. Cada 15 min além da meta: <b>+10 XP</b>. Trabalho mensal é obrigatório e não vira moeda de folga.</div>`;
}

// Cards de um dia: tarefas do game + contas do QG (virtuais)
function gmlCardsDia(d, hoje) {
  return db.gml.tarefas.filter(t => t.data === d).map(t => ({ t, v: false }))
    .concat(gmlContasSemana(d, hoje).map(t => ({ t, v: true })))
    .concat((gmlGcalEventos[d] || []).map(t => ({ t, v: true })))
    .sort((a, b) => (a.t.hora || '99') < (b.t.hora || '99') ? -1 : (a.t.hora || '99') > (b.t.hora || '99') ? 1 : 0);
}
function gmlResumoKb(dias, hoje) {
  const todos = dias.flatMap(d => gmlCardsDia(d, hoje));
  const cs = todos.filter(c => c.t.tipo !== 'agenda');
  const ag = todos.length - cs.length;
  const feitas = cs.filter(c => (c.t.st || 'pendente') === 'feita').length;
  const contas = cs.filter(c => (c.v || c.t.tipo === 'conta') && !gmlFechado(c.t.st || 'pendente')).length;
  return `${cs.length} ${cs.length === 1 ? 'MISSÃO' : 'MISSÕES'} · ${feitas} ${feitas === 1 ? 'FEITA' : 'FEITAS'}` + (contas ? ` · ${contas} ${contas === 1 ? 'CONTA' : 'CONTAS'} A PAGAR` : '') + (ag ? ` · ${ag} NA AGENDA` : '');
}

function gmlHtmlKanban(hoje) {
  const mes = gmlKbModo === 'mes';
  const nav = mes ? 'gmlMes' : 'gmlSemana';
  let titulo, corpo, dias = [];
  if (mes) {
    const base = gmlParse(hoje.slice(0, 7) + '-01'); base.setMonth(base.getMonth() + gmlMesOffset);
    const prim = gmlD(base), ult = gmlD(new Date(base.getFullYear(), base.getMonth() + 1, 0)), mm = prim.slice(0, 7);
    titulo = GML_MES[base.getMonth()] + ' ' + base.getFullYear();
    let h = '<div class="g-mg">' + ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'].map(w => `<div class="g-wh g-mono">${w}</div>`).join('');
    for (let d = gmlSegunda(prim); d <= ult || gmlDow(d) !== 1; d = gmlAdd(d, 1)) {
      if (d.slice(0, 7) === mm) dias.push(d);
      const cs = gmlCardsDia(d, hoje), MAX = 3;
      const abertas = cs.filter(c => c.t.tipo !== 'agenda' && !gmlFechado(c.t.st || 'pendente')).length;
      const chips = cs.slice(0, MAX).map(({ t, v }) => {
        const ag = t.tipo === 'agenda';
        const st = t.st || 'pendente', k = ag ? 'ag' : v ? 'y' : (GML_TIPOS[t.tipo] || GML_TIPOS.pessoal).k;
        const late = !ag && d < hoje && !gmlFechado(st);
        return `<div class="g-chip ${k} ${st === 'feita' ? 'done' : ''} ${st === 'cancelada' || st === 'adiada' ? 'off' : ''} ${late ? 'late' : ''}" title="${gmlEsc(t.titulo)}${ag ? ' · ' + gmlEsc(t.agenda) : ' · ' + st}">${t.hora ? t.hora + ' ' : ''}${gmlEsc(t.titulo)}</div>`;
      }).join('');
      h += `<div class="g-md ${d.slice(0, 7) !== mm ? 'out' : ''} ${d === hoje ? 'today' : ''} ${d < hoje ? 'past' : ''}" onclick="gmlAbrirSemana('${d}')" title="Abrir a semana de ${gmlBR(d)}">
        <div class="g-dn"><b>${+d.slice(8, 10)}</b>${cs.length ? `<span class="g-mono">${abertas ? abertas + (abertas === 1 ? ' ABERTA' : ' ABERTAS') : '✓'}</span>` : ''}</div>
        ${chips}${cs.length > MAX ? `<div class="g-more">+${cs.length - MAX} mais</div>` : ''}</div>`;
    }
    corpo = h + '</div>';
  } else {
    const seg = gmlAdd(gmlSegunda(hoje), gmlSemanaOffset * 7);
    const dom = gmlAdd(seg, 6);
    titulo = gmlBR(seg) + ' → ' + gmlBR(dom);
    const hojeOk = gmlPerfeito(hoje);
    const cols = [];
    for (let i = 0; i < 7; i++) {
      const d = gmlAdd(seg, i); dias.push(d);
      cols.push(`<div class="g-col ${d === hoje ? 'today' : ''}"><div class="g-ch"><b>${GML_DOW[gmlDow(d)]}</b><span class="g-mono">${gmlBR(d)}</span></div>`
        + gmlCardsDia(d, hoje).map(({ t, v }) => gmlHtmlCard(t, v, d, hoje, hojeOk)).join('')
        + `<button class="g-kadd" onclick="gmlNovaTarefa('${d}')">+ missão</button></div>`);
    }
    corpo = `<div class="g-kb">${cols.join('')}</div>`;
  }
  return `<div class="g-sec"><span class="g-anton">Download mental</span><span class="g-mono">KANBAN DA SEMANA · VISÃO DO MÊS</span>
    <span class="g-sp"><button class="g-btn w sm" onclick="gmlImportar()">🧠 Importar download mental</button></span></div>
    <div class="g-kbbar"><div class="g-segm"><button class="${mes ? '' : 'on'}" onclick="gmlModoKb('semana')">Semana</button><button class="${mes ? 'on' : ''}" onclick="gmlModoKb('mes')">Mês</button></div>
      <button class="g-btn w sm" onclick="${nav}(-1)">◀</button><button class="g-btn w sm" onclick="${nav}(0)">Hoje</button><button class="g-btn w sm" onclick="${nav}(1)">▶</button>
      <span class="g-anton g-kblbl">${titulo}</span><span class="g-mono g-kbsum">${gmlResumoKb(dias, hoje)}</span></div>
    ${corpo}
    <div class="g-hint">Contas a pagar e pendências do QG entram sozinhas no dia do vencimento (💸 do QG). O download mental também pode ser feito pelo Claude Code: ele cria os cards aqui.${mes ? ' Clique num dia para abrir a semana dele.' : ''}</div>`;
}
function gmlModoKb(m) { gmlKbModo = m; try { localStorage.setItem('gml_kb_modo', m); } catch (e) { /* sem localStorage */ } renderGame(); }
function gmlMes(n) { gmlMesOffset = n === 0 ? 0 : gmlMesOffset + n; renderGame(); }
function gmlAbrirSemana(d) {
  const hoje = gmlD();
  gmlSemanaOffset = Math.round((gmlParse(gmlSegunda(d)) - gmlParse(gmlSegunda(hoje))) / (7 * 864e5));
  gmlModoKb('semana');
}

// Contas do QG para mostrar no kanban (custos do mês atual + pendências; só as de hoje contam na ofensiva)
function gmlContasSemana(d) { return gmlContas(d); }

function gmlHtmlCard(t, virtual, d, hoje, hojeOk) {
  const st = t.st || 'pendente';
  const off = st === 'cancelada' || st === 'adiada';
  const tipo = GML_TIPOS[t.tipo] || GML_TIPOS.pessoal;
  const ag = t.tipo === 'agenda';
  let tag = ag ? '📅 ' + (t.agenda || 'Agenda') : virtual ? '💸 do QG' : tipo.n;
  if (!virtual && t.tipo === 'cliente' && t.cliente) { const c = db.gml.clientes.find(x => x.id === t.cliente); if (c) tag = c.nome; }
  const atrasada = !ag && d < hoje && !gmlFechado(st);
  const locked = !virtual && d > hoje && !hojeOk && st !== 'feita';
  let botoes;
  if (ag) return `<div class="g-kc g-kag" title="Compromisso do Google Agenda (não conta na ofensiva)">
    <div class="g-kt">${t.hora ? '<span class="g-hora">' + t.hora + (t.fim ? '–' + t.fim : '') + '</span> ' : ''}${gmlEsc(t.titulo)}</div>
    <div class="g-kf"><span class="g-tag b">${gmlEsc(tag)}</span><span><button class="g-mini" title="Abrir no Google Agenda" onclick="window.open('https://calendar.google.com/calendar/r/day/${d.replace(/-/g, '/')}','_blank')">↗️</button></span></div></div>`;
  if (virtual) botoes = `<button class="g-mini" title="Abrir no QG" onclick="navigate('${t.ir}')">${st === 'feita' ? '✅' : '↗️'}</button>`;
  else if (off) botoes = `<span class="g-tag">${st}</span><button class="g-mini" onclick="gmlMenu('t','${t.id}')">⋯</button>`;
  else botoes = `<button class="g-mini ${locked ? 'lock' : ''}" title="${locked ? 'Feche as missões de hoje primeiro' : 'Concluir'}" onclick="gmlTarefaFeita('${t.id}')">${locked ? '🔒' : st === 'feita' ? '↩️' : '✅'}</button><button class="g-mini" onclick="gmlMenu('t','${t.id}')">⋯</button>`;
  return `<div class="g-kc ${st === 'feita' ? 'done' : ''} ${off ? 'off' : ''} ${atrasada ? 'late' : ''}" title="${gmlEsc(t.obs || '')}">
    <div class="g-kt">${t.hora ? '<span class="g-hora">' + t.hora + '</span> ' : ''}${gmlEsc(t.titulo)}${t.valor ? ' · ' + gmlMoney(t.valor) : ''}</div>
    <div class="g-kf"><span class="g-tag ${virtual ? 'y' : tipo.k}">${gmlEsc(tag)}</span>${atrasada ? '<span class="g-tag r">atrasada</span>' : ''}<span>${botoes}</span></div></div>`;
}

function gmlHtmlOfensivas(hoje) {
  const areas = ['trabalho'].concat([...new Set(db.gml.rotina.filter(r => r.ativo !== false && r.area !== 'rotina').map(r => r.area))]);
  return areas.map(a => {
    const o = gmlOfensivaArea(a, hoje);
    const quente = o.hoje === 'ok' || o.hoje === 'folga';
    const dots = o.semana.map((v, i) => `<i class="${v === 'ok' ? 'on' : v === 'folga' ? 'fz' : v === 'falhou' ? 'x' : ''} ${i === 6 ? 'td' : ''}">${v === 'folga' ? '❄' : ''}</i>`).join('');
    return `<div class="g-streak"><div class="g-flame ${quente ? '' : 'cold'}">🔥</div><div><div class="g-n">${(GML_AREAS[a] || GML_AREAS.rotina).n}</div><div class="g-dots">${dots}</div></div><div class="g-big">${o.n}</div></div>`;
  }).join('') + '<div class="g-hint">Laranja = cumpriu · azul ❄ = pagou com moeda · vermelho = perdeu · contorno = hoje.</div>';
}

function gmlHtmlCarteira(w, hoje) {
  if (!w.length) return '<div class="g-hint" style="margin-top:0">Sem moedas guardadas.</div>';
  return w.map(c => `<div class="g-coin"><div class="g-cc">🪙</div><div><div class="g-n">${(GML_AREAS[c.area] || GML_AREAS.rotina).n}</div><div class="g-v">${c.nova ? 'ganha hoje · usa a partir de amanhã' : 'ganha ' + gmlBR(c.ganho) + ' · vence ' + gmlBR(c.vence)}</div></div>
    <button class="g-btn w sm" ${c.nova ? 'disabled' : ''} onclick="gmlUsarMoeda('${c.id}')">Usar hoje</button></div>`).join('');
}

function gmlHtmlFin() {
  const loc = gmlD().slice(0, 7);
  const g = (db.gastos || []).filter(x => (x.data || '').startsWith(loc) && !x.emprestado).reduce((a, x) => a + (+x.valor || 0), 0);
  const e = (db.entradas_caixa || []).filter(x => (x.data || '').startsWith(loc)).reduce((a, x) => a + (+x.valor || 0), 0);
  const s = e - g;
  return `<div class="g-kpis"><div class="g-kpi"><span class="g-mono">GANHEI</span><b>${gmlMoney(e)}</b></div><div class="g-kpi"><span class="g-mono">GASTEI</span><b>${gmlMoney(g)}</b></div>
    <div class="g-kpi"><span class="g-mono">SALDO</span><b style="color:${s >= 0 ? 'var(--g-green-d)' : 'var(--g-red)'}">${s >= 0 ? '▲' : '▼'} ${gmlMoney(Math.abs(s))}</b></div></div>
    <div class="g-chart" id="gmlFin"></div><div class="g-legend"><span><i style="background:#2F6CE5"></i>Ganhei</span><span><i style="background:#F26A3B"></i>Gastei</span></div>
    <div class="g-hint">Entradas de caixa x gastos do mês (mesma conta do Dashboard). Dinheiro e evolução ficam separados.</div>`;
}

function gmlHtmlSaude() {
  const s = db.gml.saude || {};
  const h = parseFloat(String(s.altura || '').replace(',', '.')), w = parseFloat(String(s.peso || '').replace(',', '.'));
  const imc = h > 0 && w > 0 ? (w / (h > 3 ? (h / 100) ** 2 : h * h)).toFixed(1) : '';
  const pesos = (s.pesos || []).slice(-6);
  return `<div class="g-health">
    <div><label class="g-mono">IDADE</label><input value="${gmlEsc(s.idade)}" placeholder="—" onchange="gmlSaude('idade',this.value)"></div>
    <div><label class="g-mono">ALTURA (M)</label><input value="${gmlEsc(s.altura)}" placeholder="—" onchange="gmlSaude('altura',this.value)"></div>
    <div><label class="g-mono">PESO (KG)</label><input value="${gmlEsc(s.peso)}" placeholder="—" onchange="gmlSaude('peso',this.value)"></div>
    <div><label class="g-mono">IMC</label><input value="${imc}" disabled placeholder="—"></div></div>
    ${pesos.length ? `<div class="g-hint">Peso: ${pesos.map(p => gmlBR(p.data) + ' ' + gmlEsc(p.kg) + ' kg').join(' · ')}</div>` : ''}
    <div class="g-row" style="margin-top:12px;justify-content:flex-start;gap:8px"><button class="g-btn b sm" onclick="gmlAtivarNotif()">🔔 Notificações</button></div>`;
}

// ---------------- gráficos (SVG) ----------------
function gmlTips(wrap) {
  let t = wrap.querySelector('.g-tip');
  if (!t) { t = document.createElement('div'); t.className = 'g-tip'; wrap.appendChild(t); }
  wrap.querySelectorAll('[data-tip]').forEach(el => {
    el.addEventListener('mousemove', e => { const r = wrap.getBoundingClientRect(); t.innerHTML = el.dataset.tip; t.style.opacity = 1; let x = e.clientX - r.left + 12; if (x + t.offsetWidth > r.width) x = e.clientX - r.left - t.offsetWidth - 12; t.style.left = x + 'px'; t.style.top = (e.clientY - r.top - 10) + 'px'; });
    el.addEventListener('mouseleave', () => { t.style.opacity = 0; });
  });
}
function gmlDesenharEvo(hoje) {
  const el = document.getElementById('gmlEvo'); if (!el) return;
  const order = ['trabalho', 'academia', 'leitura', 'dj'];
  const seg0 = gmlSegunda(hoje);
  const weeks = [], data = [];
  for (let w = 5; w >= 0; w--) {
    const s = gmlAdd(seg0, -7 * w);
    weeks.push(gmlBR(s));
    const tot = { trabalho: 0, academia: 0, leitura: 0, dj: 0 };
    for (let i = 0; i < 7; i++) { const d = gmlAdd(s, i); if (d > hoje || d < db.gml.inicio) continue; const x = gmlXpArea(d); order.forEach(a => { tot[a] += x[a]; }); }
    data.push(order.map(a => tot[a]));
  }
  const maxv = Math.max(100, ...data.map(r => r.reduce((a, b) => a + b, 0)));
  const max = Math.ceil(maxv / 100) * 100;
  const W = 316, H = 150, pl = 34, pb = 20, pt = 8, bw = 30, gap = (W - pl - weeks.length * bw) / weeks.length;
  let g = '';
  [0, .25, .5, .75, 1].forEach(f => { const v = Math.round(max * f), y = pt + (H - pt - pb) * (1 - f); g += `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" stroke="#EFE9DE"/><text x="${pl - 6}" y="${y + 3}" font-size="9" text-anchor="end" fill="#968B84" font-family="JetBrains Mono">${v}</text>`; });
  weeks.forEach((wk, i) => {
    const x = pl + gap / 2 + i * (bw + gap); let y = H - pb; const tot = data[i].reduce((a, b) => a + b, 0);
    const tip = `<b>Semana de ${wk}${i === 5 ? ' (atual)' : ''}</b> · ${tot} XP<br>` + order.map((a, j) => `<i style="background:${GML_AREAS[a].hex}"></i>${GML_AREAS[a].n}: ${data[i][j]}`).join('<br>');
    order.forEach((a, j) => { const v = data[i][j]; if (!v) return; const hh = (H - pt - pb) * v / max; y -= hh; g += `<rect x="${x}" y="${y + 1}" width="${bw}" height="${Math.max(0, hh - 2)}" rx="3" fill="${GML_AREAS[a].hex}"/>`; });
    g += `<rect x="${x - gap / 2}" y="${pt}" width="${bw + gap}" height="${H - pt - pb}" fill="transparent" data-tip="${tip.replace(/"/g, '&quot;')}"/>`;
    g += `<text x="${x + bw / 2}" y="${H - 5}" font-size="9" text-anchor="middle" fill="${i === 5 ? '#221D1B' : '#968B84'}" font-family="JetBrains Mono" font-weight="${i === 5 ? 700 : 500}">${wk}</text>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="XP de evolução por área nas últimas 6 semanas">${g}</svg>`;
  gmlTips(el);
}
function gmlDesenharFin() {
  const el = document.getElementById('gmlFin'); if (!el) return;
  const nomes = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  const now = new Date(), meses = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); meses.push({ k: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), n: nomes[d.getMonth()] }); }
  const gan = meses.map(m => (db.entradas_caixa || []).filter(x => (x.data || '').startsWith(m.k)).reduce((a, x) => a + (+x.valor || 0), 0));
  const gas = meses.map(m => (db.gastos || []).filter(x => (x.data || '').startsWith(m.k) && !x.emprestado).reduce((a, x) => a + (+x.valor || 0), 0));
  const top = Math.max(1000, ...gan, ...gas), max = Math.ceil(top / 1000) * 1000;
  const W = 316, H = 140, pl = 34, pb = 20, pt = 8, bw = 14, grp = (W - pl) / meses.length;
  let g = '';
  [0, .5, 1].forEach(f => { const v = max * f, y = pt + (H - pt - pb) * (1 - f); g += `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" stroke="#EFE9DE"/><text x="${pl - 6}" y="${y + 3}" font-size="9" text-anchor="end" fill="#968B84" font-family="JetBrains Mono">${(v / 1000).toLocaleString('pt-BR')}k</text>`; });
  meses.forEach((m, i) => {
    const x0 = pl + i * grp + (grp - 2 * bw - 2) / 2;
    [[gan[i], '#2F6CE5'], [gas[i], '#F26A3B']].forEach(([v, c], j) => { const hh = (H - pt - pb) * v / max; g += `<rect x="${x0 + j * (bw + 2)}" y="${H - pb - hh}" width="${bw}" height="${hh}" rx="3" fill="${c}"/>`; });
    const s = gan[i] - gas[i];
    const tip = `<b>${m.n}</b><br><i style='background:#2F6CE5'></i>Ganhei: ${gmlMoney(gan[i])}<br><i style='background:#F26A3B'></i>Gastei: ${gmlMoney(gas[i])}<br>Saldo: ${s >= 0 ? '▲' : '▼'} ${gmlMoney(Math.abs(s))}`;
    g += `<rect x="${pl + i * grp}" y="${pt}" width="${grp}" height="${H - pt - pb}" fill="transparent" data-tip="${tip.replace(/"/g, '&quot;')}"/>`;
    g += `<text x="${pl + i * grp + grp / 2}" y="${H - 5}" font-size="9" text-anchor="middle" fill="${i === 5 ? '#221D1B' : '#968B84'}" font-family="JetBrains Mono" font-weight="${i === 5 ? 700 : 500}">${m.n}</text>`;
  });
  el.innerHTML = (typeof _privacidadeAtiva !== 'undefined' && _privacidadeAtiva) ? '<div class="g-hint">Valores ocultos (👁).</div>' : `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ganhos e gastos dos últimos 6 meses">${g}</svg>`;
  gmlTips(el);
}

// ---------------- relógio / timer ao vivo ----------------
let gmlTicker = null;
let gmlUltimoEstado = '';
function gmlStartTicker() { if (!gmlTicker) gmlTicker = setInterval(() => gmlTick(false), 1000); }
function gmlTick(primeiro) {
  if (typeof currentPage === 'undefined' || currentPage !== 'game' || !db.gml) return;
  const now = document.getElementById('gmlNow');
  if (now) now.textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const r = db.gml.running;
  const hoje = gmlD();
  const estado = r ? (r.k === 'm' ? gmlStM(r.d, db.gml.rotina.find(x => x.id === r.id) || {}) + gmlMoedasGanhas(r.d).length : gmlStC(r.d, db.gml.clientes.find(x => x.id === r.id) || {})) : '';
  if (primeiro) { gmlUltimoEstado = estado + '|' + hoje; return; }
  if (!r) return;
  const key = r.k + ':' + r.id;
  const secs = r.k === 'm' ? gmlSecsM(r.d, r.id) : gmlSecsC(r.d, r.id);
  document.querySelectorAll(`[data-gml-clock="${key}"]`).forEach(clk => { clk.textContent = gmlFmt(secs); });
  const bar = document.querySelector(`[data-gml-bar="${key}"]`);
  const item = r.k === 'm' ? db.gml.rotina.find(x => x.id === r.id) : db.gml.clientes.find(x => x.id === r.id);
  if (bar && item) { const meta = r.k === 'm' ? gmlMeta(item) : (+item.meta || 30); bar.style.width = Math.min(100, Math.floor(secs / 60) / (meta || 1) * 100) + '%'; }
  const novo = estado + '|' + hoje;
  if (novo !== gmlUltimoEstado) {
    const antes = gmlUltimoEstado;
    gmlUltimoEstado = novo;
    if (antes && item) {
      if (estado.toString().startsWith('feita') && !antes.startsWith('feita')) { gmlToast('🎉', `<b>${gmlEsc(r.k === 'm' ? gmlNomeM(item) : item.nome)}</b>: meta batida!`); gmlNotify('Meta batida! 🔥', r.k === 'm' ? gmlNomeM(item) : item.nome); }
      else if (r.k === 'm') gmlToast('🪙', `+1 moeda de <b>${(GML_AREAS[item.area] || GML_AREAS.rotina).n}</b>`);
    }
    const modalAberto = document.getElementById('modalOverlay')?.classList.contains('open');
    if (!modalAberto || gmlListaAberta()) renderGame();
  }
}

// ---------------- ações ----------------
function gmlSalvar() { saveData(); renderGame(); gmlGcalAgendar(); }

function gmlTimer(k, id) {
  const r = db.gml.running, hoje = gmlD();
  if (r && r.k === k && r.id === id && r.d === hoje) { gmlPararTimer(); gmlToast('⏸', 'Timer pausado.'); }
  else {
    if (r) { gmlPararTimer(); gmlToast('⏸', 'Pausei o timer anterior.'); }
    db.gml.running = { k, id, d: hoje, desde: Date.now() };
  }
  gmlSalvar();
}

function gmlCheck(id) {
  const hoje = gmlD();
  const r = db.gml.rotina.find(x => x.id === id);
  const rec = gmlRecM(hoje, id, true);
  const st = gmlStM(hoje, r);
  if (st === 'feita') rec.st = 'pendente';
  else { rec.st = 'feita'; gmlToast('✅', `<b>+${db.gml.config.xp_check} XP</b> · ${gmlEsc(r.nome)}`); }
  gmlComemorar(hoje);
  gmlSalvar();
}

function gmlTarefaFeita(id) {
  const t = db.gml.tarefas.find(x => x.id === id); if (!t) return;
  const hoje = gmlD();
  if (t.data > hoje && t.st !== 'feita' && !gmlPerfeito(hoje)) { gmlToast('🔒', 'Pra adiantar outro dia, feche primeiro <b>todas</b> as missões de hoje.'); return; }
  if (t.st === 'feita') { t.st = 'pendente'; delete t.feita_em; }
  else { t.st = 'feita'; t.feita_em = new Date().toISOString(); gmlToast('✅', `<b>+${db.gml.config.xp_tarefa} XP</b> · ${gmlEsc(t.titulo)}`); }
  gmlComemorar(hoje);
  gmlSalvar();
}

function gmlComemorar(hoje) {
  if (gmlPerfeito(hoje)) { gmlToast('🦖', `DIA PERFEITO! <b>+${db.gml.config.bonus_dia} XP</b>`); gmlNotify('Dia perfeito 🦖', 'Todas as missões de hoje fechadas.'); }
}

function gmlUsarMoeda(coinId, missaoId) {
  const hoje = gmlD();
  const c = gmlCarteira(hoje).find(x => x.id === coinId);
  if (!c) return;
  if (c.nova) { gmlToast('⏳', 'Moeda ganha hoje só paga a partir de amanhã.'); return; }
  const r = missaoId ? db.gml.rotina.find(x => x.id === missaoId) : gmlRotinaDoDia(hoje).find(x => x.area === c.area && !gmlFechado(gmlStM(hoje, x)));
  if (!r || r.area !== c.area) { gmlToast('🤔', `Não tem missão de ${(GML_AREAS[c.area] || GML_AREAS.rotina).n} aberta hoje pra pagar.`); return; }
  if (db.gml.running && db.gml.running.k === 'm' && db.gml.running.id === r.id) gmlPararTimer();
  gmlRecM(hoje, r.id, true).st = 'folga';
  db.gml.moedas_usadas.push({ id: c.id, area: c.area, usada_em: hoje, missao: r.id });
  if (missaoId) gmlFecharMenu(); else closeModal();
  gmlToast('🪙', `Folga paga: <b>${gmlEsc(gmlNomeM(r))}</b> fica coberta hoje e a ofensiva continua.`);
  gmlComemorar(hoje);
  gmlSalvar();
}

function gmlMenu(k, id, daLista) {
  gmlDaLista = !!daLista;
  const hoje = gmlD();
  let nome, st, extra = '';
  if (k === 'm') {
    const r = db.gml.rotina.find(x => x.id === id); nome = gmlNomeM(r); st = gmlStM(hoje, r);
    if (r.tipo === 'timer') extra += `<button class="g-opt" onclick="gmlLancarTempo('m','${id}')">⏱️ Lançar minutos<small>Esqueceu o timer? Soma o tempo feito</small></button>`;
    const moeda = gmlCarteira(hoje).find(c => c.area === r.area && !c.nova);
    if (!gmlFechado(st)) extra += `<button class="g-opt" ${moeda ? `onclick="gmlUsarMoeda('${moeda ? moeda.id : ''}','${id}')"` : 'disabled'}>🪙 Pagar com moeda de folga<small>${moeda ? 'Usa a moeda que vence primeiro (' + gmlBR(moeda.vence) + ')' : 'Sem moeda de ' + (GML_AREAS[r.area] || GML_AREAS.rotina).n + ' guardada'}</small></button>`;
  } else if (k === 'c') {
    const c = db.gml.clientes.find(x => x.id === id); nome = c.nome; st = gmlStC(hoje, c);
    extra += `<button class="g-opt" onclick="gmlLancarTempo('c','${id}')">⏱️ Lançar minutos<small>Esqueceu o timer? Soma o tempo feito</small></button>`;
  } else {
    const t = db.gml.tarefas.find(x => x.id === id); nome = t.titulo; st = t.st || 'pendente';
    extra += `<button class="g-opt" onclick="gmlEditarTarefa('${id}')">✏️ Editar<small>Título, tipo e observação</small></button>`;
    extra += `<button class="g-opt" onclick="gmlExcluirTarefa('${id}')">🗑️ Excluir card<small>Some do kanban</small></button>`;
  }
  const reabrir = (st === 'cancelada' || st === 'adiada' || st === 'folga') ? `<button class="g-opt" onclick="gmlReabrir('${k}','${id}')">↩️ Reabrir<small>Volta a ficar pendente</small></button>` : '';
  openModal(nome, `<div class="gml-modal">
    <p>Não deu pra cumprir? Cancelada ou adiada com motivo <b>não quebra a ofensiva</b>.</p>
    <div class="form-group"><label class="form-label">Motivo</label><input class="form-control" id="gmlMotivo" placeholder="Ex.: imprevisto, depende do cliente..."></div>
    <button class="g-opt" onclick="gmlFora('${k}','${id}','cancelada')">❌ Cancelar<small>Imprevisto: não vai mais acontecer</small></button>
    <button class="g-opt" onclick="gmlFora('${k}','${id}','adiada')">⏳ Adiar · depende de terceiros<small>Fica em espera até a outra pessoa responder</small></button>
    <div class="g-opt g-opt-row">📅 Remarcar pra <input type="date" class="form-control" id="gmlRemarcar" value="${gmlAdd(k === 't' ? (db.gml.tarefas.find(x => x.id === id) || {}).data || hoje : hoje, 1)}"><button class="btn btn-primary btn-sm" onclick="gmlRemarcar('${k}','${id}')">Remarcar</button></div>
    ${extra}${reabrir}</div>`);
}

function gmlMotivo(padrao) { const v = (document.getElementById('gmlMotivo') || {}).value; return (v || '').trim() || padrao; }

function gmlFora(k, id, st) {
  const hoje = gmlD();
  const motivo = gmlMotivo(st === 'cancelada' ? 'Imprevisto' : 'Depende de terceiros');
  if (k === 'm') { const rec = gmlRecM(hoje, id, true); rec.st = st; rec.motivo = motivo; if (db.gml.running && db.gml.running.id === id) gmlPararTimer(); }
  else if (k === 'c') { const dia = gmlDia(hoje, true); dia.cst[id] = st; if (db.gml.running && db.gml.running.id === id) gmlPararTimer(); }
  else { const t = db.gml.tarefas.find(x => x.id === id); t.st = st; t.motivo = motivo; }
  gmlFecharMenu();
  gmlToast(st === 'cancelada' ? '❌' : '⏳', `Marcada como ${st} · ${gmlEsc(motivo)}`);
  gmlSalvar();
}

function gmlReabrir(k, id) {
  const hoje = gmlD();
  if (k === 'm') { const rec = gmlRecM(hoje, id, true); delete rec.st; delete rec.motivo; db.gml.moedas_usadas = db.gml.moedas_usadas.filter(u => !(u.usada_em === hoje && u.missao === id)); }
  else if (k === 'c') { const dia = gmlDia(hoje, true); delete dia.cst[id]; }
  else { const t = db.gml.tarefas.find(x => x.id === id); t.st = 'pendente'; delete t.motivo; }
  gmlFecharMenu(); gmlSalvar();
}

function gmlRemarcar(k, id) {
  const para = (document.getElementById('gmlRemarcar') || {}).value;
  if (!para) return;
  const hoje = gmlD();
  if (k === 't') { const t = db.gml.tarefas.find(x => x.id === id); t.data = para; t.st = 'pendente'; delete t.motivo; }
  else {
    const nome = k === 'm' ? gmlNomeM(db.gml.rotina.find(x => x.id === id)) : db.gml.clientes.find(x => x.id === id).nome;
    if (k === 'm') { const rec = gmlRecM(hoje, id, true); rec.st = 'adiada'; rec.motivo = 'Remarcada p/ ' + gmlBR(para); }
    else gmlDia(hoje, true).cst[id] = 'adiada';
    if (db.gml.running && db.gml.running.id === id) gmlPararTimer();
    db.gml.tarefas.push({ id: gmlId(), data: para, titulo: nome, tipo: k === 'c' ? 'cliente' : 'rotina', cliente: k === 'c' ? id : undefined, st: 'pendente', origem: 'remarcada', criado_em: new Date().toISOString() });
  }
  gmlFecharMenu(); gmlToast('📅', 'Remarcada pra ' + gmlBR(para)); gmlSalvar();
}

function gmlLancarTempo(k, id) {
  openModal('Lançar minutos', `<div class="gml-modal"><p>Quantos minutos você fez hoje sem o timer?</p>
    <div class="form-group"><input class="form-control" id="gmlMin" type="number" min="1" placeholder="30"></div>
    <button class="btn btn-primary" onclick="gmlSalvarTempo('${k}','${id}')">Somar</button></div>`);
  setTimeout(() => document.getElementById('gmlMin')?.focus(), 30);
}
function gmlSalvarTempo(k, id) {
  const m = parseInt((document.getElementById('gmlMin') || {}).value, 10);
  if (!m) return;
  const hoje = gmlD();
  if (k === 'm') { const rec = gmlRecM(hoje, id, true); rec.seg = (rec.seg || 0) + m * 60; }
  else { const dia = gmlDia(hoje, true); dia.c[id] = (dia.c[id] || 0) + m * 60; }
  gmlFecharMenu(); gmlToast('⏱️', `+${m} min lançados.`); gmlComemorar(hoje); gmlSalvar();
}

function gmlOpcoesTipo(sel) { return Object.entries(GML_TIPOS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v.n}</option>`).join(''); }
function gmlOpcoesCliente(sel) { return '<option value="">—</option>' + db.gml.clientes.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${gmlEsc(c.nome)}</option>`).join(''); }

function gmlNovaTarefa(d, id) {
  const t = id ? db.gml.tarefas.find(x => x.id === id) : { data: d, titulo: '', tipo: 'pessoal', obs: '' };
  openModal(id ? 'Editar missão' : 'Nova missão · ' + GML_DOW[gmlDow(d)] + ' ' + gmlBR(d), `<div class="gml-modal">
    <div class="form-group"><label class="form-label">Missão</label><input class="form-control" id="gmlTt" value="${gmlEsc(t.titulo)}" placeholder="Ex.: Roteiro dos reels do Beto"></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Tipo</label><select class="form-control" id="gmlTk">${gmlOpcoesTipo(t.tipo)}</select></div>
    <div class="form-group"><label class="form-label">Cliente</label><select class="form-control" id="gmlTc">${gmlOpcoesCliente(t.cliente)}</select></div>
    <div class="form-group"><label class="form-label">Dia</label><input type="date" class="form-control" id="gmlTd" value="${t.data}"></div>
    <div class="form-group"><label class="form-label">Hora <small>(opcional)</small></label><input type="time" class="form-control" id="gmlTh" value="${gmlEsc(t.hora || '')}"></div></div>
    <div class="form-group"><label class="form-label">Observação</label><input class="form-control" id="gmlTo" value="${gmlEsc(t.obs || '')}"></div>
    <button class="btn btn-primary" onclick="gmlSalvarTarefa('${id || ''}')">${id ? 'Salvar' : 'Adicionar'}</button></div>`);
  setTimeout(() => document.getElementById('gmlTt')?.focus(), 30);
}
function gmlEditarTarefa(id) { gmlNovaTarefa(null, id); }
function gmlSalvarTarefa(id) {
  const titulo = document.getElementById('gmlTt').value.trim();
  if (!titulo) return;
  const dados = { titulo, tipo: document.getElementById('gmlTk').value, cliente: document.getElementById('gmlTc').value || null, data: document.getElementById('gmlTd').value || gmlD(), hora: document.getElementById('gmlTh').value || '', obs: document.getElementById('gmlTo').value.trim() };
  if (dados.cliente && dados.tipo === 'pessoal') dados.tipo = 'cliente';
  if (id) Object.assign(db.gml.tarefas.find(x => x.id === id), dados);
  else db.gml.tarefas.push(Object.assign({ id: gmlId(), st: 'pendente', origem: 'app', criado_em: new Date().toISOString() }, dados));
  closeModal(); gmlSalvar();
}
function gmlExcluirTarefa(id) {
  if (!confirm('Excluir este card?')) return;
  db.gml.tarefas = db.gml.tarefas.filter(x => x.id !== id);
  closeModal(); gmlSalvar();
}
function gmlSemana(n) { gmlSemanaOffset = n === 0 ? 0 : gmlSemanaOffset + n; renderGame(); }

// Download mental colado: "seg: tarefa", "12/12 tarefa", ou um dia sozinho na linha e as tarefas embaixo.
function gmlParseDownload(texto, hoje) {
  const seg = gmlSegunda(hoje);
  // dia da semana que já passou = o da semana que vem (no domingo, "seg" é amanhã)
  const proxDia = v => { const d = gmlAdd(seg, v); return d < hoje ? gmlAdd(d, 7) : d; };
  const mapa = { seg: 0, segunda: 0, ter: 1, terca: 1, 'terça': 1, qua: 2, quarta: 2, qui: 3, quinta: 3, sex: 4, sexta: 4, sab: 5, 'sáb': 5, sabado: 5, 'sábado': 5, dom: 6, domingo: 6, hoje: -1, amanha: -2, 'amanhã': -2 };
  const out = [];
  let atual = hoje;
  texto.split(/\r?\n/).forEach(l => {
    const s = l.trim().replace(/^[-*•]+\s*/, '').replace(/^\d+[.)]\s+/, '').trim();
    if (!s) return;
    const m = s.match(/^([a-zà-ú]+|\d{1,2}\/\d{1,2})(?:-feira)?\s*[:\-–]?\s*(.*)$/i);
    let dia = null, resto = s;
    if (m) {
      const tok = m[1].toLowerCase();
      if (/^\d/.test(tok)) { const [dd, mm] = tok.split('/').map(Number); let y = +hoje.slice(0, 4); if (mm < +hoje.slice(5, 7) - 6) y++; dia = y + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0'); resto = m[2]; }
      else if (mapa[tok] !== undefined) { const v = mapa[tok]; dia = v === -1 ? hoje : v === -2 ? gmlAdd(hoje, 1) : proxDia(v); resto = m[2]; }
    }
    if (dia) atual = dia;
    resto = resto.trim();
    if (!resto) return;
    let cliente = null;
    db.gml.clientes.forEach(c => { if (resto.toLowerCase().includes(c.nome.toLowerCase().split(' ')[0])) cliente = c.id; });
    const conta = /\b(pagar|conta|fatura|boleto)\b/i.test(resto);
    out.push({ data: atual, titulo: resto, tipo: conta ? 'conta' : cliente ? 'cliente' : /\b(show|dj|set)\b/i.test(resto) ? 'dj' : 'pessoal', cliente });
  });
  return out;
}
function gmlImportar() {
  openModal('🧠 Download mental', `<div class="gml-modal">
    <p>Cole o download mental. Um dia por linha (<b>seg: tarefa</b>, <b>12/12 tarefa</b>) ou o dia sozinho e as tarefas embaixo. Sem dia = hoje. Dia da semana que já passou vai pra semana que vem.</p>
    <textarea class="form-control" id="gmlDm" rows="9" placeholder="seg\nReunião com o Rique\nPagar internet\nter: roteiro dos reels do Beto\nsex: gravação freela"></textarea>
    <div id="gmlDmPrev" class="g-prev"></div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-outline" onclick="gmlPrevDownload()">Ver prévia</button><button class="btn btn-primary" onclick="gmlSalvarDownload()">Criar cards</button></div>
    <div class="g-hint">Também dá pra fazer pelo Claude Code com o comando /download-mental: ele organiza e cria os cards aqui.</div></div>`, true);
}
function gmlPrevDownload() {
  const its = gmlParseDownload(document.getElementById('gmlDm').value, gmlD());
  document.getElementById('gmlDmPrev').innerHTML = its.length ? its.map(i => `<div>${GML_DOW[gmlDow(i.data)]} ${gmlBR(i.data)} · <b>${gmlEsc(i.titulo)}</b> <span class="g-tag ${(GML_TIPOS[i.tipo] || {}).k}">${i.cliente ? gmlEsc(db.gml.clientes.find(c => c.id === i.cliente).nome) : GML_TIPOS[i.tipo].n}</span></div>`).join('') : '<div>Nada reconhecido.</div>';
}
function gmlSalvarDownload() {
  const its = gmlParseDownload(document.getElementById('gmlDm').value, gmlD());
  if (!its.length) return;
  const agora = new Date().toISOString();
  its.forEach(i => db.gml.tarefas.push({ id: gmlId(), data: i.data, titulo: i.titulo, tipo: i.tipo, cliente: i.cliente || null, st: 'pendente', origem: 'download-mental', criado_em: agora }));
  closeModal(); gmlToast('🧠', `${its.length} cards criados.`); gmlSalvar();
}

// Freela vai pra Valores a Receber (cliente freelance); show vai pra Shows DJ. Os dois viram card no kanban.
function gmlFreela() {
  openModal('Freela / show', `<div class="gml-modal"><p>Trabalho por fora. Entra no kanban e em Valores a Receber.</p>
    <div class="form-row"><div class="form-group"><label class="form-label">Tipo</label><select class="form-control" id="gmlFt"><option value="freela">🎬 Freela</option><option value="dj">🎧 Show DJ</option></select></div>
    <div class="form-group"><label class="form-label">Dia</label><input type="date" class="form-control" id="gmlFd" value="${gmlD()}"></div></div>
    <div class="form-group"><label class="form-label">O que é</label><input class="form-control" id="gmlFn" placeholder="Ex.: Gravação de evento · Show no sábado"></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Para quem</label><input class="form-control" id="gmlFc" placeholder="Contratante / cliente"></div>
    <div class="form-group"><label class="form-label">Valor (R$)</label><input class="form-control" id="gmlFv" inputmode="decimal" placeholder="0,00"></div></div>
    <button class="btn btn-primary" onclick="gmlSalvarFreela()">Adicionar</button></div>`);
}
function gmlSalvarFreela() {
  const tipo = document.getElementById('gmlFt').value;
  const nome = document.getElementById('gmlFn').value.trim();
  const quem = document.getElementById('gmlFc').value.trim();
  const data = document.getElementById('gmlFd').value || gmlD();
  const valor = typeof valorNum === 'function' ? valorNum('gmlFv') : parseFloat(document.getElementById('gmlFv').value.replace(',', '.')) || 0;
  if (!nome || !quem) return alert('Preencha o que é e para quem.');
  let ref;
  if (tipo === 'dj') {
    ref = uid();
    db.shows_dj = db.shows_dj || [];
    db.shows_dj.push({ id: ref, evento: nome, contratante: quem, endereco: '', data, hora: '', valor, obs: 'criado no Game My Life', status: 'pendente', pagamentos: [], criado_em: new Date().toISOString() });
  } else {
    ref = uid();
    db.clientes.push({ id: ref, nome: quem, categoria: 'FREELANCE', valor_mensal: valor, tipo_cobranca: 'freelance', dia_pagamento: null, prazo_freelance: data, contato: '', inicio: '', descricao: nome,
      servicos: [], pagamentos: [], vales: [], extras_mensais: [], parcelas_freela: [], freelance_pago: false });
  }
  db.gml.tarefas.push({ id: gmlId(), data, titulo: nome + ' · ' + quem, tipo, valor, ref, st: 'pendente', origem: 'app', criado_em: new Date().toISOString() });
  closeModal(); gmlToast('💰', 'No kanban e em Valores a Receber.'); gmlSalvar();
}

function gmlTreino(id) {
  const rec = gmlRecM(gmlD(), id) || {};
  const rows = ((rec.treino && rec.treino.length) ? rec.treino : [{ n: '', s: '', r: '', kg: '' }]).map(gmlExRow).join('');
  openModal('Treino de hoje', `<div class="gml-modal"><p>Exercício · séries · reps · carga.</p>
    <div class="g-exrow g-mono g-exh"><span>EXERCÍCIO</span><span>SÉR.</span><span>REPS</span><span>KG</span><span></span></div>
    <div id="gmlEx">${rows}</div><button class="g-kadd" onclick="document.getElementById('gmlEx').insertAdjacentHTML('beforeend',gmlExRow({n:'',s:'',r:'',kg:''}))">+ exercício</button>
    <div style="margin-top:10px"><button class="btn btn-primary" onclick="gmlSalvarTreino('${id}')">Salvar treino</button></div></div>`);
}
function gmlExRow(e) { return `<div class="g-exrow"><input class="form-control" value="${gmlEsc(e.n)}" placeholder="Supino reto"><input class="form-control" value="${gmlEsc(e.s)}" placeholder="4"><input class="form-control" value="${gmlEsc(e.r)}" placeholder="10"><input class="form-control" value="${gmlEsc(e.kg)}" placeholder="40"><button class="g-mini" onclick="this.parentNode.remove()">✕</button></div>`; }
function gmlSalvarTreino(id) {
  const rec = gmlRecM(gmlD(), id, true);
  rec.treino = [...document.querySelectorAll('#gmlEx .g-exrow')].map(r => { const v = [...r.querySelectorAll('input')].map(i => i.value.trim()); return { n: v[0], s: v[1], r: v[2], kg: v[3] }; }).filter(e => e.n);
  closeModal(); gmlToast('🏋️', `${rec.treino.length} exercício(s) salvos.`); gmlSalvar();
}

function gmlConcluirLivro() {
  const l = gmlLivroAtivo(); if (!l) return;
  const hoje = gmlD();
  l.fim = hoje;
  const dia = gmlDia(hoje, true);
  dia.bonus = (dia.bonus || 0) + db.gml.config.bonus_livro;
  gmlToast('📚', `<b>${gmlEsc(l.titulo)}</b> concluído! +${db.gml.config.bonus_livro} XP. Cadastre o próximo em ⚙️.`);
  gmlSalvar();
}

function gmlSaude(campo, valor) {
  const s = db.gml.saude;
  s[campo] = valor.trim();
  if (campo === 'peso' && s.peso) {
    s.pesos = (s.pesos || []).filter(p => p.data !== gmlD());
    s.pesos.push({ data: gmlD(), kg: s.peso });
    s.pesos = s.pesos.slice(-60);
  }
  gmlSalvar();
}

// ---------------- ajustes ----------------
function gmlAjustes() {
  const g = db.gml, C = g.config;
  const diasBox = (pref, i, dias) => [1, 2, 3, 4, 5, 6, 0].map(w => `<label class="g-dia"><input type="checkbox" data-${pref}-dia="${i}" value="${w}" ${(dias || []).includes(w) ? 'checked' : ''}>${GML_DOW[w][0]}</label>`).join('');
  const areaSel = (v) => Object.keys(GML_AREAS).filter(a => a !== 'trabalho').map(a => `<option value="${a}" ${a === v ? 'selected' : ''}>${GML_AREAS[a].n}</option>`).join('');
  const rot = g.rotina.map((r, i) => `<div class="g-aj" data-rot="${i}">
      <input class="form-control g-w40" value="${gmlEsc(r.emoji)}" data-f="emoji"><input class="form-control" value="${gmlEsc(r.nome)}" data-f="nome">
      <select class="form-control" data-f="area">${areaSel(r.area)}</select>
      <select class="form-control" data-f="periodo">${Object.entries(GML_PERIODOS).map(([k, v]) => `<option value="${k}" ${k === r.periodo ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select class="form-control" data-f="tipo"><option value="check" ${r.tipo !== 'timer' ? 'selected' : ''}>✓ check</option><option value="timer" ${r.tipo === 'timer' ? 'selected' : ''}>⏱ timer</option></select>
      <input class="form-control g-w60" type="number" value="${gmlEsc(r.meta || '')}" placeholder="min" data-f="meta">
      <span class="g-dias">${diasBox('r', i, r.dias)}</span><button class="g-mini" onclick="this.parentNode.remove()">✕</button></div>`).join('');
  const cls = g.clientes.map((c, i) => `<div class="g-aj" data-cli="${i}">
      <input class="form-control" value="${gmlEsc(c.nome)}" data-f="nome"><input class="form-control g-w60" type="color" value="${gmlEsc(c.cor || '#968B84')}" data-f="cor">
      <input class="form-control g-w60" type="number" value="${gmlEsc(c.meta || 30)}" data-f="meta">
      <span class="g-dias">${diasBox('c', i, c.dias)}</span><button class="g-mini" onclick="this.parentNode.remove()">✕</button></div>`).join('');
  const l = gmlLivroAtivo() || { titulo: '', meta_min: 30, dias: 7 };
  openModal('⚙️ Ajustes do Game My Life', `<div class="gml-modal">
    <div class="g-ajt">Missões diárias <small>emoji · nome · área · período · tipo · meta (min) · dias</small></div>
    <div id="gmlAjRot">${rot}</div><button class="g-kadd" onclick="gmlAjNovaRot()">+ missão diária</button>
    <div class="g-ajt">Clientes mensais <small>nome · cor · meta (min/dia) · dias</small></div>
    <div id="gmlAjCli">${cls}</div><button class="g-kadd" onclick="gmlAjNovoCli()">+ cliente</button>
    <div class="g-ajt">Livro atual</div>
    <div class="form-row"><div class="form-group"><label class="form-label">Título</label><input class="form-control" id="gmlLt" value="${gmlEsc(l.titulo)}"></div>
      <div class="form-group"><label class="form-label">Min por dia</label><input class="form-control" type="number" id="gmlLm" value="${gmlEsc(l.meta_min)}"></div>
      <div class="form-group"><label class="form-label">Ofensiva (dias)</label><input class="form-control" type="number" id="gmlLd" value="${gmlEsc(l.dias)}"></div></div>
    <div class="g-ajt">Regras</div>
    <div class="form-row"><div class="form-group"><label class="form-label">Acordar até</label><input class="form-control" type="time" id="gmlCa" value="${gmlEsc(C.hora_acordar)}"></div>
      <div class="form-group"><label class="form-label">Moeda vale (dias)</label><input class="form-control" type="number" id="gmlCm" value="${gmlEsc(C.moeda_dias)}"></div>
      <div class="form-group"><label class="form-label">Meta de XP no dia</label><input class="form-control" type="number" id="gmlCx" value="${gmlEsc(C.xp_meta_dia)}"></div>
      <div class="form-group"><label class="form-label">Meta do índice</label><input class="form-control" type="number" id="gmlCi" value="${gmlEsc(C.meta_indice)}"></div></div>
    <div class="g-ajt">📅 Google Agenda <small>cards e contas viram eventos com alerta · seus compromissos aparecem no kanban</small></div>
    <div class="form-row"><div class="form-group" style="flex:3"><label class="form-label">Endereço do Apps Script (termina em /exec)</label><input class="form-control" id="gmlGu" value="${gmlEsc(C.gcal_url)}" placeholder="https://script.google.com/macros/s/.../exec"></div>
      <div class="form-group" style="flex:2"><label class="form-label">Chave</label><input class="form-control" id="gmlGk" value="${gmlEsc(C.gcal_chave)}" placeholder="a mesma do script"></div></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Hora padrão (card sem hora)</label><input class="form-control" type="time" id="gmlGh" value="${gmlEsc(C.gcal_hora)}"></div>
      <div class="form-group"><label class="form-label">Alerta (min antes)</label><input class="form-control" type="number" id="gmlGa" value="${gmlEsc(C.gcal_alerta)}"></div>
      <div class="form-group"><label class="form-label">&nbsp;</label><button class="btn btn-outline" onclick="gmlGcalTestar()">Testar conexão</button></div></div>
    <div class="g-hint" id="gmlGst">${gmlGcalStatus()}</div>
    <button class="btn btn-primary" onclick="gmlSalvarAjustes()">Salvar ajustes</button></div>`, true);
}
function gmlAjNovaRot() {
  const box = document.getElementById('gmlAjRot');
  const i = 'n' + gmlId();
  box.insertAdjacentHTML('beforeend', `<div class="g-aj" data-rot="${i}"><input class="form-control g-w40" value="⭐" data-f="emoji"><input class="form-control" placeholder="Nova missão" data-f="nome">
    <select class="form-control" data-f="area">${Object.keys(GML_AREAS).filter(a => a !== 'trabalho').map(a => `<option value="${a}">${GML_AREAS[a].n}</option>`).join('')}</select>
    <select class="form-control" data-f="periodo">${Object.entries(GML_PERIODOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <select class="form-control" data-f="tipo"><option value="check">✓ check</option><option value="timer">⏱ timer</option></select>
    <input class="form-control g-w60" type="number" placeholder="min" data-f="meta">
    <span class="g-dias">${[1, 2, 3, 4, 5, 6, 0].map(w => `<label class="g-dia"><input type="checkbox" data-r-dia="${i}" value="${w}" checked>${GML_DOW[w][0]}</label>`).join('')}</span><button class="g-mini" onclick="this.parentNode.remove()">✕</button></div>`);
}
function gmlAjNovoCli() {
  const box = document.getElementById('gmlAjCli');
  const i = 'n' + gmlId();
  box.insertAdjacentHTML('beforeend', `<div class="g-aj" data-cli="${i}"><input class="form-control" placeholder="Cliente" data-f="nome"><input class="form-control g-w60" type="color" value="#968B84" data-f="cor"><input class="form-control g-w60" type="number" value="30" data-f="meta">
    <span class="g-dias">${[1, 2, 3, 4, 5, 6, 0].map(w => `<label class="g-dia"><input type="checkbox" data-c-dia="${i}" value="${w}" ${w >= 1 && w <= 5 ? 'checked' : ''}>${GML_DOW[w][0]}</label>`).join('')}</span><button class="g-mini" onclick="this.parentNode.remove()">✕</button></div>`);
}
function gmlSlug(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || gmlId(); }
function gmlSalvarAjustes() {
  const g = db.gml;
  const f = (row, n) => row.querySelector(`[data-f="${n}"]`).value.trim();
  const novaRot = [...document.querySelectorAll('#gmlAjRot .g-aj')].map(row => {
    const i = row.dataset.rot;
    const antigo = /^\d+$/.test(i) ? g.rotina[+i] : null;
    const nome = f(row, 'nome'); if (!nome) return null;
    const ids = new Set(g.rotina.map(r => r.id));
    let id = antigo ? antigo.id : gmlSlug(nome); if (!antigo && ids.has(id)) id += '-' + gmlId().slice(0, 3);
    const tipo = f(row, 'tipo');
    return Object.assign({}, antigo || {}, { id, nome, emoji: f(row, 'emoji'), area: f(row, 'area'), periodo: f(row, 'periodo'), tipo, meta: tipo === 'timer' ? (parseInt(f(row, 'meta'), 10) || 30) : null,
      dias: [...row.querySelectorAll(`[data-r-dia="${i}"]:checked`)].map(x => +x.value) });
  }).filter(Boolean);
  const novosCli = [...document.querySelectorAll('#gmlAjCli .g-aj')].map(row => {
    const i = row.dataset.cli;
    const antigo = /^\d+$/.test(i) ? g.clientes[+i] : null;
    const nome = f(row, 'nome'); if (!nome) return null;
    let id = antigo ? antigo.id : gmlSlug(nome); if (!antigo && g.clientes.some(c => c.id === id)) id += '-' + gmlId().slice(0, 3);
    return Object.assign({}, antigo || {}, { id, nome, cor: f(row, 'cor'), meta: parseInt(f(row, 'meta'), 10) || 30, dias: [...row.querySelectorAll(`[data-c-dia="${i}"]:checked`)].map(x => +x.value) });
  }).filter(Boolean);
  g.rotina = novaRot;
  g.clientes = novosCli;
  const lt = document.getElementById('gmlLt').value.trim();
  const ativo = gmlLivroAtivo();
  if (lt) {
    const dados = { titulo: lt, meta_min: parseInt(document.getElementById('gmlLm').value, 10) || 30, dias: parseInt(document.getElementById('gmlLd').value, 10) || 7 };
    if (ativo && ativo.titulo === lt) Object.assign(ativo, dados);
    else { if (ativo) ativo.fim = ativo.fim || gmlD(); g.livros.push(Object.assign({ id: gmlId(), inicio: gmlD(), fim: null }, dados)); }
  }
  const C = g.config;
  C.hora_acordar = document.getElementById('gmlCa').value || '07:00';
  C.moeda_dias = parseInt(document.getElementById('gmlCm').value, 10) || 7;
  C.xp_meta_dia = parseInt(document.getElementById('gmlCx').value, 10) || 150;
  C.meta_indice = parseInt(document.getElementById('gmlCi').value, 10) || 70;
  const gUrlAntes = C.gcal_url + '|' + C.gcal_chave;
  C.gcal_url = document.getElementById('gmlGu').value.trim();
  C.gcal_chave = document.getElementById('gmlGk').value.trim();
  C.gcal_hora = document.getElementById('gmlGh').value || '09:00';
  const ga = parseInt(document.getElementById('gmlGa').value, 10); C.gcal_alerta = isNaN(ga) ? 30 : Math.max(0, ga);
  if (gUrlAntes !== C.gcal_url + '|' + C.gcal_chave) { gmlGcalUltimo = ''; try { localStorage.removeItem('gml_gcal_ultimo'); } catch (e) { /* ok */ } gmlGcalIniciar(); }
  if (db.gml.running && !(db.gml.running.k === 'm' ? g.rotina : g.clientes).some(x => x.id === db.gml.running.id)) gmlPararTimer();
  closeModal(); gmlToast('⚙️', 'Ajustes salvos.'); gmlSalvar();
}

// ---------------- Google Agenda ----------------
// Fala com um Google Apps Script na conta do Biel (código em google-agenda/Codigo.gs):
//   POST {acao:'sync'}  → cards e contas de hoje até +1 ano viram eventos na agenda "Game My Life" (com alerta)
//   GET  ?acao=eventos  → compromissos das outras agendas aparecem no kanban (não contam na ofensiva)
const GML_GCAL_DIAS = 60;    // leitura: compromissos da agenda que aparecem no kanban
const GML_GCAL_ENVIO = 365;  // envio: cards e todas as contas do próximo ano viram eventos
let gmlGcalEventos = {};      // 'AAAA-MM-DD' → [{ tipo:'agenda', titulo, hora, fim, agenda }]
let gmlGcalUltimo = (function () { try { return localStorage.getItem('gml_gcal_ultimo') || ''; } catch (e) { return ''; } })();
let gmlGcalTimer = null, gmlGcalLeitura = null, gmlGcalInfo = { lido: null, enviado: null, erro: null };

function gmlGcalOn() { const C = db.gml && db.gml.config; return !!(C && C.gcal_url && C.gcal_chave && gmlAtivo()); }
function gmlGcalStatus() {
  if (!gmlGcalOn()) return 'Ainda não ligado. Siga o passo a passo do README em google-agenda/ e cole aqui o endereço e a chave.';
  const i = gmlGcalInfo, h = x => x ? x.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';
  return (i.erro ? '⚠️ ' + gmlEsc(i.erro) + ' · ' : '✅ Ligado · ') + 'agenda lida às ' + h(i.lido) + ' · enviado às ' + h(i.enviado);
}
function gmlGcalIniciar() {
  if (!gmlGcalOn()) return;
  gmlGcalLer(); gmlGcalAgendar(1500);
  if (!gmlGcalLeitura) gmlGcalLeitura = setInterval(() => { gmlGcalLer(); gmlGcalAgendar(0); }, 15 * 60 * 1000);
}
// O que vai para a agenda: cards do kanban e contas do QG, de hoje até +1 ano (rotina diária fica de fora).
function gmlGcalItens() {
  const hoje = gmlD(), ate = gmlAdd(hoje, GML_GCAL_ENVIO), its = [];
  db.gml.tarefas.filter(t => t.data >= hoje && t.data <= ate).forEach(t => {
    let titulo = t.titulo;
    if (t.tipo === 'cliente' && t.cliente) { const c = db.gml.clientes.find(x => x.id === t.cliente); if (c && !titulo.toLowerCase().includes(c.nome.toLowerCase())) titulo = c.nome + ' · ' + titulo; }
    if (t.valor) titulo += ' · ' + gmlMoney(t.valor);
    its.push({ id: 't-' + t.id, titulo, data: t.data, hora: t.hora || '', obs: t.obs || '', st: t.st || 'pendente' });
  });
  for (let d = hoje; d <= ate; d = gmlAdd(d, 1)) gmlContas(d).forEach(c => its.push({ id: 'c-' + c.id + '-' + d, titulo: '💸 ' + c.titulo + (c.valor ? ' · ' + gmlMoney(c.valor) : ''), data: d, hora: '', obs: 'Conta do QG Finanças', st: c.st }));
  return { de: hoje, ate, itens: its };
}
function gmlGcalAgendar(espera) {
  if (!gmlGcalOn()) return;
  clearTimeout(gmlGcalTimer);
  gmlGcalTimer = setTimeout(gmlGcalEnviar, espera == null ? 4000 : espera);
}
async function gmlGcalEnviar() {
  if (!gmlGcalOn()) return;
  const C = db.gml.config, pac = gmlGcalItens();
  const corpo = { acao: 'sync', de: pac.de, ate: pac.ate, hora_padrao: C.gcal_hora || '09:00', alerta: +C.gcal_alerta || 0, itens: pac.itens };
  const assinatura = JSON.stringify(corpo);
  if (assinatura === gmlGcalUltimo) return; // nada mudou desde o último envio deste aparelho
  try {
    // text/plain = sem preflight de CORS; o Apps Script lê e.postData.contents
    const r = await fetch(C.gcal_url, { method: 'POST', body: JSON.stringify(Object.assign({ chave: C.gcal_chave }, corpo)) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.erro === 'chave' ? 'chave errada' : (j.erro || 'erro no script'));
    gmlGcalInfo.enviado = new Date(); gmlGcalInfo.erro = null;
    if (j.incompleto) { gmlGcalInfo.erro = 'Enviando para a agenda aos poucos… (' + (j.criados || 0) + ' novos nesta rodada)'; gmlGcalAtualizarStatus(); gmlGcalAgendar(20000); return; }
    gmlGcalUltimo = assinatura; try { localStorage.setItem('gml_gcal_ultimo', assinatura); } catch (e) { /* ok */ }
    gmlGcalInfo.enviado = new Date(); gmlGcalInfo.erro = null;
  } catch (e) { gmlGcalInfo.erro = 'Não consegui enviar para a agenda (' + (e.message || e) + ')'; }
  gmlGcalAtualizarStatus();
}
async function gmlGcalLer() {
  if (!gmlGcalOn()) return;
  const C = db.gml.config, hoje = gmlD();
  const u = C.gcal_url + (C.gcal_url.includes('?') ? '&' : '?') + 'acao=eventos&chave=' + encodeURIComponent(C.gcal_chave) + '&de=' + gmlAdd(hoje, -7) + '&ate=' + gmlAdd(hoje, GML_GCAL_DIAS);
  try {
    const j = await (await fetch(u)).json();
    if (!j.ok) throw new Error(j.erro === 'chave' ? 'chave errada' : (j.erro || 'erro no script'));
    const novo = {};
    (j.eventos || []).forEach(ev => { (novo[ev.data] = novo[ev.data] || []).push({ tipo: 'agenda', id: ev.id, titulo: ev.titulo, hora: ev.hora || '', fim: ev.fim || '', agenda: ev.agenda || 'Agenda', st: 'agenda' }); });
    const mudou = JSON.stringify(novo) !== JSON.stringify(gmlGcalEventos);
    gmlGcalEventos = novo; gmlGcalInfo.lido = new Date(); gmlGcalInfo.erro = null;
    const modalAberto = document.getElementById('modalOverlay')?.classList.contains('open');
    if (mudou && typeof currentPage !== 'undefined' && currentPage === 'game' && !modalAberto) renderGame();
  } catch (e) { gmlGcalInfo.erro = 'Não consegui ler a agenda (' + (e.message || e) + ')'; }
  gmlGcalAtualizarStatus();
}
function gmlGcalAtualizarStatus() { const el = document.getElementById('gmlGst'); if (el) el.innerHTML = gmlGcalStatus(); }
async function gmlGcalTestar() {
  const url = document.getElementById('gmlGu').value.trim(), chave = document.getElementById('gmlGk').value.trim(), el = document.getElementById('gmlGst');
  if (!url || !chave) { el.textContent = 'Preencha o endereço e a chave.'; return; }
  el.textContent = 'Testando…';
  try {
    const j = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'acao=ping&chave=' + encodeURIComponent(chave))).json();
    el.innerHTML = j.ok ? '✅ Conectado à agenda de <b>' + gmlEsc(j.conta || 'Google') + '</b>. Clique em Salvar ajustes.' : '⚠️ ' + (j.erro === 'chave' ? 'A chave não bate com a do script.' : gmlEsc(j.erro || 'erro'));
  } catch (e) { el.textContent = '⚠️ Não respondeu. Confira se a implantação está como "Qualquer pessoa" e se o endereço termina em /exec.'; }
}

// ---------------- avisos ----------------
function gmlToast(ic, html) {
  let box = document.getElementById('gmlToasts');
  if (!box) { box = document.createElement('div'); box.id = 'gmlToasts'; box.className = 'g-toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'g-toast';
  t.innerHTML = `<span style="font-size:20px">${ic}</span><span>${html}</span>`;
  box.appendChild(t);
  setTimeout(() => t.remove(), 3800);
}
function gmlNotify(t, b) { try { if ('Notification' in window && Notification.permission === 'granted') new Notification(t, { body: b, icon: 'assets/trec-dino.png' }); } catch (e) { /* sem suporte */ } }
async function gmlAtivarNotif() {
  if (!('Notification' in window)) { gmlToast('🙅', 'Este navegador não tem notificação.'); return; }
  const p = await Notification.requestPermission();
  if (p === 'granted') { localStorage.removeItem('gml-notif-' + gmlD()); gmlNotificarDia(gmlD(), gmlItens(gmlD())); gmlToast('🔔', 'Notificações ligadas neste aparelho.'); }
  else gmlToast('🔕', 'Permissão negada no navegador.');
}
// Uma vez por dia por aparelho: missões abertas e contas que vencem hoje.
function gmlNotificarDia(hoje, its) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const k = 'gml-notif-' + hoje;
  if (localStorage.getItem(k)) return;
  localStorage.setItem(k, '1');
  const abertas = its.filter(i => !gmlFechado(i.st)).length;
  const contas = its.filter(i => i.k === 'v' && i.st !== 'feita');
  gmlNotify('Missões do dia 🦖', `${abertas} missões abertas hoje.`);
  contas.forEach(c => gmlNotify('Pagar conta 💸', `${c.t.titulo} · ${gmlMoney(c.t.valor)} vence hoje`));
}

if (typeof module !== 'undefined') module.exports = { gmlDefault, gmlD, gmlAdd, gmlSegunda, gmlParseDownload };
