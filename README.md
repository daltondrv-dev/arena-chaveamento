# Arena | Gerador de chaveamento

Aplicação de eliminação simples para 2 a 32 inscritos, desenvolvida com HTML, CSS e JavaScript puro. Cada inscrição pode representar uma pessoa ou uma dupla.

## Experimente

Abra `index.html` e escolha **Experimentar com 10 equipes**. A chave tem 16 vagas: quatro equipes disputam duas partidas iniciais e seis avançam diretamente às quartas. Clique nos vencedores para jogar até a Grande Final. Corrigir um resultado reabre os confrontos que dependem dele.

Para montar seu próprio torneio, cadastre os participantes na tela inicial e clique em **Encerrar Inscrições e Sortear**. Os dados ficam na memória da página durante a sessão.

## Como funciona

- **Sorteio** — Fisher–Yates embaralha uma cópia das inscrições. A distribuição das vagas separa os byes entre os lados da chave.
- **Estado** — cada partida referencia as partidas que lhe fornecem vencedores. A propagação distingue um bye de um adversário ainda indefinido.
- **Interface** — duas sequências de colunas Flexbox convergem para a final. Bordas CSS ligam os confrontos. Em telas menores, a árvore permite rolagem horizontal.

## Arquivos

| Arquivo | Responsabilidade |
| --- | --- |
| `index.html` | Formulário, inscrições e região do torneio |
| `style.css` | Layout responsivo, estados visuais e conectores |
| `script.js` | Modelo do torneio, eventos e renderização |
