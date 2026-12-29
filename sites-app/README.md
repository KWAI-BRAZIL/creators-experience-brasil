# Creators Brasil Experience 2027 — aplicação atual

Snapshot da versão publicada em ChatGPT Sites, commit de origem `5493ade0f1b3030f3465f73dd04c30c3401cfd0b`.

## Estrutura

- `web/`: página do evento, checkout condicionado à inscrição, login e painel administrativo.
- `worker/`: API, proteção do painel, cadastro, pagamento, afiliação e os seis links especiais.
- `drizzle/`: migrações D1 (inscrições, cliques, sessões, recuperação e links especiais).
- `scripts/`: geração do Worker, build, validação e testes.
- `.openai/hosting.json`: manifesto do Site original; reutilize somente com autorização para o projeto.

## Desenvolver e testar

Requisitos: Python 3, Bash, Node.js 22.13+ com `node:sqlite` disponível. Não há dependências npm externas.

```sh
npm test
```

O build gera `dist/server/index.js` com o Worker ESM e as migrações de banco. Os testes usam banco SQLite em memória, dados de teste e Pix fictício.

## Hospedagem e configuração

O código usa Cloudflare Workers/D1. A autenticação administrativa valida o e-mail e o verificador de senha no servidor e usa uma sessão HTTP-only, Secure e SameSite=Strict. Não publique como HTML estático. Uma migração para Vercel ou outro provedor exige adaptar a camada de dados e os controles de segurança.

Configure o banco D1 com binding `DB` e aplique as migrações em ordem. Configure os segredos de runtime indicados em `.env.example`:

- `ADMIN_EMAIL`: variável de configuração legada (não é exigida para o login administrativo).
- `ADMIN_LOGIN_EMAIL`: e-mail do login administrativo.
- `ADMIN_PASSWORD_VERIFIER`: verificador no formato `saltHex:hashHex`, PBKDF2-SHA256, 100.000 iterações, salt aleatório de 16 bytes, hash de 32 bytes. Não armazene a senha em texto puro.
- `PAYMENT_EMAIL`, `PAYMENT_PAYLOAD`, `PAYMENT_QR_BASE64`: dados Pix e conteúdo PNG em base64 (sem prefixo `data:`), configurados apenas no servidor.

**Exportação para repositório público:** os dados reais de Pix foram removidos deste snapshot e substituídos por variáveis de runtime. A versão publicada no ChatGPT Sites continua com a sua configuração existente; nenhum dado de produção, sessão, senha ou chave de acesso ao banco foi exportado.

O ingresso duplo do primeiro lote custa R$ 97,00; comissão de R$ 48,50 por venda indicada elegível. Confirmação do Pix e registro de repasse são manuais. Afiliados especiais não exigem compra própria e têm URLs de nome e rastreamento individual.

## URL

A aplicação publicada usa https://creatorsbrasilexperience.frillychick32.chatgpt.site/ e o domínio público https://creatorsexperiencebrasil.site/. O projeto Vercel encaminha as rotas públicas de inscrição, checkout e indicação ao mesmo Worker/D1. Apenas o painel redireciona ao host original, para manter a sessão administrativa no mesmo host que seu backend. Nenhum dado Pix é entregue antes de um cadastro válido; cada inscrição recebe um código aleatório emitido no servidor. A mesma inscrição mantém o código ao recarregar. Para outra pessoa no mesmo navegador, use "Cadastrar outra pessoa"; o código anterior continua válido.

A página Vercel é compilada na raiz do repositório e exclui fontes administrativas, arquivos Pix e segredos da saída pública.

## Afiliados VIP

A migração `0004_vip_affiliates.sql` adiciona os VIPs criados no painel, sem substituir os seis links especiais já existentes. Slugs exclusivos, validação e comissões no servidor. Os links preservam os cliques e a atribuição automática, sem exibir o campo de indicação no formulário.

## Ingresso Área VIP

A modalidade VIP é individual, custa R$ 297,00 e tem 10 vagas no total (pendentes ou confirmadas). O cadastro reserva a vaga; cancelamentos liberam vagas após a equipe conciliar o pagamento. O Pix é separado por modalidade e só é entregue após o cadastro. O preço e a modalidade da inscrição são preservados nas tentativas repetidas. A comissão de 50% é aplicada a vendas elegíveis confirmadas: R$ 48,50 pelo ingresso duplo e R$ 148,50 pelo VIP. No runtime portátil, configure PAYMENT_VIP_PAYLOAD e PAYMENT_VIP_QR_BASE64 como segredos para usar o Pix VIP.

## Links de indicação personalizados

Novos cadastros recebem um slug imutável de primeiro nome e sobrenome (sem acentos; sufixos numéricos em caso de conflito). O código interno permanece como identificador único de cliques, indicações e comissões. Links antigos e links VIP continuam funcionando; aliases de novas inscrições também são exibidos no painel e exportados no CSV.

Os links antigos são preenchidos pelo backend em lotes limitados, sem apagar registros ou alterar códigos internos. Vinculações a um afiliado VIP existente exigem aprovação explícita de uma inscrição específica. O painel consolida os cliques e indicações do código anterior na identidade VIP. As aprovações de produção ficam apenas na configuração privada do Worker, não no repositório público.

Links sem hífen (por exemplo, /nomesobrenome) redirecionam para o slug oficial somente se houver um único afiliado correspondente. O redirecionamento preserva UTMs e a atribuição; links ambíguos ou inexistentes retornam uma página de orientação, sem creditar outro afiliado.
