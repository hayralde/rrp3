// =============================================================================
// colaborador.js — Lógica do painel do colaborador
// =============================================================================

let PERFIL = null;
let MINHAS_TAREFAS = [];
let TAREFA_ATUAL_ID = null;
let FOTOS_PENDENTES_UPLOAD = [];

(async function init() {
  PERFIL = await protegerPagina('colaborador');
  if (!PERFIL) return;

  document.getElementById('app').style.display = 'flex';
  document.getElementById('userName').textContent = PERFIL.nome;
  document.getElementById('userMatricula').textContent = `MATRÍCULA ${PERFIL.matricula}`;
  document.getElementById('avatarInit').textContent = PERFIL.nome.slice(0, 1).toUpperCase();
  document.getElementById('btnLogout').addEventListener('click', async () => { await AuthAPI.logout(); window.location.href = 'index.html'; });

  NotifUI.montar(PERFIL);
  bindNav();
  bindModal();

  document.getElementById('fStatus').addEventListener('change', renderTarefas);
  document.getElementById('fPrioridade').addEventListener('change', renderTarefas);
  document.getElementById('btnTrocarSenha').addEventListener('click', trocarSenha);

  await carregarTarefas();
  switchView('tarefas');
  TasksAPI.verificarNotificacoesPrazo(MINHAS_TAREFAS).then(() => NotifUI.atualizar());
})();

function bindNav() {
  document.querySelectorAll('.nav-item').forEach(item => item.addEventListener('click', () => switchView(item.dataset.view)));
}
const VIEW_TITLES = { tarefas: 'Minhas tarefas', ranking: 'Meu desempenho', folgas: 'Minhas folgas', conta: 'Minha conta' };
async function switchView(view) {
  document.querySelectorAll('.nav-item').forEach(i => i.classList.toggle('active', i.dataset.view === view));
  document.querySelectorAll('[id^="view-"]').forEach(s => s.style.display = 'none');
  document.getElementById(`view-${view}`).style.display = 'block';
  document.getElementById('viewTitle').textContent = VIEW_TITLES[view];
  if (view === 'ranking') await renderDesempenho();
  if (view === 'folgas') await renderFolgas();
}

async function carregarTarefas() {
  MINHAS_TAREFAS = await TasksAPI.listarPorColaborador(PERFIL.uid);
  renderTarefas();
}

function renderTarefas() {
  const fStatus = document.getElementById('fStatus').value;
  const fPrio = document.getElementById('fPrioridade').value;
  let lista = MINHAS_TAREFAS.filter(t => {
    if (fStatus && t.status !== fStatus) return false;
    if (fPrio && String(t.prioridade) !== fPrio) return false;
    return true;
  });
  document.getElementById('tarefasVazio').style.display = lista.length ? 'none' : 'block';
  document.getElementById('tarefasLista').innerHTML = lista.map(t => {
    const sit = situacaoPrazo(t.prazo, t.status);
    const prazoTxt = t.prazo ? timestampToDate(t.prazo).toLocaleDateString('pt-BR') : 'sem prazo definido';
    const map = { 'on-time': ['on-time', 'Dentro do prazo'], today: ['today', 'Vence hoje'], late: ['late', 'Atrasada'], 'pending-review': ['done', STATUS_LABEL[t.status]], done: ['done', 'Concluída'] };
    const [cls, label] = map[sit] || ['on-time', '—'];
    return `
    <div class="task-card ${sit === 'late' ? 'late' : ''}">
      <div class="task-card-top">
        <div>
          <div class="os">OS ${t.os || '—'}</div>
          <h4>${t.titulo}</h4>
        </div>
        <span class="badge badge-${t.status}">${STATUS_LABEL[t.status]}</span>
      </div>
      <div class="desc">${(t.descricao || '').slice(0, 160)}${(t.descricao || '').length > 160 ? '…' : ''}</div>
      <div class="task-card-meta">
        <span class="prio prio-${t.prioridade}">${PRIORIDADE_LABEL[t.prioridade]}</span>
        <span class="pill-date ${cls}">${label} · ${prazoTxt}</span>
        ${t.fotos?.length ? `<span class="pill-date done">📷 ${t.fotos.length} foto(s)</span>` : ''}
      </div>
      <div class="task-card-actions">
        <button class="btn btn-outline btn-sm" onclick="abrirTarefa('${t.id}')">Abrir tarefa</button>
      </div>
    </div>`;
  }).join('');
}

// ---------- Modal de tarefa ----------
function bindModal() {
  document.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', () => document.getElementById(btn.dataset.close).classList.remove('show')));
  document.querySelectorAll('.modal-overlay').forEach(ov => ov.addEventListener('click', (e) => { if (e.target === ov) ov.classList.remove('show'); }));
  document.getElementById('mtUploadBox').addEventListener('click', () => document.getElementById('mtFileInput').click());
  document.getElementById('mtFileInput').addEventListener('change', handleSelecaoFotos);
}

async function abrirTarefa(id) {
  TAREFA_ATUAL_ID = id;
  const t = await TasksAPI.obter(id);
  const sit = situacaoPrazo(t.prazo, t.status);
  const map = { 'on-time': ['on-time', 'Dentro do prazo'], today: ['today', 'Vence hoje'], late: ['late', 'Atrasada'], 'pending-review': ['done', STATUS_LABEL[t.status]], done: ['done', 'Concluída'] };
  const [cls, label] = map[sit] || ['on-time', '—'];
  const prazoTxt = t.prazo ? timestampToDate(t.prazo).toLocaleDateString('pt-BR') : 'sem prazo definido';

  document.getElementById('mtTitulo').textContent = `OS ${t.os || '—'} · ${t.titulo}`;
  document.getElementById('mtBadges').innerHTML = `
    <span class="badge badge-${t.status}">${STATUS_LABEL[t.status]}</span>
    <span class="prio prio-${t.prioridade}">${PRIORIDADE_LABEL[t.prioridade]}</span>
    <span class="pill-date ${cls}">${label} · ${prazoTxt}</span>`;
  document.getElementById('mtDescricao').textContent = t.descricao || 'Sem descrição.';
  document.getElementById('mtObservacao').value = '';
  FOTOS_PENDENTES_UPLOAD = [];
  renderFotos(t.fotos || []);

  const podeEditar = ['pendente', 'andamento'].includes(t.status);
  document.getElementById('mtUploadBox').style.display = podeEditar ? 'block' : 'none';
  document.getElementById('mtObservacao').style.display = podeEditar ? 'block' : 'none';

  const obsAntigas = (t.observacoes || []).slice().reverse().map(o => `
    <div style="padding:8px 0; border-bottom:1px solid var(--line-soft);">
      <div style="font-size:13px;">${o.texto}</div>
      <div class="text-faint mono" style="font-size:10.5px; margin-top:3px;">${o.autor} · ${new Date(o.data).toLocaleString('pt-BR')}</div>
    </div>`).join('');
  document.getElementById('mtObsAntigas').innerHTML = obsAntigas
    ? `<div style="margin-top:10px;"><label class="text-faint" style="font-size:11px; text-transform:uppercase;">Observações anteriores</label>${obsAntigas}</div>` : '';

  const footer = [];
  if (t.status === 'pendente') footer.push(`<button class="btn btn-primary btn-sm" onclick="iniciarTarefa()">Iniciar tarefa</button>`);
  if (t.status === 'andamento') {
    footer.push(`<button class="btn btn-outline btn-sm" onclick="salvarObservacaoApenas()">Salvar observação</button>`);
    footer.push(`<button class="btn btn-primary btn-sm" onclick="concluirTarefa()">Marcar como concluída</button>`);
  }
  if (t.status === 'reprovada') footer.push(`<button class="btn btn-primary btn-sm" onclick="reiniciarAposReprovacao()">Retomar tarefa</button>`);
  document.getElementById('mtFooter').innerHTML = footer.join('');

  document.getElementById('modalTarefa').classList.add('show');
}

function renderFotos(fotos) {
  document.getElementById('mtFotos').innerHTML = fotos.map((f, i) => `
    <div class="photo-thumb"><img src="${f.url}" alt=""><button class="rm" onclick="removerFoto(${i})" title="Remover">×</button></div>
  `).join('');
}

async function handleSelecaoFotos(e) {
  const t = await TasksAPI.obter(TAREFA_ATUAL_ID);
  const atuais = (t.fotos || []).length;
  const arquivos = Array.from(e.target.files);
  if (atuais + arquivos.length > 10) {
    toast('Limite de fotos', 'Máximo de 10 fotos por tarefa.', 'error');
    return;
  }
  for (const file of arquivos) {
    try {
      const foto = await TasksAPI.uploadFoto(TAREFA_ATUAL_ID, file);
      toast('Foto anexada', file.name, 'success');
    } catch (err) {
      toast('Erro ao enviar foto', err.message, 'error');
    }
  }
  const atualizado = await TasksAPI.obter(TAREFA_ATUAL_ID);
  renderFotos(atualizado.fotos || []);
  e.target.value = '';
}
async function removerFoto(index) {
  const t = await TasksAPI.obter(TAREFA_ATUAL_ID);
  const foto = (t.fotos || [])[index];
  if (!foto) return;
  await TasksAPI.removerFoto(TAREFA_ATUAL_ID, foto);
  const atualizado = await TasksAPI.obter(TAREFA_ATUAL_ID);
  renderFotos(atualizado.fotos || []);
}

async function iniciarTarefa() {
  await TasksAPI.mudarStatus(TAREFA_ATUAL_ID, STATUS.ANDAMENTO, PERFIL, 'Colaborador iniciou a tarefa');
  toast('Tarefa iniciada.', '', 'success');
  await fecharEAtualizar();
}
async function salvarObservacaoApenas() {
  const texto = document.getElementById('mtObservacao').value.trim();
  if (!texto) { toast('Escreva uma observação antes de salvar.', '', 'error'); return; }
  await TasksAPI.adicionarObservacao(TAREFA_ATUAL_ID, texto, PERFIL);
  toast('Observação salva.', '', 'success');
  document.getElementById('mtObservacao').value = '';
  await carregarTarefas();
}
async function concluirTarefa() {
  const texto = document.getElementById('mtObservacao').value.trim();
  if (texto) await TasksAPI.adicionarObservacao(TAREFA_ATUAL_ID, texto, PERFIL);
  await TasksAPI.mudarStatus(TAREFA_ATUAL_ID, STATUS.AGUARDANDO, PERFIL, 'Colaborador marcou como concluída');
  toast('Tarefa enviada para aprovação!', 'O administrador irá revisar em breve.', 'success');
  await fecharEAtualizar();
}
async function reiniciarAposReprovacao() {
  await TasksAPI.mudarStatus(TAREFA_ATUAL_ID, STATUS.ANDAMENTO, PERFIL, 'Colaborador retomou após reprovação');
  toast('Tarefa retomada.', '', 'success');
  await fecharEAtualizar();
}
async function fecharEAtualizar() {
  document.getElementById('modalTarefa').classList.remove('show');
  await carregarTarefas();
}

// =========================================================================
// DESEMPENHO
// =========================================================================
async function renderDesempenho() {
  const perfilAtual = await UsersAPI.obter(PERFIL.uid);
  document.getElementById('meusPontos').textContent = perfilAtual.pontos || 0;
  document.getElementById('minhasAprovadas').textContent = MINHAS_TAREFAS.filter(t => t.status === 'aprovada').length;

  const geral = await GamificationAPI.rankingGeral();
  const pos = geral.findIndex(u => u.uid === PERFIL.uid);
  document.getElementById('minhaPosicao').textContent = pos >= 0 ? `#${pos + 1}` : '—';

  const mes = hojeISO().slice(0, 7);
  const ranking = await GamificationAPI.rankingMensal(mes);
  document.getElementById('rankingMensal').innerHTML = ranking.slice(0, 10).map((u, i) => {
    const medalha = GamificationAPI.medalha(i);
    const destaque = u.uid === PERFIL.uid ? 'style="background:var(--panel-2); border-radius:8px;"' : '';
    return `<div class="rank-row" ${destaque}>
      <div class="rank-pos ${medalha ? medalha.classe : ''}">${medalha ? medalha.icone : i + 1}</div>
      <div class="rank-info"><div class="n">${u.nome}${u.uid === PERFIL.uid ? ' (você)' : ''}</div><div class="m">Matrícula ${u.matricula}</div></div>
      <div class="rank-pts">${u.pontosMes} pts</div>
    </div>`;
  }).join('') || '<p class="text-faint" style="padding:12px;">Nenhuma pontuação neste mês ainda.</p>';
}

// =========================================================================
// MINHAS FOLGAS
// =========================================================================
async function renderFolgas() {
  const mes = hojeISO().slice(0, 7);
  const dados = await EscalaAPI.obterMes(mes);
  const box = document.getElementById('folgasLista');
  document.getElementById('folgasTitulo').textContent = dados?.titulo || `Escala de folga — ${mes}`;
  if (!dados || !dados.dados[PERFIL.matricula]) {
    box.innerHTML = '<p class="text-faint">Nenhuma escala encontrada para você neste mês.</p>';
    return;
  }
  const linha = dados.dados[PERFIL.matricula];
  const diasFolga = [];
  linha.forEach((v, i) => { if (v === 'F') diasFolga.push(i + 1); });
  if (!diasFolga.length) { box.innerHTML = '<p class="text-faint">Nenhuma folga registrada neste mês.</p>'; return; }
  box.innerHTML = `<div class="flex gap-8" style="flex-wrap:wrap;">${diasFolga.map(d => `<span class="folga-flag">Dia ${d}</span>`).join('')}</div>`;
}

// =========================================================================
// CONTA
// =========================================================================
async function trocarSenha() {
  const nova = document.getElementById('novaSenha').value;
  if (!nova || nova.length < 6) { toast('Senha muito curta', 'Use ao menos 6 caracteres.', 'error'); return; }
  try {
    await AuthAPI.trocarSenha(nova);
    toast('Senha alterada com sucesso.', '', 'success');
    document.getElementById('novaSenha').value = '';
  } catch (e) {
    toast('Erro ao trocar senha', e.message === 'Firebase: Error (auth/requires-recent-login).' ? 'Faça login novamente e tente de novo.' : e.message, 'error');
  }
}
