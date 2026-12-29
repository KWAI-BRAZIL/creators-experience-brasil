# Creators Brasil Experience 2027

## Site público e painel
- Site: https://creatorsexperiencebrasil.site/
- Painel: https://creatorsexperiencebrasil.site/creatorsbradmin
- Código do Worker/D1: [sites-app](sites-app/README.md)

O site na Vercel usa o front atualizado, sem a chave, o QR Code ou o código Pix no HTML inicial. A pessoa informa nome e WhatsApp, a API cria uma inscrição com código de afiliado exclusivo e só então libera a chave Pix, QR e link. Recarregar mantém o cadastro e o código; o botão "Cadastrar outra pessoa" inicia uma nova inscrição. A confirmação de pagamento permanece manual.

A Vercel encaminha a página e as rotas públicas específicas ao backend existente (incluindo o acesso por nome ou código de afiliado), preservando a URL do domínio e o banco único de inscrições e cliques. O painel administrativo redireciona ao host original, exige a conta proprietária e sua senha. O backend público não libera operações administrativas.

## Deploy Vercel

Configure a raiz deste repositório como Root Directory. O `vercel.json` executa `node scripts/build-vercel.mjs` e publica apenas `public/`. Os arquivos estáticos legados de pagamento foram removidos da versão atual; somente o backend fornece o Pix após o cadastro. O arquivo não deve ser republicado a partir de versões anteriores.

## Validação
- `node scripts/build-vercel.mjs` — gera apenas a página pública e as cinco imagens autorizadas.
- `cd sites-app && npm test` — valida gates, códigos exclusivos, links especiais, cliques, login, comissões e CSRF usando SQLite e Pix fictício.

O código no GitHub não contém segredos de runtime nem dados do banco. O backend está hospedado no ChatGPT Sites, e não é migrado para a Vercel.
