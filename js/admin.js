// =============================================================================
// admin.js — Lógica do painel do administrador
// =============================================================================

let PERFIL = null;
let CACHE_TASKS = [];
let CACHE_USERS = [];
let TASK_EM_EDICAO = null;
let TASK_DETALHE_ID = null;

(async function init() {
  PERFIL = await protegerPagina('admin');
  if (!PERFIL) return;

  document.getElementById('app').style.display = 'flex';
  document.getElementById('userName').textContent = PERFIL.nome;
  document.getElementById('avatarInit').textContent = PERFIL.nome.slice(0, 1).toUpperCase();
  document.getElementById('btnLogout').addEventListener('click', async () => { await AuthAPI.logout(); window.location.href = 'index.html'; });

  NotifUI.montar(PERFIL);
  bindNav();
  bindModals();
  bindTopActions();

  await carregarTudo();
  switchView('dashboard');
  TasksAPI.verificarNotificacoesPrazo(CACHE_TASKS).then(() => NotifUI.atualizar());
})();

function bindNav() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => switchView(item.dataset.view));
  });
}

async function carregarTudo() {
  [CACHE_TASKS, CACHE_USERS] = await Promise.all([TasksAPI.listarTodas(), UsersAPI.listar()]);
  preencherSelectColaboradores();
}

function preencherSelectColaboradores() {
  const colaboradores = CACHE_USERS.filter(u => u.role === 'colaborador');
  const opts = colaboradores.map(c => `<option value="${c.uid}" data-matricula="${c.matricula}">${c.nome} (${c.matricula})</option>`).join('');
  document.getElementById('tColaborador').innerHTML = `<option value="">A definir</option>${opts}`;
  document.getElementById('rColaborador').innerHTML = opts;
  document.getElementById('fColaborador').innerHTML = `<option value="">Todos colaboradores</option>` +
    colaboradores.map(c => `<option value="${c.uid}">${c.nome}</option>`).join('');
}

const VIEW_TITLES = {
  dashboard: 'Dashboard', tarefas: 'Tarefas', colaboradores: 'Colaboradores',
  escala: 'Escala de Folga', ranking: 'Ranking & Gamificação', importar: 'Importar Dados'
};

async function switchView(view) {
  document.querySelectorAll('.nav-item').forEach(i => i.classList.toggle('active', i.dataset.view === view));
  document.querySelectorAll('[id^="view-"]').forEach(s => s.style.display = 'none');
  document.getElementById(`view-${view}`).style.display = 'block';
  document.getElementById('viewTitle').textContent = VIEW_TITLES[view];

  if (view === 'dashboard') renderDashboard();
  if (view === 'tarefas') renderTarefas();
  if (view === 'colaboradores') renderColaboradores();
  if (view === 'escala') await renderEscala();
  if (view === 'ranking') await renderRanking();
}

// =========================================================================
// DASHBOARD
// =========================================================================
let chartStatus, chartPrioridade, chartColaborador;

function renderDashboard() {
  const tasks = CACHE_TASKS;
  const total = tasks.length;
  const porStatus = {};
  ['pendente', 'andamento', 'aguardando', 'aprovada', 'reprovada', 'cancelada'].forEach(s => porStatus[s] = 0);
  let atrasadas = 0;
  tasks.forEach(t => {
    porStatus[t.status] = (porStatus[t.status] || 0) + 1;
    if (situacaoPrazo(t.prazo, t.status) === 'late') atrasadas++;
  });

  const cards = [
    { label: 'Total de tarefas', value: total, cls: 'c-blue' },
    { label: 'Pendentes', value: porStatus.pendente, cls: 'c-amber' },
    { label: 'Em andamento', value: porStatus.andamento, cls: 'c-blue' },
    { label: 'Aguardando aprovação', value: porStatus.aguardando, cls: 'c-amber' },
    { label: 'Concluídas (aprovadas)', value: porStatus.aprovada, cls: 'c-green' },
    { label: 'Reprovadas', value: porStatus.reprovada, cls: 'c-red' },
    { label: 'Atrasadas', value: atrasadas, cls: 'c-orange' },
    { label: 'Canceladas', value: porStatus.cancelada, cls: 'c-blue' }
  ];
  document.getElementById('statCards').innerHTML = cards.map(c => `
    <div class="card stat-card ${c.cls}">
      <div class="stat-bar"></div>
      <div class="stat-label">${c.label}</div>
      <div class="stat-value">${c.value}</div>
    </div>`).join('');

  // Gráfico status
  const ctxS = document.getElementById('chartStatus');
  const statusLabels = Object.keys(STATUS_LABEL);
  const statusData = statusLabels.map(s => porStatus[s] || 0);
  if (chartStatus) chartStatus.destroy();
  chartStatus = new Chart(ctxS, {
    type: 'doughnut',
    data: {
      labels: statusLabels.map(s => STATUS_LABEL[s]),
      datasets: [{ data: statusData, backgroundColor: ['#8b96a3', '#4f83cc', '#f2a71b', '#2fae6f', '#e5484d', '#5a5a5a'], borderWidth: 0 }]
    },
    options: { plugins: { legend: { position: 'bottom', labels: { color: '#9aa7b4', font: { size: 11 }, boxWidth: 10 } } } }
  });

  // Gráfico prioridade
  const porPrio = { 1: 0, 2: 0, 3: 0 };
  tasks.forEach(t => porPrio[t.prioridade] = (porPrio[t.prioridade] || 0) + 1);
  if (chartPrioridade) chartPrioridade.destroy();
  chartPrioridade = new Chart(document.getElementById('chartPrioridade'), {
    type: 'bar',
    data: {
      labels: ['Alta', 'Média', 'Baixa'],
      datasets: [{ data: [porPrio[1], porPrio[2], porPrio[3]], backgroundColor: ['#e5484d', '#f2a71b', '#4f83cc'], borderRadius: 5 }]
    },
    options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#9aa7b4' }, grid: { display: false } }, y: { ticks: { color: '#9aa7b4' }, grid: { color: '#232d38' } } } }
  });

  // Gráfico por colaborador
  const porColab = {};
  tasks.forEach(t => { const n = t.colaboradorNome || 'A definir'; porColab[n] = (porColab[n] || 0) + 1; });
  const entries = Object.entries(porColab).sort((a, b) => b[1] - a[1]);
  if (chartColaborador) chartColaborador.destroy();
  chartColaborador = new Chart(document.getElementById('chartColaborador'), {
    type: 'bar',
    data: { labels: entries.map(e => e[0]), datasets: [{ data: entries.map(e => e[1]), backgroundColor: '#f2a71b', borderRadius: 4 }] },
    options: {
      indexAxis: 'y', plugins: { legend: { display: false } },
      scales: { x: { ticks: { color: '#9aa7b4' }, grid: { color: '#232d38' } }, y: { ticks: { color: '#c9d2db', font: { size: 11 } }, grid: { display: false } } }
    }
  });
}

// =========================================================================
// TAREFAS
// =========================================================================
function bindTopActions() {
  document.getElementById('btnNovaTarefa').addEventListener('click', () => abrirModalTarefa());
  ['fColaborador', 'fPrioridade', 'fStatus', 'fData'].forEach(id => document.getElementById(id).addEventListener('change', renderTarefas));
  document.getElementById('btnLimparFiltros').addEventListener('click', () => {
    ['fColaborador', 'fPrioridade', 'fStatus', 'fData'].forEach(id => document.getElementById(id).value = '');
    renderTarefas();
  });
  document.getElementById('btnNovoColaborador').addEventListener('click', () => document.getElementById('modalColaborador').classList.add('show'));
  document.getElementById('btnImportar').addEventListener('click', executarImportacao);
}

function pillPrazo(t) {
  const sit = situacaoPrazo(t.prazo, t.status);
  const map = { 'on-time': ['on-time', 'Dentro do prazo'], today: ['today', 'Vence hoje'], late: ['late', 'Atrasada'], 'pending-review': ['done', STATUS_LABEL[t.status]], done: ['done', 'Concluída'] };
  const [cls, label] = map[sit] || ['on-time', '—'];
  const prazoTxt = t.prazo ? timestampToDate(t.prazo).toLocaleDateString('pt-BR') : 'sem prazo';
  return `<span class="pill-date ${cls}">${label} ${t.prazo ? '· ' + prazoTxt : ''}</span>`;
}

function renderTarefas() {
  const fColab = document.getElementById('fColaborador').value;
  const fPrio = document.getElementById('fPrioridade').value;
  const fStatus = document.getElementById('fStatus').value;
  const fData = document.getElementById('fData').value;

  let lista = CACHE_TASKS.filter(t => {
    if (fColab && t.colaboradorUid !== fColab) return false;
    if (fPrio && String(t.prioridade) !== fPrio) return false;
    if (fStatus && t.status !== fStatus) return false;
    if (fData && t.prazo) {
      const d = timestampToDate(t.prazo);
      const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (dStr !== fData) return false;
    } else if (fData && !t.prazo) return false;
    return true;
  });

  document.getElementById('tarefasVazio').style.display = lista.length ? 'none' : 'block';
  document.getElementById('tarefasBody').innerHTML = lista.map(t => `
    <tr>
      <td class="mono text-dim">${t.os || '—'}</td>
      <td><span class="prio prio-${t.prioridade}">${PRIORIDADE_LABEL[t.prioridade]}</span></td>
      <td class="desc-cell">
        <div style="font-weight:600; font-size:13.5px;">${t.titulo}</div>
        <div class="text-faint" style="font-size:12px; margin-top:2px;">${(t.descricao || '').slice(0, 90)}${(t.descricao || '').length > 90 ? '…' : ''}</div>
      </td>
      <td>${t.colaboradorNome || 'A definir'}</td>
      <td>${pillPrazo(t)}</td>
      <td><span class="badge badge-${t.status}">${STATUS_LABEL[t.status]}</span></td>
      <td><button class="btn btn-outline btn-sm" onclick="abrirDetalheTarefa('${t.id}')">Abrir</button></td>
    </tr>
  `).join('');
}

// ---------- Modal criar/editar tarefa ----------
function bindModals() {
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => document.getElementById(btn.dataset.close).classList.remove('show'));
  });
  document.querySelectorAll('.modal-overlay').forEach(ov => {
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.classList.remove('show'); });
  });
  document.getElementById('btnSalvarTarefa').addEventListener('click', salvarTarefa);
  document.getElementById('btnSalvarColaborador').addEventListener('click', salvarColaborador);
  document.getElementById('btnConfirmarReatribuir').addEventListener('click', confirmarReatribuicao);
  document.getElementById('tColaborador').addEventListener('change', verificarFolgaNoModal);
  document.getElementById('tPrazo').addEventListener('change', verificarFolgaNoModal);
  document.getElementById('rColaborador').addEventListener('change', verificarFolgaReatribuir);
}

function abrirModalTarefa(task = null) {
  TASK_EM_EDICAO = task;
  document.getElementById('modalTarefaTitulo').textContent = task ? 'Editar tarefa' : 'Nova tarefa';
  document.getElementById('tOs').value = task?.os || '';
  document.getElementById('tPrioridade').value = task?.prioridade || 2;
  document.getElementById('tTitulo').value = task?.titulo || '';
  document.getElementById('tDescricao').value = task?.descricao || '';
  document.getElementById('tColaborador').value = task?.colaboradorUid || '';
  document.getElementById('tPrazo').value = task?.prazo ? timestampToDate(task.prazo).toISOString().slice(0, 10) : '';
  document.getElementById('tFolgaAviso').style.display = 'none';
  document.getElementById('modalTarefa').classList.add('show');
}

async function verificarFolgaNoModal() {
  const sel = document.getElementById('tColaborador');
  const matricula = sel.selectedOptions[0]?.dataset?.matricula;
  const data = document.getElementById('tPrazo').value;
  const aviso = document.getElementById('tFolgaAviso');
  if (matricula && data) {
    const folga = await EscalaAPI.estaDeFolga(matricula, data);
    aviso.style.display = folga ? 'block' : 'none';
    aviso.textContent = folga ? '⚠️ Este colaborador está de folga na data selecionada.' : '';
  } else { aviso.style.display = 'none'; }
}
async function verificarFolgaReatribuir() {
  const sel = document.getElementById('rColaborador');
  const matricula = sel.selectedOptions[0]?.dataset?.matricula;
  const aviso = document.getElementById('rFolgaAviso');
  if (matricula) {
    const folga = await EscalaAPI.estaDeFolga(matricula, hojeISO());
    aviso.style.display = folga ? 'block' : 'none';
    aviso.textContent = folga ? '⚠️ Este colaborador está de folga hoje.' : '';
  } else { aviso.style.display = 'none'; }
}

async function salvarTarefa() {
  const titulo = document.getElementById('tTitulo').value.trim();
  if (!titulo) { toast('Informe um título para a tarefa.', '', 'error'); return; }
  const sel = document.getElementById('tColaborador');
  const opt = sel.selectedOptions[0];
  const dados = {
    os: document.getElementById('tOs').value.trim() || null,
    prioridade: document.getElementById('tPrioridade').value,
    titulo,
    descricao: document.getElementById('tDescricao').value.trim(),
    colaboradorUid: sel.value || null,
    colaboradorNome: sel.value ? opt.textContent.replace(/\s*\(.*\)$/, '') : 'A definir',
    colaboradorMatricula: sel.value ? opt.dataset.matricula : null,
    prazo: document.getElementById('tPrazo').value || null
  };
  const btn = document.getElementById('btnSalvarTarefa');
  btn.disabled = true; btn.textContent = 'Salvando...';
  try {
    if (TASK_EM_EDICAO) {
      await TasksAPI.atualizarCampos(TASK_EM_EDICAO.id, {
        os: dados.os, prioridade: Number(dados.prioridade), titulo: dados.titulo, descricao: dados.descricao,
        colaboradorUid: dados.colaboradorUid, colaboradorNome: dados.colaboradorNome, colaboradorMatricula: dados.colaboradorMatricula,
        prazo: dados.prazo ? firebase.firestore.Timestamp.fromDate(new Date(dados.prazo)) : null
      });
      toast('Tarefa atualizada.', '', 'success');
    } else {
      await TasksAPI.criar(dados, PERFIL);
      toast('Tarefa criada com sucesso.', '', 'success');
    }
    document.getElementById('modalTarefa').classList.remove('show');
    await carregarTudo(); renderTarefas(); renderDashboard();
  } catch (e) {
    toast('Erro ao salvar tarefa', e.message, 'error');
  } finally { btn.disabled = false; btn.textContent = 'Salvar tarefa'; }
}

// ---------- Detalhe / aprovar / reprovar / reabrir / cancelar / histórico ----------
async function abrirDetalheTarefa(id) {
  TASK_DETALHE_ID = id;
  const t = await TasksAPI.obter(id);
  document.getElementById('detTitulo').textContent = `OS ${t.os || '—'} · ${t.titulo}`;

  const fotos = (t.fotos || []).map(f => `<div class="photo-thumb"><img src="${f.url}" alt="${f.nome}"></div>`).join('');
  const obs = (t.observacoes || []).slice().reverse().map(o => `
    <div style="padding:8px 0; border-bottom:1px solid var(--line-soft);">
      <div style="font-size:13px;">${o.texto}</div>
      <div class="text-faint mono" style="font-size:10.5px; margin-top:3px;">${o.autor} · ${new Date(o.data).toLocaleString('pt-BR')}</div>
    </div>`).join('') || '<p class="text-faint" style="font-size:12.5px;">Nenhuma observação registrada.</p>';
  const hist = (t.historico || []).slice().reverse().map(h => `
    <div style="padding:6px 0; border-bottom:1px solid var(--line-soft); font-size:12px;">
      <span class="text-dim">${h.obs || (STATUS_LABEL[h.para] || h.para)}</span>
      <span class="text-faint mono"> — ${h.por}, ${new Date(h.data).toLocaleString('pt-BR')}</span>
    </div>`).join('');

  document.getElementById('detBody').innerHTML = `
    <div class="flex gap-8" style="flex-wrap:wrap;">
      <span class="badge badge-${t.status}">${STATUS_LABEL[t.status]}</span>
      <span class="prio prio-${t.prioridade}">${PRIORIDADE_LABEL[t.prioridade]}</span>
      ${pillPrazo(t)}
    </div>
    <div class="divider"></div>
    <p style="font-size:13.5px; color:var(--text-dim); line-height:1.6;">${t.descricao || 'Sem descrição.'}</p>
    <div class="field-row">
      <div><label class="text-faint" style="font-size:11px; text-transform:uppercase;">Colaborador</label><div style="font-size:13.5px;">${t.colaboradorNome || 'A definir'}</div></div>
      <div><label class="text-faint" style="font-size:11px; text-transform:uppercase;">Criado por</label><div style="font-size:13.5px;">${t.criadoPor || '—'}</div></div>
    </div>
    ${fotos ? `<div><label class="text-faint" style="font-size:11px; text-transform:uppercase;">Fotos anexadas</label><div class="photo-grid" style="margin-top:8px;">${fotos}</div></div>` : ''}
    <div>
      <label class="text-faint" style="font-size:11px; text-transform:uppercase;">Observações</label>
      <div style="margin-top:6px;">${obs}</div>
    </div>
    <details>
      <summary style="cursor:pointer; font-size:12px; color:var(--text-dim);">Ver histórico completo</summary>
      <div style="margin-top:8px;">${hist}</div>
    </details>
  `;

  const footBtns = [];
  if (t.status === 'aguardando') {
    footBtns.push(`<button class="btn btn-danger btn-sm" onclick="reprovarTarefa()">Reprovar</button>`);
    footBtns.push(`<button class="btn btn-primary btn-sm" onclick="aprovarTarefa()">Confirmar aprovação</button>`);
  }
  if (['aprovada', 'reprovada', 'cancelada'].includes(t.status)) {
    footBtns.push(`<button class="btn btn-outline btn-sm" onclick="reabrirTarefa()">Reabrir tarefa</button>`);
  }
  if (!['aprovada', 'cancelada'].includes(t.status)) {
    footBtns.push(`<button class="btn btn-outline btn-sm" onclick="abrirReatribuir()">Reatribuir</button>`);
    footBtns.push(`<button class="btn btn-danger btn-sm" onclick="cancelarTarefa()">Cancelar tarefa</button>`);
  }
  footBtns.push(`<button class="btn btn-ghost btn-sm" onclick="editarTarefaAtual()">Editar</button>`);
  footBtns.push(`<button class="btn btn-ghost btn-sm" onclick="excluirTarefaAtual()">Excluir</button>`);
  document.getElementById('detFooter').innerHTML = footBtns.join('');

  document.getElementById('modalDetalhe').classList.add('show');
}

async function aprovarTarefa() {
  await TasksAPI.mudarStatus(TASK_DETALHE_ID, STATUS.APROVADA, PERFIL, 'Aprovada pelo administrador');
  toast('Tarefa aprovada!', '', 'success');
  await pos_acao();
}
async function reprovarTarefa() {
  const motivo = prompt('Descreva o motivo da reprovação:');
  if (motivo === null) return;
  await TasksAPI.mudarStatus(TASK_DETALHE_ID, STATUS.REPROVADA, PERFIL, motivo || 'Reprovada pelo administrador');
  toast('Tarefa reprovada.', '', 'warn');
  await pos_acao();
}
async function reabrirTarefa() {
  await TasksAPI.mudarStatus(TASK_DETALHE_ID, STATUS.PENDENTE, PERFIL, 'Tarefa reaberta pelo administrador');
  toast('Tarefa reaberta.', '', 'success');
  await pos_acao();
}
async function cancelarTarefa() {
  if (!confirm('Confirma o cancelamento desta tarefa?')) return;
  await TasksAPI.mudarStatus(TASK_DETALHE_ID, STATUS.CANCELADA, PERFIL, 'Tarefa cancelada pelo administrador');
  toast('Tarefa cancelada.', '', 'warn');
  await pos_acao();
}
function editarTarefaAtual() {
  const t = CACHE_TASKS.find(x => x.id === TASK_DETALHE_ID);
  document.getElementById('modalDetalhe').classList.remove('show');
  abrirModalTarefa(t);
}
async function excluirTarefaAtual() {
  if (!confirm('Excluir definitivamente esta tarefa? Essa ação não pode ser desfeita.')) return;
  await TasksAPI.excluir(TASK_DETALHE_ID);
  document.getElementById('modalDetalhe').classList.remove('show');
  toast('Tarefa excluída.', '', 'success');
  await carregarTudo(); renderTarefas(); renderDashboard();
}
async function pos_acao() {
  document.getElementById('modalDetalhe').classList.remove('show');
  await carregarTudo(); renderTarefas(); renderDashboard();
}

function abrirReatribuir() {
  document.getElementById('rColaborador').value = '';
  document.getElementById('rFolgaAviso').style.display = 'none';
  document.getElementById('modalReatribuir').classList.add('show');
}
async function confirmarReatribuicao() {
  const sel = document.getElementById('rColaborador');
  if (!sel.value) { toast('Selecione um colaborador.', '', 'error'); return; }
  const opt = sel.selectedOptions[0];
  await TasksAPI.reatribuir(TASK_DETALHE_ID, {
    colaboradorUid: sel.value,
    colaboradorNome: opt.textContent.replace(/\s*\(.*\)$/, ''),
    colaboradorMatricula: opt.dataset.matricula
  }, PERFIL);
  document.getElementById('modalReatribuir').classList.remove('show');
  toast('Tarefa reatribuída.', '', 'success');
  await pos_acao();
}

// =========================================================================
// COLABORADORES
// =========================================================================
function renderColaboradores() {
  const colaboradores = CACHE_USERS.filter(u => u.role === 'colaborador');
  document.getElementById('colaboradoresBody').innerHTML = colaboradores.map(c => {
    const ativas = CACHE_TASKS.filter(t => t.colaboradorUid === c.uid && !['aprovada', 'cancelada'].includes(t.status)).length;
    return `<tr>
      <td class="mono">${c.matricula}</td>
      <td>${c.nome}</td>
      <td class="mono" style="color:var(--amber);">${c.pontos || 0}</td>
      <td>${ativas}</td>
      <td>${c.ativo === false ? '<span class="badge badge-cancelada">Inativo</span>' : '<span class="badge badge-aprovada">Ativo</span>'}</td>
      <td><button class="btn btn-outline btn-sm" onclick="toggleAtivoColaborador('${c.uid}', ${c.ativo === false})">${c.ativo === false ? 'Reativar' : 'Desativar'}</button></td>
    </tr>`;
  }).join('');
}
async function toggleAtivoColaborador(uid, ativar) {
  await UsersAPI.desativar(uid, ativar);
  toast(ativar ? 'Colaborador reativado.' : 'Colaborador desativado.', '', 'success');
  await carregarTudo(); renderColaboradores();
}
async function salvarColaborador() {
  const matricula = document.getElementById('cMatricula').value.trim();
  const nome = document.getElementById('cNome').value.trim().toUpperCase();
  if (!matricula || !nome) { toast('Preencha matrícula e nome.', '', 'error'); return; }
  const btn = document.getElementById('btnSalvarColaborador');
  btn.disabled = true; btn.textContent = 'Cadastrando...';
  try {
    await UsersAPI.criarColaborador({ matricula, nome });
    toast('Colaborador cadastrado.', `Senha inicial: ${matricula}`, 'success');
    document.getElementById('modalColaborador').classList.remove('show');
    document.getElementById('cMatricula').value = ''; document.getElementById('cNome').value = '';
    await carregarTudo(); renderColaboradores();
  } catch (e) {
    toast('Erro ao cadastrar', e.message, 'error');
  } finally { btn.disabled = false; btn.textContent = 'Cadastrar'; }
}

// =========================================================================
// ESCALA DE FOLGA
// =========================================================================
async function renderEscala() {
  const meses = await EscalaAPI.listarMeses();
  const selMes = document.getElementById('fMesEscala');
  if (!selMes.dataset.bound) {
    selMes.addEventListener('change', () => desenharEscala(selMes.value));
    selMes.dataset.bound = '1';
  }
  selMes.innerHTML = meses.map(m => `<option value="${m}">${m}</option>`).join('');
  if (meses.length) {
    const atual = hojeISO().slice(0, 7);
    selMes.value = meses.includes(atual) ? atual : meses[0];
    await desenharEscala(selMes.value);
  } else {
    document.getElementById('escalaGrid').innerHTML = '<p class="text-faint" style="padding:20px;">Nenhuma escala importada ainda. Use "Importar Dados".</p>';
  }
}
async function desenharEscala(mes) {
  const dados = await EscalaAPI.obterMes(mes);
  const grid = document.getElementById('escalaGrid');
  if (!dados) { grid.innerHTML = '<p class="text-faint">Sem dados para este mês.</p>'; return; }
  const dias = dados.diasNoMes;
  const hoje = hojeISO();
  let html = `<div class="escala-name-cell" style="font-weight:700;">Colaborador</div>`;
  for (let d = 1; d <= dias; d++) html += `<div class="escala-head-cell">${d}</div>`;
  CACHE_USERS.filter(u => u.role === 'colaborador' && dados.dados[u.matricula]).forEach(u => {
    html += `<div class="escala-name-cell">${u.nome}</div>`;
    const linha = dados.dados[u.matricula] || [];
    for (let d = 1; d <= dias; d++) {
      const dataISO = `${mes}-${String(d).padStart(2, '0')}`;
      const isFolga = linha[d - 1] === 'F';
      const isHoje = dataISO === hoje;
      html += `<div class="escala-cell ${isFolga ? 'folga' : ''} ${isHoje ? 'today' : ''}">${isFolga ? 'F' : ''}</div>`;
    }
  });
  grid.innerHTML = html;
}

// =========================================================================
// RANKING
// =========================================================================
async function renderRanking() {
  const geral = await GamificationAPI.rankingGeral();
  document.getElementById('rankingGeral').innerHTML = geral.slice(0, 20).map((u, i) => linhaRanking(u, i, u.pontos || 0)).join('') ||
    '<p class="text-faint" style="padding:12px;">Nenhum colaborador com pontuação ainda.</p>';

  const selMes = document.getElementById('fMesRanking');
  if (!selMes.dataset.bound) {
    selMes.addEventListener('change', () => carregarRankingMensal(selMes.value));
    selMes.dataset.bound = '1';
  }
  const meses = [];
  const agora = new Date();
  for (let i = 0; i < 6; i++) {
    const d = new Date(agora.getFullYear(), agora.getMonth() - i, 1);
    meses.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  selMes.innerHTML = meses.map(m => `<option value="${m}">${m}</option>`).join('');
  await carregarRankingMensal(meses[0]);
}
async function carregarRankingMensal(mes) {
  const ranking = await GamificationAPI.rankingMensal(mes);
  document.getElementById('rankingMensal').innerHTML = ranking.slice(0, 10).map((u, i) => linhaRanking(u, i, u.pontosMes)).join('') ||
    '<p class="text-faint" style="padding:12px;">Nenhuma pontuação neste mês ainda.</p>';
}
function linhaRanking(u, i, pontos) {
  const medalha = GamificationAPI.medalha(i);
  return `<div class="rank-row">
    <div class="rank-pos ${medalha ? medalha.classe : ''}">${medalha ? medalha.icone : i + 1}</div>
    <div class="rank-info"><div class="n">${u.nome}</div><div class="m">Matrícula ${u.matricula}</div></div>
    <div class="rank-pts">${pontos} pts</div>
  </div>`;
}

// =========================================================================
// IMPORTAÇÃO
// =========================================================================
async function executarImportacao() {
  const btn = document.getElementById('btnImportar');
  const log = document.getElementById('importLog');
  btn.disabled = true; btn.textContent = 'Importando...';
  log.textContent = '';
  try {
    await ImportAPI.importarTudo((msg) => { log.textContent += msg + '\n'; log.scrollTop = log.scrollHeight; });
    toast('Importação concluída!', '', 'success');
    await carregarTudo();
  } catch (e) {
    log.textContent += `\nERRO: ${e.message}\n`;
    toast('Erro durante a importação', e.message, 'error');
  } finally { btn.disabled = false; btn.textContent = 'Executar importação'; }
}
