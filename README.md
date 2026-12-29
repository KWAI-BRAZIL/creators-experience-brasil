# Creators Brasil Experience 2027

## Versão atual: aplicação completa

O código atual do evento está em [`sites-app/`](sites-app/README.md). Inclui landing page, cadastro obrigatório antes do pagamento, painel protegido, afiliados, links personalizados, rastreamento de cliques, comissões e migrações do banco D1.

- [Documentação da aplicação](sites-app/README.md)
- [Site publicado](https://creatorsbrasilexperience.frillychick32.chatgpt.site/)
- [Painel administrativo](https://creatorsbrasilexperience.frillychick32.chatgpt.site/creatorsbradmin)

Para validar a aplicação, execute `cd sites-app && npm test`. A versão atual exige backend Cloudflare Worker/D1 e configuração de segredos de runtime; não é uma aplicação HTML puramente estática.

## Exportação estática anterior (legado)

Os arquivos `index.html`, `assets/`, `_redirects` e `vercel.json` da raiz foram mantidos para preservar o histórico e evitar alterar uma eventual publicação estática existente. Eles não incluem as proteções e integrações da versão atual. **Não utilize a versão estática antiga para receber novas inscrições/pagamentos.** Para isso, use o Site publicado ou configure o backend atualizado.

O repositório é público. Não foram exportadas senhas, sessões, dados do banco de produção nem os valores de pagamento da versão atual. O Pix e a confirmação do repasse permanecem manuais.

O projeto estático Vercel redireciona `/creatorsbradmin` (e `/admin`) ao painel protegido hospedado no ChatGPT Sites. Esse redirecionamento não transfere o backend nem mantém o domínio Vercel na barra de endereços.

### Links de afiliados

O domínio https://creatorsexperiencebrasil.site/ redireciona os seis nomes de afiliados especiais e os códigos `CBE-` para o backend original, preservando a rota de indicação. O painel e os links gerados usam o domínio personalizado; o banco e a autenticação continuam no ChatGPT Sites.
