# Sistema de Gestão de Tarefas — Manutenção Industrial (Elétrica & Cogeração)

Sistema web leve, responsivo, feito em HTML5 + CSS3 + JavaScript puro, com
Firebase (Authentication, Firestore e Storage). Já vem com os dados reais da
sua operação prontos para importar: os 17 colaboradores e a escala de folga
(ago–dez/2026) do arquivo `escala-folga-backup-2026-08-05.json`, e as 38
tarefas pendentes da planilha `PENDENCIAS_ELETRICA.xlsx`, já distribuídas
automaticamente para o colaborador correspondente sempre que o nome foi
identificado com segurança.

## 1. Estrutura do projeto

```
index.html          → tela de login (por matrícula)
setup.html           → criação do primeiro administrador (uso único)
admin.html            → painel do administrador
colaborador.html      → painel do colaborador
css/style.css         → identidade visual
js/firebase-config.js → configuração do Firebase (edite aqui)
js/db.js               → acesso a Firestore/Storage (tarefas, usuários, escala, notificações)
js/auth.js              → login/sessão
js/admin.js               → lógica do painel admin
js/colaborador.js          → lógica do painel colaborador
js/gamification.js          → ranking e medalhas
js/notifications.js          → sino de notificações e toasts
js/seed-data.js               → dados reais (colaboradores, escala, tarefas) para importação
firestore.rules / storage.rules → regras de segurança recomendadas
```

## 2. Criar e configurar o projeto Firebase

1. Acesse [console.firebase.google.com](https://console.firebase.google.com) → **Criar projeto** (o plano gratuito Spark atende bem este sistema).
2. Em **Compilação → Authentication → Sign-in method**, ative o provedor **E-mail/senha**.
3. Em **Compilação → Firestore Database**, clique em **Criar banco de dados** (modo produção, região mais próxima, ex. `southamerica-east1`).
4. Em **Compilação → Storage**, clique em **Começar** para ativar o armazenamento das fotos.
5. Em **Configurações do projeto → Geral → Seus apps**, clique no ícone `</>` para registrar um app Web e copie o objeto `firebaseConfig`.
6. Cole esse objeto em `js/firebase-config.js`, substituindo os valores de exemplo.
7. Em **Firestore Database → Regras**, cole o conteúdo de `firestore.rules` e publique.
8. Em **Storage → Regras**, cole o conteúdo de `storage.rules` e publique.

## 3. Criar o primeiro administrador

Abra `setup.html` no navegador (após publicar o site ou rodando localmente),
preencha nome, e-mail e senha, e clique em **Criar acesso de administrador**.
Essa página só funciona uma vez — depois de existir um admin, ela se bloqueia
sozinha. Por segurança, remova ou restrinja o acesso a `setup.html` após o uso
(no Netlify, basta apagar o arquivo do deploy ou movê-lo para fora da pasta publicada).

Depois disso, faça login normalmente em `index.html` com o e-mail e senha
cadastrados (o campo aceita e-mail para administradores e matrícula para
colaboradores).

## 4. Importar os dados reais (colaboradores, escala de folga e tarefas)

Já logado como administrador, vá em **Importar Dados** no menu lateral e
clique em **Executar importação**. Isso vai, de uma só vez:

- Cadastrar os 17 colaboradores da escala de folga (senha inicial = número
  da matrícula de cada um; ex.: matrícula `779` → senha `779`).
- Importar a escala de folga completa de agosto a dezembro de 2026, já
  cruzada com a distribuição de tarefas: ao criar ou reatribuir uma tarefa,
  o sistema avisa se o colaborador selecionado está de folga na data do
  prazo.
- Criar as 38 tarefas pendentes da planilha elétrica, com prioridade média
  por padrão (ajustável depois) e associadas automaticamente ao colaborador
  certo sempre que o primeiro nome bateu com um dos 17 cadastrados.

**Duas tarefas não puderam ser associadas automaticamente** porque os nomes
da planilha (`GIANNY` e `TURNO C`) não constam na lista de 17 colaboradores
da escala de folga — elas entram como "A definir" e você pode reatribuí-las
manualmente em **Tarefas**.

A importação é segura para rodar apenas uma vez: ela não duplica
colaboradores (verifica por matrícula) nem tarefas (verifica por número de OS).

## 5. Rodar localmente

Como o projeto é 100% estático, basta um servidor HTTP simples (não abra o
`index.html` direto com `file://`, pois o Firebase Auth exige `http(s)://`):

```bash
npx serve .
# ou
python3 -m http.server 8080
```

## 6. Publicar no Netlify

1. Suba esta pasta para um repositório Git (GitHub/GitLab) ou arraste a
   pasta diretamente em **Netlify → Add new site → Deploy manually**.
2. Build command: (nenhum) — Publish directory: `.` (raiz do projeto).
3. Em **Firebase Console → Authentication → Settings → Domínios autorizados**,
   adicione o domínio gerado pelo Netlify (ex. `seusite.netlify.app`).

## 7. Como funciona o fluxo de tarefas

`Pendente → Em andamento → Aguardando aprovação → Aprovada ou Reprovada`

- O colaborador só pode **iniciar** (Pendente → Em andamento) e **concluir**
  (Em andamento → Aguardando aprovação, com observações e até 10 fotos).
- O administrador **aprova** (gera pontos de gamificação) ou **reprova**
  (com motivo, o colaborador pode retomar a tarefa) tarefas aguardando
  aprovação, além de poder **reabrir**, **reatribuir**, **cancelar** ou
  **excluir** qualquer tarefa, e ver o histórico completo de cada uma.

## 8. Gamificação

- Tarefa aprovada dentro do prazo: **+15 pontos** (**+5 pontos extra** se prioridade Alta).
- Tarefa aprovada fora do prazo: **+5 pontos**.
- Tarefa reprovada: **−5 pontos**.
- Ranking geral (acumulado) e ranking mensal com medalhas 🥇🥈🥉 para o Top 3
  e lista dos 10 melhores do mês.

## 9. Notificações

Criadas automaticamente para: nova tarefa atribuída, prazo vencendo hoje,
tarefa atrasada, aprovação e reprovação. Elas aparecem no sino 🔔 do topo do
sistema (checagem de prazo/atraso ocorre a cada carregamento de página).

## 10. Próximos passos sugeridos

- Cloud Function agendada (Firebase Functions + Cloud Scheduler) para
  verificar prazos mesmo quando ninguém está com o sistema aberto, e enviar
  e-mail/push.
- Exportação de relatórios em PDF/Excel a partir do painel de Tarefas.
- Upload de escala de folga em lote (CSV) direto pela tela de Escala.
