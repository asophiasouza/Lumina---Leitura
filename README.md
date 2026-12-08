# Lumina — Estante Digital e Diário de Leitura

O **Lumina** nasceu da vontade de ter um espaço visual, leve e sem distrações para organizar minhas leituras, registrar citações marcantes e compartilhar o progresso dos livros de um jeito único.

Mais do que uma simples lista de livros, o projeto foi construído como uma aplicação completa em nuvem, pensado para funcionar de forma fluida tanto no computador quanto no celular.

**Acesse a aplicação:** [lumina-leitura.vercel.app](https://lumina-leitura.vercel.app/)

---

## O que o app web faz

* **Estante Interativa:** Organização de livros por status (*Lendo*, *Quero Ler* e *Lidos*) com visualização em capas ou lombadas.
* **Busca Automatizada e Capas Personalizadas:** Integração com APIs externas para buscar título, autor, capa e total de páginas automaticamente — com suporte para **adicionar ou substituir a foto de capa manualmente** em livros sem imagem.
* **Progresso Detalhado e Contador de Páginas:** Acompanhamento em tempo real do **total de páginas lidas**, percentual de conclusão de cada livro e metas por nível de leitura.
* **Gerador de Cards para Stories (9:16):** Criação de imagens prontas para compartilhar no Instagram, com layout refinado, paleta de cores extraída dinamicamente da capa, temas (cores da capa, preto, branco ou transparente) e suporte a citações favoritas.
* **Sincronização na Nuvem:** Autenticação rápida com Google e dados salvos por usuário, permitindo começar a leitura no PC e atualizar no celular.

---

## Destaques Técnicos e Arquitetura

Desenvolver e evoluir o Lumina envolveu resolver problemas reais de integração e compatibilidade entre dispositivos:

* **Renderização Nativa em Canvas (iOS & Desktop):** Para evitar falhas de carregamento de imagens externas (CORS e bloqueios do Safari no iOS) ao exportar o card para Stories, o gerador foi construído diretamente sobre a **HTML5 Canvas API**, desenhando tipografia, sombras, gradientes dinâmicos e capas em alta resolução (`1080x1920`) com suporte à Web Share API nativa no mobile.
* **Resiliência de Dados e Mídia:** Fluxo híbrido que combina busca automática em APIs externas com cadastro manual e upload/inserção de capas personalizadas, garantindo que nenhum livro fique incompleto na estante.
* **Arquitetura Desacoplada:** Frontend hospedado na **Vercel** comunicando-se via REST API com um backend assíncrono em **FastAPI** hospedado no **Render** e persistência em **MongoDB Atlas**.
* **Autenticação Segura:** Gerenciamento de sessão e login social integrado com **Clerk**.

---

## Stack Tecnológica

* **Frontend:** React, TypeScript, Vite, Tailwind CSS, HTML5 Canvas API
* **Backend:** Python, FastAPI, Uvicorn
* **Banco de Dados & Auth:** MongoDB Atlas, Clerk
* **Integrações:** Google Books API, Open Library API
* **Deploy:** Vercel (Frontend) & Render (Backend)

---

## Rodando o projeto localmente

### 1. Backend
```bash
cd backend
pip install -r requirements.txt
# Configure as variáveis de ambiente (.env):
# MONGO_URL, DB_NAME, CLERK_SECRET_KEY, CLERK_PUBLISHABLE_KEY, GOOGLE_BOOKS_API_KEY
uvicorn server:app --reload
```

### 2. Frontend
```bash
cd frontend
yarn install
# Configure as variáveis de ambiente (.env):
# VITE_CLERK_PUBLISHABLE_KEY, VITE_BACKEND_URL
yarn dev
```

---

*Projeto pessoal desenvolvido com foco em experiência do usuário, design editorial e engenharia web full-stack.*
