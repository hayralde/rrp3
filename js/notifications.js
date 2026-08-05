// =============================================================================
// notifications.js — Sino de notificações (UI) + toasts globais
// =============================================================================

function toast(titulo, mensagem = '', tipo = '') {
  let stack = document.getElementById('toastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toastStack';
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.innerHTML = `<div class="t-title">${titulo}</div>${mensagem ? `<div class="t-msg">${mensagem}</div>` : ''}`;
  stack.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, 4200);
}

function tempoRelativo(dataISO) {
  if (!dataISO) return '';
  const diffMs = Date.now() - new Date(dataISO).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `${min} min atrás`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h atrás`;
  const d = Math.floor(h / 24);
  return `${d}d atrás`;
}

const NotifUI = {
  perfil: null,
  async montar(perfil) {
    this.perfil = perfil;
    const btn = document.getElementById('notifBtn');
    if (!btn) return;
    btn.addEventListener('click', () => this.togglePainel());
    await this.atualizar();
    setInterval(() => this.atualizar(), 60000);
  },
  async atualizar() {
    const lista = await NotificationsAPI.listarPorUsuario(this.perfil.uid);
    const naoLidas = lista.filter(n => !n.lida).length;
    const dot = document.getElementById('notifDot');
    if (dot) dot.style.display = naoLidas > 0 ? 'block' : 'none';
    this._cache = lista;
    const painel = document.getElementById('notifPainel');
    if (painel && painel.classList.contains('show')) this.renderPainel();
  },
  togglePainel() {
    let painel = document.getElementById('notifPainel');
    if (!painel) {
      painel = document.createElement('div');
      painel.id = 'notifPainel';
      painel.className = 'modal-overlay';
      painel.innerHTML = `
        <div class="modal" style="max-width:380px; align-self:flex-start; margin-top:64px; margin-right:24px;">
          <div class="modal-head"><h3>Notificações</h3>
            <div class="flex gap-8">
              <button class="btn btn-ghost btn-sm" id="notifMarcarTodas">Marcar lidas</button>
              <button class="modal-close" id="notifFechar">×</button>
            </div>
          </div>
          <div class="modal-body" id="notifLista" style="padding:8px;"></div>
        </div>`;
      document.body.appendChild(painel);
      painel.style.justifyContent = 'flex-end';
      painel.style.alignItems = 'flex-start';
      document.getElementById('notifFechar').addEventListener('click', () => painel.classList.remove('show'));
      document.getElementById('notifMarcarTodas').addEventListener('click', async () => {
        await NotificationsAPI.marcarTodasLidas(this.perfil.uid);
        await this.atualizar();
      });
      painel.addEventListener('click', (e) => { if (e.target === painel) painel.classList.remove('show'); });
    }
    painel.classList.toggle('show');
    if (painel.classList.contains('show')) this.renderPainel();
  },
  renderPainel() {
    const box = document.getElementById('notifLista');
    if (!box) return;
    const lista = this._cache || [];
    if (!lista.length) {
      box.innerHTML = `<div class="empty-state"><div class="glyph">🔔</div><p>Nenhuma notificação ainda.</p></div>`;
      return;
    }
    box.innerHTML = lista.map(n => `
      <div style="padding:10px 8px; border-bottom:1px solid var(--line-soft); ${n.lida ? 'opacity:.55' : ''}">
        <div style="font-size:13px; font-weight:600;">${n.titulo}</div>
        ${n.mensagem ? `<div style="font-size:12px; color:var(--text-dim); margin-top:2px;">${n.mensagem}</div>` : ''}
        <div style="font-size:10.5px; color:var(--text-faint); margin-top:4px; font-family:var(--font-mono);">${tempoRelativo(n.criadoEm?.toDate ? n.criadoEm.toDate().toISOString() : null)}</div>
      </div>
    `).join('');
  }
};
