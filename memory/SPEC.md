# Lumina Livros — especificação viva

## O que o app faz
Biblioteca pessoal colorida para acompanhar livros não lidos, leituras atuais e concluídas, progresso por página, citações e desafios mensais por páginas e tema. Inclui busca/importação de metadados pelo Google Books com `country=BR` para egressos sem geolocalização, priorizando português (`langRestrict=pt`; se vierem menos de 3 resultados, uma segunda busca sem filtro de idioma completa a lista, sem duplicatas, até 8 itens), fallback automático para Open Library quando o Google responde com erro/timeout e um gerador de card para Stories (sem integração com a API do Instagram).

## Progresso de leitura
Componente `ProgressControl` (Painel e cards da Estante, exceto concluídos): botões −1/+1 (step=1) ajustam um rascunho, e um campo numérico aceita a página exata; Salvar ou Enter grava via `POST /api/books/{id}/progress`. O backend limita a página entre 0 e o total, muda `unread`→`reading` quando página > 0 e marca `finished` ao chegar ao total.

## Card para Stories
`StoryCardDialog` renderiza um nó real de 1080×1920 (preview reduzido a 0.25) e o captura com `html-to-image` `toPng` → `card-lumina.png`. Conteúdo: capa (título/autor com mostrar/ocultar), barra de progresso + % + páginas, citação opcional (digitada ou escolhida entre as citações salvas do livro). Fundos: cores da capa (degradê dos tons dominantes do terço de cima e de baixo da capa), preto (texto branco), branco (texto preto), transparente (PNG com alfa; texto branco com sombra). As capas vêm de `GET /api/covers?url=` (autenticado), porque as capas do Google não enviam CORS; o proxy aceita só books.google.com, books.googleusercontent.com, covers.openlibrary.org e archive.org (verificados a cada redirecionamento) e pede versões maiores (Google `fife=w800-h1200`, Open Library `-L.jpg`).

## Dados
- `books`: usuário, título, autor, capa, páginas, gênero, status, página atual, progresso e timestamps.
- `quotes`: usuário, livro, texto, página, tags, favorito e timestamp.
- `books.challenge_tags`: ids dos temas de desafio do livro (vários por livro).
- `challenge_themes`: temas personalizados do usuário (`id` = `custom-<uuid>`, nome, cor).
- `challenge_prefs`: `featured_id` (tema em destaque no Painel) por usuário.
- `challenges` (legado, mensal por páginas): não é mais lido.

## Fluxos principais
1. Usuário entra por Clerk com e-mail/senha ou Google.
2. Dashboard mostra leitura atual, estatísticas, desafio do mês, citações e card compartilhável.
3. Minha estante busca no Google Books ou cadastra manualmente, filtra por status e acompanha progresso.
4. Desafios temáticos por livros concluídos, cumulativos (histórico total, nunca zeram). Escada por tema: Nível 1 = 1, 2 = 3, 3 = 7, 4 = 12, 5 = 20 livros. Temas fixos (ids estáveis em `routers/challenges.py`): Literatura Latino-Americana, Autores Negros, Escrito por Mulheres, Leituras LGBTQIA+, Romances, Distopias, Ficção Científica & Fantasia, Terror & Suspense, Clássicos, Não-Ficção, além de temas personalizados (criar/excluir; excluir remove a etiqueta dos livros). Um livro conta para cada tema marcado quando seu status é `finished`. As etiquetas são marcadas no formulário de cadastro e no diálogo de edição (lápis no card da Estante). O usuário escolhe um tema em destaque para o Painel (padrão: Latino-Americana).
5. Citações permite salvar, buscar, favoritar e remover frases ligadas a livros.

## Autorização
Clerk gerenciado pela Emergent. Todas as rotas de livros, desafios e citações exigem o token Clerk e filtram por `user_id`; não há contas seedadas nem senha de demonstração.