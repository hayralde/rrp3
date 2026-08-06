// =============================================================================
// CONFIGURAÇÃO DO FIREBASE
// =============================================================================
// Projeto: RRP3 (rrp3-d40a6)
//
// Ative no Firebase Console:
//      - Authentication -> Sign-in method -> "E-mail/senha" (já ativado)
//      - Firestore Database -> criar banco (já criado)
// Veja o README.md na raiz do projeto para as regras de segurança
// recomendadas do Firestore.
//
// OBS: este projeto NÃO usa o Firebase Storage (anexo de fotos foi removido
// porque exige o plano pago Blaze). Os colaboradores registram observações
// em texto normalmente.
// =============================================================================

const firebaseConfig = {
  apiKey: "AIzaSyAvt9pAk5R-oMnFVNzRxbay7enEKpRZ_0E",
  authDomain: "rrp3-d40a6.firebaseapp.com",
  projectId: "rrp3-d40a6",
  storageBucket: "rrp3-d40a6.firebasestorage.app",
  messagingSenderId: "257146887086",
  appId: "1:257146887086:web:1f908c7e842f77813ec63f"
};

// Inicialização (SDK compat, carregado via <script> nas páginas HTML)
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// Domínio interno usado para transformar "matrícula" em e-mail de login,
// já que os colaboradores da planta normalmente não possuem e-mail corporativo.
const DOMINIO_LOGIN = "matricula.sistema.local";

function matriculaParaEmail(matricula) {
  return `m${String(matricula).trim()}@${DOMINIO_LOGIN}`;
}
