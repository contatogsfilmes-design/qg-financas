/**
 * QG Finanças · Game My Life ↔ Google Agenda
 * Cole este código em script.google.com (passo a passo no README.md desta pasta).
 *
 * - Cards do kanban e contas do QG viram eventos na agenda "Game My Life", com alerta.
 * - Os compromissos das suas outras agendas aparecem no kanban do QG.
 *
 * Troque a CHAVE abaixo pela mesma que você colar no QG (⚙️ Ajustes → Google Agenda).
 */
const CHAVE = 'TROQUE-POR-UMA-CHAVE-SECRETA';
const NOME_AGENDA = 'Game My Life';
const DURACAO_MIN = 30; // duração de cada evento criado pelo jogo
const MAX_POR_VEZ = 60; // o Google barra quem cria eventos demais de uma vez; o QG manda de novo até terminar

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.chave !== CHAVE) return saida({ ok: false, erro: 'chave' });
  if (p.acao === 'ping') return saida({ ok: true, conta: Session.getEffectiveUser().getEmail(), agenda: agendaDoJogo().getName() });
  if (p.acao === 'eventos') return saida({ ok: true, eventos: listarEventos(p.de, p.ate) });
  return saida({ ok: false, erro: 'acao' });
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return saida({ ok: false, erro: 'json' }); }
  if (b.chave !== CHAVE) return saida({ ok: false, erro: 'chave' });
  if (b.acao !== 'sync') return saida({ ok: false, erro: 'acao' });
  const lock = LockService.getScriptLock();
  lock.waitLock(25000); // PC e celular podem mandar ao mesmo tempo
  try { return saida(Object.assign({ ok: true }, sincronizar(b))); }
  finally { lock.releaseLock(); }
}

function saida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function tz() { return Session.getScriptTimeZone(); }
function fmt(d, f) { return Utilities.formatDate(d, tz(), f); }
function dia(s) { const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }

function agendaDoJogo() {
  const achadas = CalendarApp.getCalendarsByName(NOME_AGENDA);
  if (achadas.length) return achadas[0];
  const c = CalendarApp.createCalendar(NOME_AGENDA, { summary: 'Missões do Game My Life (QG Finanças). Não edite aqui: mude no QG.' });
  try { c.setColor('#F26A3B'); } catch (x) { /* cor é só enfeite */ }
  return c;
}

// Compromissos das outras agendas visíveis (a do jogo fica de fora).
function listarEventos(de, ate) {
  const ini = dia(de), fim = dia(ate); fim.setDate(fim.getDate() + 1);
  const idJogo = agendaDoJogo().getId();
  const out = [];
  CalendarApp.getAllCalendars().forEach(function (cal) {
    if (cal.getId() === idJogo || cal.isHidden() || !cal.isSelected()) return;
    cal.getEvents(ini, fim).forEach(function (ev) {
      const titulo = ev.getTitle() || '(sem título)';
      if (ev.isAllDayEvent()) {
        // evento de dia inteiro com vários dias: aparece em cada dia
        for (let d = new Date(ev.getAllDayStartDate()); d < ev.getAllDayEndDate(); d.setDate(d.getDate() + 1)) {
          if (d < ini || d >= fim) continue;
          out.push({ id: ev.getId() + '|' + fmt(d, 'yyyyMMdd'), titulo: titulo, data: fmt(d, 'yyyy-MM-dd'), hora: '', fim: '', agenda: cal.getName() });
        }
      } else {
        const s = ev.getStartTime();
        out.push({ id: ev.getId() + '|' + fmt(s, 'yyyyMMddHHmm'), titulo: titulo, data: fmt(s, 'yyyy-MM-dd'), hora: fmt(s, 'HH:mm'), fim: fmt(ev.getEndTime(), 'HH:mm'), agenda: cal.getName() });
      }
    });
  });
  return out;
}

// Deixa a agenda "Game My Life" igual ao que o QG mandou, de b.de até b.ate.
function sincronizar(b) {
  const cal = agendaDoJogo();
  const ini = dia(b.de), fim = dia(b.ate); fim.setDate(fim.getDate() + 1);
  const alerta = Math.max(0, Number(b.alerta) || 0);
  const existentes = {};
  cal.getEvents(ini, fim).forEach(function (ev) {
    const id = ev.getTag('gml_id');
    if (!id) return;                                   // evento criado à mão: não mexe
    if (existentes[id]) ev.deleteEvent(); else existentes[id] = ev; // duplicado: apaga
  });
  const vistos = {};
  let criados = 0, alterados = 0, apagados = 0, incompleto = false;
  (b.itens || []).forEach(function (it) {
    vistos[it.id] = true;
    let ev = existentes[it.id];
    if (criados + alterados >= MAX_POR_VEZ) { incompleto = true; return; } // o resto vai na próxima rodada
    if (it.st === 'cancelada' || it.st === 'adiada') { if (ev) { ev.deleteEvent(); apagados++; } return; }
    const feita = it.st === 'feita' || it.st === 'folga';
    const titulo = (feita ? '✅ ' : '') + it.titulo;
    const hm = String(it.hora || b.hora_padrao || '09:00').split(':').map(Number);
    const s = dia(it.data); s.setHours(hm[0], hm[1] || 0, 0, 0);
    const f = new Date(s.getTime() + DURACAO_MIN * 60000);
    const desc = (it.obs ? it.obs + '\n\n' : '') + 'Criado pelo Game My Life (QG Finanças). Para mudar, mude no QG.';
    const sig = [titulo, s.getTime(), desc, feita, alerta].join('|');
    if (ev && ev.getTag('gml_sig') === sig) return;   // já está igual
    if (ev) { ev.setTitle(titulo); ev.setTime(s, f); ev.setDescription(desc); alterados++; }
    else { ev = cal.createEvent(titulo, s, f, { description: desc }); ev.setTag('gml_id', it.id); criados++; Utilities.sleep(200); }
    ev.removeAllReminders();
    if (!feita) ev.addPopupReminder(alerta);
    ev.setTag('gml_sig', sig);
  });
  Object.keys(existentes).forEach(function (id) { if (!vistos[id]) { existentes[id].deleteEvent(); apagados++; } });
  return { criados: criados, alterados: alterados, apagados: apagados, incompleto: incompleto };
}

// Rode esta função uma vez no editor (▶ Executar) para autorizar o acesso à agenda.
function autorizar() { Logger.log('Agenda do jogo: ' + agendaDoJogo().getName() + ' · conta: ' + Session.getEffectiveUser().getEmail()); }
