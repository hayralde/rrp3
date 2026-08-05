// =============================================================================
// db.js — Camada de acesso a dados (Firestore + Storage)
// =============================================================================

const STATUS = {
  PENDENTE: 'pendente',
  ANDAMENTO: 'andamento',
  AGUARDANDO: 'aguardando',   // colaborador concluiu, aguardando aprovação do admin
  APROVADA: 'aprovada',
  REPROVADA: 'reprovada',
  CANCELADA: 'cancelada'
};

const STATUS_LABEL = {
  pendente: 'Pendente',
  andamento: 'Em andamento',
  aguardando: 'Aguardando aprovação',
  aprovada: 'Aprovada',
  reprovada: 'Reprovada',
  cancelada: 'Cancelada'
};

const PRIORIDADE_LABEL = { 1: 'Alta', 2: 'Média', 3: 'Baixa' };

const PONTOS = {
  CONCLUIDA_NO_PRAZO: 15,
  CONCLUIDA_ATRASADA: 5,
  REPROVADA: -5,
  PRIORIDADE_1_BONUS: 5
};

// ---------- Utilidades de data ----------
function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function timestampToDate(ts) {
  if (!ts) return null;
  if (ts.toDate) return ts.toDate();
  return new Date(ts);
}
function situacaoPrazo(prazoTs, status) {
  if ([STATUS.APROVADA, STATUS.AGUARDANDO, STATUS.REPROVADA, STATUS.CANCELADA].includes(status)) {
    return status === STATUS.APROVADA ? 'done' : (status === STATUS.CANCELADA ? 'done' : 'pending-review');
  }
  const prazo = timestampToDate(prazoTs);
  if (!prazo) return 'on-time';
  const agora = new Date();
  const hojeStr = hojeISO();
  const prazoStr = `${prazo.getFullYear()}-${String(prazo.getMonth() + 1).padStart(2, '0')}-${String(prazo.getDate()).padStart(2, '0')}`;
  if (prazoStr < hojeStr) return 'late';
  if (prazoStr === hojeStr) return 'today';
  return 'on-time';
}

// ---------- USERS ----------
const UsersAPI = {
  async listar() {
    const snap = await db.collection('users').orderBy('nome').get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async obter(uid) {
    const doc = await db.collection('users').doc(uid).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  },
  async criarColaborador({ matricula, nome, role = 'colaborador' }) {
    const email = matriculaParaEmail(matricula);
    const senhaProvisoria = String(matricula);
    // cria em um app secundário para não deslogar o admin atual
    const secApp = firebase.apps.find(a => a.name === 'secundario') ||
      firebase.initializeApp(firebaseConfig, 'secundario');
    const secAuth = secApp.auth();
    const cred = await secAuth.createUserWithEmailAndPassword(email, senhaProvisoria);
    const uid = cred.user.uid;
    await secAuth.signOut();
    await db.collection('users').doc(uid).set({
      uid, matricula: String(matricula), nome, role, ativo: true,
      pontos: 0, criadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });
    return uid;
  },
  async atualizar(uid, dados) {
    await db.collection('users').doc(uid).update(dados);
  },
  async desativar(uid, ativo) {
    await db.collection('users').doc(uid).update({ ativo });
  },
  async somarPontos(uid, delta) {
    await db.collection('users').doc(uid).update({
      pontos: firebase.firestore.FieldValue.increment(delta)
    });
  }
};

// ---------- TASKS ----------
const TasksAPI = {
  async criar(dados, autor) {
    const ref = await db.collection('tasks').add({
      os: dados.os || null,
      titulo: dados.titulo,
      descricao: dados.descricao || '',
      prioridade: Number(dados.prioridade) || 2,
      prazo: dados.prazo ? firebase.firestore.Timestamp.fromDate(new Date(dados.prazo)) : null,
      colaboradorUid: dados.colaboradorUid || null,
      colaboradorNome: dados.colaboradorNome || 'A definir',
      colaboradorMatricula: dados.colaboradorMatricula || null,
      status: STATUS.PENDENTE,
      observacoes: [],
      fotos: [],
      historico: [{
        de: null, para: STATUS.PENDENTE, por: autor?.nome || 'Sistema',
        data: new Date().toISOString(), obs: 'Tarefa criada'
      }],
      pontosAtribuidos: false,
      criadoPor: autor?.nome || 'Sistema',
      criadoEm: firebase.firestore.FieldValue.serverTimestamp(),
      atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });
    if (dados.colaboradorUid) {
      await NotificationsAPI.criar({
        destinatarioUid: dados.colaboradorUid,
        tipo: 'nova_tarefa',
        titulo: 'Nova tarefa atribuída',
        mensagem: dados.titulo,
        tarefaId: ref.id
      });
    }
    return ref.id;
  },
  async listarTodas() {
    const snap = await db.collection('tasks').orderBy('criadoEm', 'desc').get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async listarPorColaborador(uid) {
    const snap = await db.collection('tasks').where('colaboradorUid', '==', uid).get();
    const arr = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    arr.sort((a, b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0));
    return arr;
  },
  async obter(id) {
    const doc = await db.collection('tasks').doc(id).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  },
  async atualizarCampos(id, campos) {
    await db.collection('tasks').doc(id).update({
      ...campos, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });
  },
  async mudarStatus(id, novoStatus, autor, obsTexto) {
    const tarefa = await this.obter(id);
    if (!tarefa) return;
    const historicoItem = {
      de: tarefa.status, para: novoStatus, por: autor?.nome || 'Sistema',
      data: new Date().toISOString(), obs: obsTexto || ''
    };
    await db.collection('tasks').doc(id).update({
      status: novoStatus,
      historico: firebase.firestore.FieldValue.arrayUnion(historicoItem),
      atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });

    // Gamificação + notificações em transições-chave
    if (novoStatus === STATUS.APROVADA && !tarefa.pontosAtribuidos && tarefa.colaboradorUid) {
      const atrasada = situacaoPrazo(tarefa.prazo, STATUS.ANDAMENTO) === 'late';
      let pts = atrasada ? PONTOS.CONCLUIDA_ATRASADA : PONTOS.CONCLUIDA_NO_PRAZO;
      if (Number(tarefa.prioridade) === 1) pts += PONTOS.PRIORIDADE_1_BONUS;
      await UsersAPI.somarPontos(tarefa.colaboradorUid, pts);
      await db.collection('tasks').doc(id).update({ pontosAtribuidos: true, pontosGanhos: pts });
      await NotificationsAPI.criar({
        destinatarioUid: tarefa.colaboradorUid, tipo: 'aprovacao',
        titulo: 'Tarefa aprovada ✅', mensagem: `${tarefa.titulo} (+${pts} pts)`, tarefaId: id
      });
    }
    if (novoStatus === STATUS.REPROVADA && tarefa.colaboradorUid) {
      await UsersAPI.somarPontos(tarefa.colaboradorUid, PONTOS.REPROVADA);
      await NotificationsAPI.criar({
        destinatarioUid: tarefa.colaboradorUid, tipo: 'reprovacao',
        titulo: 'Tarefa reprovada ❌', mensagem: `${tarefa.titulo} — ${obsTexto || 'ver detalhes'}`, tarefaId: id
      });
    }
    if (novoStatus === STATUS.AGUARDANDO) {
      // colaborador concluiu -> avisa admins
      const admins = await db.collection('users').where('role', '==', 'admin').get();
      await Promise.all(admins.docs.map(a => NotificationsAPI.criar({
        destinatarioUid: a.id, tipo: 'aguardando_aprovacao',
        titulo: 'Tarefa aguardando aprovação', mensagem: tarefa.titulo, tarefaId: id
      })));
    }
  },
  async reatribuir(id, { colaboradorUid, colaboradorNome, colaboradorMatricula }, autor) {
    await db.collection('tasks').doc(id).update({
      colaboradorUid, colaboradorNome, colaboradorMatricula,
      historico: firebase.firestore.FieldValue.arrayUnion({
        de: 'reatribuicao', para: colaboradorNome, por: autor?.nome || 'Sistema',
        data: new Date().toISOString(), obs: `Reatribuída para ${colaboradorNome}`
      }),
      atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });
    if (colaboradorUid) {
      await NotificationsAPI.criar({
        destinatarioUid: colaboradorUid, tipo: 'nova_tarefa',
        titulo: 'Tarefa atribuída a você', mensagem: '', tarefaId: id
      });
    }
  },
  async adicionarObservacao(id, texto, autor) {
    await db.collection('tasks').doc(id).update({
      observacoes: firebase.firestore.FieldValue.arrayUnion({
        texto, autor: autor?.nome || 'Sistema', data: new Date().toISOString()
      }),
      atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });
  },
  async excluir(id) {
    await db.collection('tasks').doc(id).delete();
  },
  // Verifica tarefas com prazo próximo (vence hoje) ou atrasadas e dispara
  // notificações únicas (usa flags para não notificar duas vezes a mesma tarefa).
  async verificarNotificacoesPrazo(tasks) {
    for (const t of tasks) {
      if (!t.prazo || !t.colaboradorUid) continue;
      if (![STATUS.PENDENTE, STATUS.ANDAMENTO].includes(t.status)) continue;
      const sit = situacaoPrazo(t.prazo, t.status);
      if (sit === 'today' && !t.notifPrazoEnviada) {
        await NotificationsAPI.criar({
          destinatarioUid: t.colaboradorUid, tipo: 'prazo_proximo',
          titulo: 'Prazo vence hoje ⏰', mensagem: t.titulo, tarefaId: t.id
        });
        await db.collection('tasks').doc(t.id).update({ notifPrazoEnviada: true });
      }
      if (sit === 'late' && !t.notifAtrasoEnviada) {
        await NotificationsAPI.criar({
          destinatarioUid: t.colaboradorUid, tipo: 'atraso',
          titulo: 'Tarefa atrasada 🔴', mensagem: t.titulo, tarefaId: t.id
        });
        await db.collection('tasks').doc(t.id).update({ notifAtrasoEnviada: true });
      }
    }
  },

  async uploadFoto(taskId, file) {
    const path = `tarefas/${taskId}/${Date.now()}_${file.name}`;
    const ref = storage.ref().child(path);
    await ref.put(file);
    const url = await ref.getDownloadURL();
    const fotoObj = { url, path, nome: file.name };
    await db.collection('tasks').doc(taskId).update({
      fotos: firebase.firestore.FieldValue.arrayUnion(fotoObj)
    });
    return fotoObj;
  },
  async removerFoto(taskId, fotoObj) {
    try { await storage.ref().child(fotoObj.path).delete(); } catch (e) { /* ignora */ }
    await db.collection('tasks').doc(taskId).update({
      fotos: firebase.firestore.FieldValue.arrayRemove(fotoObj)
    });
  }
};

// ---------- NOTIFICATIONS ----------
const NotificationsAPI = {
  async criar({ destinatarioUid, tipo, titulo, mensagem, tarefaId }) {
    await db.collection('notifications').add({
      destinatarioUid, tipo, titulo, mensagem, tarefaId: tarefaId || null,
      lida: false, criadoEm: firebase.firestore.FieldValue.serverTimestamp()
    });
  },
  async listarPorUsuario(uid, limite = 30) {
    const snap = await db.collection('notifications')
      .where('destinatarioUid', '==', uid).limit(limite).get();
    const arr = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    arr.sort((a, b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0));
    return arr;
  },
  async marcarLida(id) {
    await db.collection('notifications').doc(id).update({ lida: true });
  },
  async marcarTodasLidas(uid) {
    const snap = await db.collection('notifications').where('destinatarioUid', '==', uid).where('lida', '==', false).get();
    const batch = db.batch();
    snap.docs.forEach(d => batch.update(d.ref, { lida: true }));
    await batch.commit();
  }
};

// ---------- ESCALA DE FOLGA ----------
const EscalaAPI = {
  async obterMes(mes) {
    const doc = await db.collection('escalaFolga').doc(mes).get();
    return doc.exists ? doc.data() : null;
  },
  async salvarMes(mes, dados) {
    await db.collection('escalaFolga').doc(mes).set(dados, { merge: true });
  },
  async listarMeses() {
    const snap = await db.collection('escalaFolga').get();
    return snap.docs.map(d => d.id).sort();
  },
  // Retorna true se o colaborador está de folga numa data específica (YYYY-MM-DD)
  async estaDeFolga(matricula, dataISO) {
    const mes = dataISO.slice(0, 7);
    const doc = await this.obterMes(mes);
    if (!doc || !doc.dados || !doc.dados[matricula]) return false;
    const dia = parseInt(dataISO.slice(8, 10), 10);
    return doc.dados[matricula][dia - 1] === 'F';
  }
};

// ---------- IMPORTAÇÃO INICIAL (SEED) ----------
const ImportAPI = {
  async importarTudo(onProgress) {
    const log = (msg) => { if (onProgress) onProgress(msg); };
    const usersExistentes = await UsersAPI.listar();
    const matriculasExistentes = new Set(usersExistentes.map(u => u.matricula));

    // 1) Colaboradores
    log(`Importando ${SEED_DATA.colaboradores.length} colaboradores...`);
    const matriculaParaUid = {};
    usersExistentes.forEach(u => { matriculaParaUid[u.matricula] = u.uid; });
    for (const c of SEED_DATA.colaboradores) {
      if (matriculasExistentes.has(c.matricula)) continue;
      try {
        const uid = await UsersAPI.criarColaborador({ matricula: c.matricula, nome: c.nome });
        matriculaParaUid[c.matricula] = uid;
        log(`Colaborador criado: ${c.nome} (matrícula ${c.matricula})`);
      } catch (e) {
        log(`Aviso: não foi possível criar ${c.nome} (${e.message})`);
      }
    }

    // 2) Escala de folga
    log('Importando escala de folga...');
    for (const [mes, sched] of Object.entries(SEED_DATA.escalaFolga)) {
      await EscalaAPI.salvarMes(mes, {
        mes, titulo: sched.titulo, diasNoMes: sched.diasNoMes, dados: sched.data
      });
    }
    log('Escala de folga importada.');

    // 3) Tarefas pendentes da planilha
    log(`Importando ${SEED_DATA.tarefasPendentes.length} tarefas pendentes...`);
    const existentes = await TasksAPI.listarTodas();
    const osExistentes = new Set(existentes.map(t => t.os).filter(Boolean));
    for (const t of SEED_DATA.tarefasPendentes) {
      if (t.os && osExistentes.has(t.os)) continue;
      const uid = t.matricula ? matriculaParaUid[t.matricula] : null;
      await TasksAPI.criar({
        os: t.os,
        titulo: t.descricao.length > 80 ? t.descricao.slice(0, 80) + '…' : t.descricao,
        descricao: t.descricao,
        prioridade: 2,
        prazo: null,
        colaboradorUid: uid || null,
        colaboradorNome: t.colaboradorNome || 'A definir',
        colaboradorMatricula: t.matricula || null
      }, { nome: 'Importação inicial' });
    }
    log('Importação concluída.');
    await db.collection('config').doc('geral').set({ seedImportado: true, importadoEm: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
  }
};
