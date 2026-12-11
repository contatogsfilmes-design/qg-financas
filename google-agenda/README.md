# Google Agenda no QG Finanças (Game My Life)

O que faz:
- **QG → Agenda:** os cards do kanban (download mental) e **todas as contas** do QG, de hoje até 1 ano para a frente, viram eventos. Entram os custos mensais (todo mês, respeitando o mês de início e o fim dos parcelados), as faturas de cartão (no dia de vencimento do cartão) e as pendências. Todos vão numa agenda separada chamada **Game My Life**, com alerta no celular (padrão: 30 min antes). Card sem hora entra às 09:00, e isso pode ser mudado em ⚙️. Card feito fica com ✅ e sem alerta. Card cancelado ou adiado sai da agenda.
- **Agenda → QG:** os compromissos das suas outras agendas aparecem no kanban em azul tracejado, como 📅. Eles **não** contam na ofensiva.

O QG fala com um script pequeno que roda na sua própria conta Google (Apps Script). Não precisa de servidor nem de projeto no Google Cloud.

## Ligar (uma vez, ~5 min, no PC)

1. Abra **script.google.com**, logado na conta do Google Agenda, e clique em **Novo projeto**.
2. Apague o que estiver no editor e cole todo o conteúdo de `Codigo.gs`.
3. Na linha `const CHAVE = '...'`, troque o texto pela chave (fica guardada em `yabadoo-biel/.suporte/.secrets/google-agenda-qg.txt`).
4. ⚙️ **Configurações do projeto**: em fuso horário, escolha **(GMT-03:00) São Paulo**.
5. Volte ao editor, escolha a função **autorizar** no menu de cima e clique em **▶ Executar**. O Google pede permissão: escolha a conta, depois **Avançado → Acessar projeto (não seguro)** e **Permitir**. O aviso aparece porque o script é seu e não foi publicado. A agenda "Game My Life" é criada nessa hora.
6. **Implantar → Nova implantação →** ícone de engrenagem **→ App da Web**.
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**. É o QG que chama o script, e sem a chave ele não responde nada.
   - Clique em **Implantar** e copie o **URL do app da Web**, que termina em `/exec`.
7. No QG Finanças abra **Game My Life → ⚙️ Ajustes → 📅 Google Agenda**, cole o endereço e a chave, clique em **Testar conexão** e depois em **Salvar ajustes**.

Pronto. No app do Google Agenda no celular, confira se a agenda **Game My Life** está marcada e com notificações ligadas.

## Quando sincroniza
- Ao abrir o QG, a cada mudança no jogo (uns 4 s depois) e a cada 15 min enquanto o QG estiver aberto.
- Se o QG estiver fechado, os eventos que já estão na agenda continuam avisando normalmente.

## Se mudar o Codigo.gs
Cole a versão nova e vá em **Implantar → Gerenciar implantações → ✏️ → Versão: Nova versão → Implantar**. Assim o endereço continua o mesmo.

## Cuidados
- Não edite os eventos da agenda "Game My Life" direto no Google: a próxima sincronização desfaz. Mude no QG.
- Eventos que você criar à mão nessa agenda não são tocados.
- "Pago" só vale para o mês atual (regra do QG). Os meses seguintes sempre aparecem em aberto, e a fatura de cartão só mostra o valor na próxima a vencer.
- Na primeira vez são centenas de eventos. O script cria 60 por rodada, porque o Google barra quem cria rápido demais, e o QG manda de novo a cada 20 s até terminar. Deixe o QG aberto uns minutos.
