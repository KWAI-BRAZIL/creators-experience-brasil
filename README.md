# Creators Brasil Experience 2027

## Site público e painel
- Site: https://creatorsexperiencebrasil.site/
- Painel: https://creatorsexperiencebrasil.site/creatorsbradmin
- Código do Worker/D1: [sites-app](sites-app/README.md)

O site na Vercel usa o front atualizado, sem a chave, o QR Code ou o código Pix no HTML inicial. A pessoa informa nome e WhatsApp, a API cria uma inscrição com código de afiliado exclusivo e só então libera a chave Pix, QR e link. Recarregar mantém o cadastro e o código; o botão "Cadastrar outra pessoa" inicia uma nova inscrição. A confirmação de pagamento permanece manual.

A Vercel encaminha a página e as rotas públicas específicas ao backend existente (incluindo o acesso por nome ou código de afiliado), preservando a URL do domínio e o banco único de inscrições e cliques. O painel administrativo redireciona ao host original e exige o e-mail e a senha administrativos, sem login prévio no ChatGPT. O backend público não libera operações administrativas.

## Deploy Vercel

Configure a raiz deste repositório como Root Directory. O `vercel.json` executa `node scripts/build-vercel.mjs` e publica apenas `public/`. Os arquivos estáticos legados de pagamento foram removidos da versão atual; somente o backend fornece o Pix após o cadastro. O arquivo não deve ser republicado a partir de versões anteriores.

## Validação
- `node scripts/build-vercel.mjs` — gera apenas a página pública e as cinco imagens autorizadas.
- `cd sites-app && npm test` — valida gates, códigos exclusivos, links especiais, cliques, login, comissões e CSRF usando SQLite e Pix fictício.

O código no GitHub não contém segredos de runtime nem dados do banco. O backend está hospedado no ChatGPT Sites, e não é migrado para a Vercel.

## Afiliados VIP

No painel Afiliados, a lista de cadastrados fica em ordem alfabética. O botão Cadastrar Afiliado VIP salva nome e slug exclusivo no banco. Novos links públicos são encaminhados ao Worker por uma rota dinâmica, sem novos deploys por afiliado. O formulário do participante não exibe o campo de indicação: a atribuição vem do link de entrada, conservada até o cadastro.

## Ingresso Área VIP

A modalidade VIP é individual, custa R$ 297,00 e tem 10 vagas no total (pendentes ou confirmadas). O cadastro reserva a vaga; cancelamentos liberam vagas após a equipe conciliar o pagamento. O Pix é separado por modalidade e só é entregue após o cadastro. O preço e a modalidade da inscrição são preservados nas tentativas repetidas. A comissão de 50% é aplicada a vendas elegíveis confirmadas: R$ 48,50 pelo ingresso duplo e R$ 148,50 pelo VIP. No runtime portátil, configure PAYMENT_VIP_PAYLOAD e PAYMENT_VIP_QR_BASE64 como segredos para usar o Pix VIP.

## Links de indicação personalizados

Novos cadastros recebem um slug imutável de primeiro nome e sobrenome (sem acentos; sufixos numéricos em caso de conflito). O código interno permanece como identificador único de cliques, indicações e comissões. Links antigos e links VIP continuam funcionando; aliases de novas inscrições também são exibidos no painel e exportados no CSV.

Os links antigos são preenchidos pelo backend em lotes limitados, sem apagar registros ou alterar códigos internos. Vinculações a um afiliado VIP existente exigem aprovação explícita de uma inscrição específica. O painel consolida os cliques e indicações do código anterior na identidade VIP. As aprovações de produção ficam apenas na configuração privada do Worker, não no repositório público.

Links sem hífen (por exemplo, /nomesobrenome) redirecionam para o slug oficial somente se houver um único afiliado correspondente. O redirecionamento preserva UTMs e a atribuição; links ambíguos ou inexistentes retornam uma página de orientação, sem creditar outro afiliado.
