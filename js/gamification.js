// =============================================================================
// gamification.js — Ranking mensal, medalhas e Top 10
// =============================================================================

const GamificationAPI = {
  // Ranking simples por pontos acumulados totais (campo users.pontos)
  async rankingGeral() {
    const users = await UsersAPI.listar();
    return users
      .filter(u => u.role === 'colaborador')
      .sort((a, b) => (b.pontos || 0) - (a.pontos || 0));
  },

  // Ranking mensal: soma pontosGanhos das tarefas aprovadas dentro do mês (YYYY-MM)
  async rankingMensal(mesISO) {
    const tasks = await TasksAPI.listarTodas();
    const pontosPorUid = {};
    tasks.forEach(t => {
      if (t.status !== 'aprovada' || !t.pontosGanhos || !t.colaboradorUid) return;
      const dataAprov = t.historico?.slice().reverse().find(h => h.para === 'aprovada')?.data;
      if (!dataAprov) return;
      if (!dataAprov.startsWith(mesISO)) return;
      pontosPorUid[t.colaboradorUid] = (pontosPorUid[t.colaboradorUid] || 0) + t.pontosGanhos;
    });
    const users = await UsersAPI.listar();
    return users
      .filter(u => u.role === 'colaborador')
      .map(u => ({ ...u, pontosMes: pontosPorUid[u.uid] || 0 }))
      .sort((a, b) => b.pontosMes - a.pontosMes);
  },

  medalha(posicao) {
    if (posicao === 0) return { classe: 'gold', icone: '🥇' };
    if (posicao === 1) return { classe: 'silver', icone: '🥈' };
    if (posicao === 2) return { classe: 'bronze', icone: '🥉' };
    return null;
  }
};
