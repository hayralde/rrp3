// =============================================================================
// CONFIGURAÇÃO DO FIREBASE
// =============================================================================
// 1. Acesse https://console.firebase.google.com e crie um projeto (gratuito).
// 2. Em "Configurações do projeto" > "Geral" > "Seus apps", crie um app Web
//    e copie o objeto de configuração para substituir o abaixo.
// 3. Ative no menu "Build":
//      - Authentication -> Sign-in method -> ative "E-mail/senha"
//      - Firestore Database -> criar banco (modo produção)
// 4. Veja o README.md na raiz do projeto para as regras de segurança
//    recomendadas do Firestore.
//
// OBS: este projeto NÃO usa o Firebase Storage (anexo de fotos foi removido
// porque exige o plano pago Blaze). Os colaboradores registram observações
// em texto normalmente.
// =============================================================================

const firebaseConfig = {
  apiKey: "COLE_AQUI_SUA_API_KEY",
  authDomain: "SEU-PROJETO.firebaseapp.com",
  projectId: "SEU-PROJETO",
  storageBucket: "SEU-PROJETO.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxxxxxx"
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
