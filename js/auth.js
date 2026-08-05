// =============================================================================
// auth.js — Login por matrícula, controle de sessão e roteamento por papel
// =============================================================================

const AuthAPI = {
  async login(matricula, senha) {
    // Administradores criados via setup.html usam e-mail próprio;
    // colaboradores usam a matrícula, convertida para e-mail interno.
    const email = matricula.includes('@') ? matricula.trim() : matriculaParaEmail(matricula);
    const cred = await auth.signInWithEmailAndPassword(email, senha);
    const perfil = await UsersAPI.obter(cred.user.uid);
    if (!perfil) {
      await auth.signOut();
      throw new Error('Usuário sem perfil cadastrado. Contate o administrador.');
    }
    if (perfil.ativo === false) {
      await auth.signOut();
      throw new Error('Seu acesso está desativado. Contate o administrador.');
    }
    return perfil;
  },
  async logout() {
    await auth.signOut();
  },
  aguardarUsuario() {
    return new Promise((resolve) => {
      const unsub = auth.onAuthStateChanged(async (user) => {
        unsub();
        if (!user) return resolve(null);
        const perfil = await UsersAPI.obter(user.uid);
        resolve(perfil);
      });
    });
  },
  async trocarSenha(novaSenha) {
    const user = auth.currentUser;
    if (!user) throw new Error('Sessão expirada.');
    await user.updatePassword(novaSenha);
  }
};

// Protege uma página exigindo papel específico. Redireciona se necessário.
async function protegerPagina(papelExigido) {
  const overlay = document.getElementById('loadingScreen');
  const perfil = await AuthAPI.aguardarUsuario();
  if (!perfil) {
    window.location.href = 'index.html';
    return null;
  }
  if (papelExigido && perfil.role !== papelExigido) {
    window.location.href = perfil.role === 'admin' ? 'admin.html' : 'colaborador.html';
    return null;
  }
  if (overlay) overlay.style.display = 'none';
  return perfil;
}
