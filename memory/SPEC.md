# Lumina Livros — especificação viva

## O que o app faz
Biblioteca pessoal colorida para acompanhar livros não lidos, leituras atuais e concluídas, progresso por página, citações e desafios mensais por páginas e tema. Inclui busca/importação de metadados pelo Google Books e um gerador de card pronto para compartilhar no Instagram; publicação automática no Instagram fica fora do MVP.

## Dados
- `books`: usuário, título, autor, capa, páginas, gênero, status, página atual, progresso e timestamps.
- `quotes`: usuário, livro, texto, página, tags, favorito e timestamp.
- `challenges`: usuário, mês, tema, meta de páginas, páginas lidas e cor de destaque.

## Fluxos principais
1. Usuário entra por Clerk com e-mail/senha ou Google.
2. Dashboard mostra leitura atual, estatísticas, desafio do mês, citações e card compartilhável.
3. Minha estante busca no Google Books ou cadastra manualmente, filtra por status e acompanha progresso.
4. Desafios permite trocar tema e meta de páginas.
5. Citações permite salvar, buscar, favoritar e remover frases ligadas a livros.

## Autorização
Clerk gerenciado pela Emergent. Todas as rotas de livros, desafios e citações exigem o token Clerk e filtram por `user_id`; não há contas seedadas nem senha de demonstração.