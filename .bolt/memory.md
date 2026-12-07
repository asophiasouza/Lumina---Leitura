# Project memory

## Product intent & audience

- App "Lumina": leitura/livraria pessoal em React/Vite (`frontend/`) com backend Python (`backend/`) — não executar o servidor Python diretamente.
- Funcionalidades: biblioteca do usuário ("Minha estante") com grade de capas, detalhes por livro, citações vinculadas, edição e exclusão de livros.
- Público: leitores que catalogam seus livros e acompanham progresso (ex.: "Lendo agora").

## Brand personality & voice

- Tom em português (pt-BR), caloroso e voltado ao prazer de ler (metáforas de estante física, "lombadas").

## Visual design & UX direction

- Direção visual "estante real": prateleiras horizontais de madeira, livros em pé lado a lado.
- Extrai cor predominante da capa real (via proxy de imagens) para lombadas; texto com contraste claro/escuro adaptativo.
- Lombada: largura proporcional ao nº de páginas, título na vertical, indicador discreto de status (marcador de página para leitura em andamento).
- ~12 livros por prateleira antes de quebrar (faixa aceitável 10–15).
- Cards têm ações rápidas (editar, excluir) ao lado; detalhes abrem em diálogo/modal.
- Exclusões destrutivas sempre com confirmação ("Tem certeza que deseja excluir este livro?").
- Existe proxy de imagens no app para carregar capas.

## Decisions, constraints & rationale

- Instalar dependências do frontend a partir de `frontend/` (rodar npm na raiz causa erro); preview é gerenciado pela plataforma após `npm install`.
- Modo Estante é alternável com "Visão Capas" no topo de "Minha estante"; clique na lombada abre detalhes.
- Excluir livro remove do estado local e chama `DELETE` na API; backend também apaga citações vinculadas ao livro.
- Não há navegador disponível para QA visual — validar visual via Preview; build/typecheck usados como verificação.

## Open questions & assumptions

- Assumido que a API já expõe rota DELETE de livros e que a exclusão de citações no backend é comportamento desejado (confirmar).
- Paleta/typografia oficiais do Lumina ainda não definidas na memória — extrair de estilos existentes em futuras iterações.