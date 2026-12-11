# Nail Studio

Gestão e agendamento online para nail designers. React + TypeScript + Vite + Tailwind + Supabase (PostgreSQL, Auth, Storage, Edge Functions).

## 1. Instalar e rodar
```
npm install
cp .env.example .env   # preencha as variáveis (veja abaixo)
npm run dev            # http://localhost:5173
```
Variáveis (`.env`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (chave anon; **nunca** a service_role) e `VITE_TURNSTILE_SITE_KEY`.

## 2. Banco de dados (Supabase)
No **SQL Editor**, execute **uma única vez e nesta ordem**: `0001_schema.sql` → `0002_integrity_public.sql` → `0003_income_antiabuse.sql` → `0004_rate_limit_hardening.sql`.
Nenhuma é destrutiva, mas não rode a 0002/0003 duas vezes (elas criam funções e triggers e falharão se repetidas).
Se já aplicou algumas, rode somente as que faltam, em ordem. O bucket de imagens `media` é criado pela 0001.

## 3. Autenticação e recuperação de senha
Authentication → URL Configuration: defina **Site URL** (domínio de produção) e adicione em **Redirect URLs** `http://localhost:5173/redefinir-senha` e `https://SEU-DOMINIO/redefinir-senha`.
Fluxo: "Esqueci a senha" envia o e-mail → o link abre `/redefinir-senha` com uma sessão de recuperação (evento `PASSWORD_RECOVERY`) → nova senha + confirmação. Em produção, configure um SMTP próprio (o e-mail padrão do Supabase tem limite baixo).

## 4. Reserva pública protegida (Turnstile + limite de tentativas)
A reserva pública **não** é mais chamada direto do navegador: passa pela Edge Function `supabase/functions/public-booking`, que valida o token Turnstile na Cloudflare, limita 5 tentativas / 10 min por IP e só então grava.
1. Cloudflare → Turnstile → crie um widget para o seu domínio (site key + secret key).
2. `supabase functions deploy public-booking`
3. `supabase secrets set TURNSTILE_SECRET_KEY=... ALLOWED_ORIGIN=https://SEU-DOMINIO` (**obrigatório**, sem `*`; aceita lista separada por vírgula, ex. `https://app.com,http://localhost:5173`). Opcional: `TURNSTILE_HOSTNAMES` (por padrão, os hostnames de `ALLOWED_ORIGIN`; com as chaves de teste da Cloudflare, informe o hostname que ela devolver)
4. Coloque a site key em `VITE_TURNSTILE_SITE_KEY` (Vercel).
Chaves de teste da Cloudflare (sempre aprovam): site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`. Sem `TURNSTILE_SECRET_KEY` a função recusa tudo (falha fechada).

## 5. Testes
- `npm test` roda os testes de front-end (Vitest + Testing Library). Os testes de banco aparecem como *skipped* sem `DATABASE_URL`.
- Testes de banco: com Supabase local (`supabase start`) ou um projeto separado **de testes** (nunca produção, pois criam e apagam usuários de teste):
  `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm test`
- Em Postgres puro (sem Supabase), 16+ com a extensão `btree_gist`, aplique antes `tests/db/mock_supabase.sql` e as 3 migrations.

## 6. Produção (Vercel)
Importe o repositório (preset Vite; `vercel.json` já cobre as rotas SPA). Defina as 3 variáveis de ambiente, faça o deploy e inclua o domínio nas Redirect URLs do Supabase. O PWA é instalável, mas **exige conexão** (não funciona offline).

## 7. Testes de interface (Playwright)
`npm run test:e2e` roda `e2e/` contra um projeto Supabase **de testes** (nunca produção) com uma profissional de teste já cadastrada: `E2E_EMAIL`, `E2E_PASSWORD` (e `E2E_BASE_URL` para testar um deploy). Na primeira vez: `npx playwright install chromium`. O roteiro manual completo está em `docs/ROTEIRO_PRODUCAO.md`.
