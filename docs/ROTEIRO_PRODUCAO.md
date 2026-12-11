# Roteiro de validação em projeto Supabase separado

Use um projeto Supabase **novo, só para testes**, e dados **fictícios** (e-mails `@example.test`, telefones inventados). Nunca dados reais de clientes.

## Preparação
1. Crie o projeto; rode as migrations 0001 → 0004 (SQL Editor). Implante a função `public-booking` e defina os secrets (README §4), com as chaves de teste do Turnstile.
2. Authentication → Redirect URLs: inclua o domínio de teste + `/redefinir-senha`. Configure SMTP (ou use o Inbucket do Supabase local) para ler os e-mails.
3. Deploy de teste na Vercel (variáveis do README).

## Roteiro (marque cada item)
1. **Duas profissionais**: cadastre A ("Estúdio A") e B ("Estúdio B"); confirme o e-mail de cada uma.
2. **Isolamento**: logada como A, crie serviço, cliente e atendimento. Logada como B, confirme que não vê nada de A em Clientes, Agenda, Finanças, Portfólio e Ajustes. Em B, abra o link público de A: só serviços ativos e fotos aparecem, nunca clientes.
3. **Serviços**: em A, crie, edite preço/duração, desative (some da página pública) e tente excluir um serviço com histórico (deve ser recusado).
4. **Horários e bloqueio**: em A, confira o expediente; bloqueie um dia inteiro e um intervalo de 1 h; confirme que esses horários não aparecem no link público e que aparecem na Agenda.
5. **Reserva pública**: em janela anônima, reserve um horário (Turnstile deve aparecer). Reserve de novo o mesmo horário em outra janela: deve avisar que foi ocupado. Tente 6 reservas seguidas: a partir da sexta deve aparecer "Muitas tentativas".
6. **Confirmação**: com aprovação manual, o pedido chega como Pendente; confirme em A e veja o botão do WhatsApp com a mensagem pronta. Marque outro como Cancelado e remarque um terceiro.
7. **Pagamento**: conclua um atendimento e registre o pagamento em Finanças → "A receber". Ele sai da lista e entra no faturamento uma única vez.
8. **Receita avulsa e despesa**: registre ambas; confira lucro estimado = receitas − despesas. Troque para um mês anterior: "Hoje" e "Últimos 7 dias" não mudam.
9. **Portfólio**: envie 2 fotos, reordene, edite legenda, exclua uma; confira o link público. Tente enviar arquivo > 5 MB ou não-imagem (deve ser recusado).
10. **Recuperação de senha**: "Esqueci a senha" → e-mail → link → nova senha com confirmação → login com a nova senha. Reabra o mesmo link depois de usado: deve mostrar link inválido.
11. **Celular real**: repita 5 e 6 em um smartphone e instale o PWA.
12. **Segurança**: no navegador de B, chame `rpc('create_public_booking', …)` pelo console com a chave anon: deve retornar "permission denied". Abra o console e confira que não há erros durante todo o roteiro.

## Antes de ir para produção
Rode `npm test` (com `DATABASE_URL` do projeto de testes) e `npm run test:e2e`; todos os itens acima devem estar marcados.
