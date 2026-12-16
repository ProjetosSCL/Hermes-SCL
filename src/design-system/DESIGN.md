# Hermes SCL — padrões de interface

O Hermes usa o tema Stone **Vidro** como aparência padrão. O nome é mantido por compatibilidade; as superfícies principais são claras e opacas o suficiente para manter contraste sobre o fundo verde névoa.

## Princípios

- Preserve o fundo verde névoa e use o verde escuro da marca nos destaques e ações principais.
- Use cartões brancos com borda verde neutra, raio de 24 px e sombra leve para agrupar conteúdo relacionado.
- Mantenha títulos, espaçamento, estados vazios e controles previsíveis entre módulos.
- Reserve superfícies escuras para heróis e momentos de destaque, sem alternar estilos dentro da mesma tela.
- Prefira componentes e tokens existentes antes de criar estilos locais. Evite `transition-all`; respeite `prefers-reduced-motion`.

## Marcadores compartilhados

- `data-st="hero"`: faixa de destaque verde escura com texto claro.
- `data-st="card"`: superfície principal branca, borda neutra e sombra leve.
- `data-st="franchise-card"`, `data-st="agent-card"` e `data-st="franchise-table"`: cartões e tabelas da administração, usando a mesma superfície principal.
- `data-st="workspace"`: largura e margens do conteúdo principal.

As regras do tema Vidro estão em `theme-vidro.css`; a paleta e a tipografia base ficam nos demais arquivos deste diretório. O tema aplica o mesmo tratamento aos cartões brancos grandes dentro do workspace, inclusive nas páginas de Performance. Para novos módulos, use os marcadores acima quando o conteúdo tiver o mesmo papel visual.
