'use strict';

// STATE: each entry is a team (one or two people). Null slots mean byes.
const state = { entries: [], tournament: null, nextId: 1 };

// ─── MATHEMATICS AND TOURNAMENT MODEL (no DOM) ──────────────────────
function nextPowerOfTwo(count) {
  return 2 ** Math.ceil(Math.log2(count));
}

// Fisher–Yates: shuffle a copy without modifying the registration order.
function shuffle(entries, random = Math.random) {
  const result = [...entries];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function roundName(matchCount) {
  return ({ 16: 'Rodada 1', 8: 'Oitavas', 4: 'Quartas', 2: 'Semifinal', 1: 'Grande Final' })[matchCount];
}

// Recursively spread the highest seeds across halves and quarters. Since
// entrants are shuffled first, seeds represent random positions, not ranking.
// Missing seeds (> count) face entrants, never another missing seed.
function seedOrder(size) {
  let seeds = [1, 2];
  for (let width = 4; width <= size; width *= 2) {
    seeds = seeds.flatMap(seed => [seed, width + 1 - seed]);
  }
  return seeds;
}

function createTournament(entries, random = Math.random) {
  if (entries.length < 2 || entries.length > 32) {
    throw new Error('O torneio precisa de 2 a 32 participantes.');
  }
  const size = nextPowerOfTwo(entries.length);
  const shuffled = shuffle(entries, random);
  const slots = seedOrder(size).map(seed => shuffled[seed - 1] ?? null);
  const rounds = [];
  for (let matchCount = size / 2, r = 0; matchCount >= 1; matchCount /= 2, r++) {
    rounds.push({
      id: `round-${r + 1}`, number: r + 1, name: roundName(matchCount),
      matches: Array.from({ length: matchCount }, (_, m) => ({
        id: `r${r + 1}-m${m + 1}`,
        participants: r === 0 ? slots.slice(m * 2, m * 2 + 2) : [null, null],
        sources: r === 0 ? [] : [m * 2, m * 2 + 1],
        winnerId: null, resolved: false, bye: false
      }))
    });
  }
  const tournament = { size, entrantCount: entries.length, byeCount: size - entries.length, rounds };
  propagate(tournament);
  return tournament;
}

function winnerOf(match) {
  return match.participants.find(entry => entry?.id === match.winnerId) ?? null;
}

// Feed winners into the next round. A later empty slot is pending, NOT a bye.
// When a feeder changes, invalidate the dependent result even if its old
// winner still appears in the other slot: the opponent has changed.
function propagate(tournament) {
  tournament.rounds.forEach((round, r) => {
    round.matches.forEach(match => {
      if (r > 0) {
        const previous = tournament.rounds[r - 1].matches;
        const incoming = match.sources.map(index => winnerOf(previous[index]));
        if (incoming.some((entry, i) => entry?.id !== match.participants[i]?.id)) {
          match.winnerId = null;
        }
        match.participants = incoming;
      }
      const present = match.participants.filter(Boolean);
      match.bye = r === 0 && present.length === 1;
      if (match.bye) match.winnerId = present[0].id;
      if (!present.some(entry => entry.id === match.winnerId)) match.winnerId = null;
      match.resolved = match.winnerId !== null;
    });
  });
}

function selectWinner(tournament, roundIndex, matchIndex, entryId) {
  const match = tournament.rounds[roundIndex]?.matches[matchIndex];
  if (!match || match.participants.some(entry => !entry) ||
      !match.participants.some(entry => entry.id === entryId)) return false;
  match.winnerId = entryId;
  propagate(tournament);
  return true;
}

// ─── DOM: registration, accessible buttons and mirrored bracket ─────
function initApp() {
  const $ = id => document.getElementById(id);
  const announce = message => { $('status').textContent = message; };

  function renderEntries() {
    $('entry-list').replaceChildren();
    state.entries.forEach((entry, index) => {
      const row = document.createElement('li');
      const number = document.createElement('span');
      number.className = 'entry-number';
      number.textContent = String(index + 1).padStart(2, '0');
      const name = document.createElement('span');
      name.className = 'entry-name';
      name.textContent = entry.name;
      const kind = document.createElement('span');
      kind.className = 'entry-kind';
      kind.textContent = entry.members.length === 2 ? 'Dupla' : 'Solo';
      name.append(kind);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove-button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remover ${entry.name}`);
      remove.addEventListener('click', () => {
        state.entries = state.entries.filter(item => item.id !== entry.id);
        renderEntries();
        $('name-one').focus();
        announce(`${entry.name} removido.`);
      });
      row.append(number, name, remove);
      $('entry-list').append(row);
    });
    const count = state.entries.length;
    $('clear-entries').hidden = count === 0;
    $('demo-button').hidden = count > 0;
    $('empty-roster').hidden = count > 0;
    $('entry-count').textContent = `${count} / 32`;
    $('draw-button').disabled = count < 2;
    $('add-button').disabled = count >= 32;
    $('draw-summary').textContent = count < 2 ? 'Cadastre pelo menos 2 participantes.' :
      `${count} inscritos · ${nextPowerOfTwo(count) - count} avanço(s) direto(s) por bye.`;
  }

  function renderMatch(roundIndex, matchIndex) {
    const round = state.tournament.rounds[roundIndex];
    const match = round.matches[matchIndex];
    const card = document.createElement('div');
    card.className = 'match';
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', `${round.name}, confronto ${matchIndex + 1}`);
    match.participants.forEach((entry, slot) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'competitor';
      button.id = `${match.id}-slot-${slot}`;
      const won = !!entry && entry.id === match.winnerId;
      button.classList.toggle('winner', won);
      button.disabled = !entry || match.participants.some(item => !item);
      button.setAttribute('aria-pressed', String(won));
      const label = entry?.name ?? (roundIndex === 0 ? 'BYE · avanço direto' : 'Aguardando vencedor');
      button.title = label;
      button.setAttribute('aria-label', entry ? `${label}${won ? ', vencedor' : ', selecionar vencedor'}` : label);
      const name = document.createElement('span');
      name.className = 'competitor-name';
      name.textContent = label; // User names are always text, never HTML.
      button.append(name);
      if (won) {
        const mark = document.createElement('span');
        mark.className = 'winner-mark';
        mark.textContent = match.bye ? 'BYE' : '✓';
        button.append(mark);
      }
      button.addEventListener('click', () => {
        if (selectWinner(state.tournament, roundIndex, matchIndex, entry.id)) {
          renderBracket();
          $(button.id)?.focus({ preventScroll: true });
          announce(`${entry.name} venceu em ${round.name}.`);
        }
      });
      card.append(button);
    });
    return card;
  }

  function renderColumn(roundIndex, indices, final = false) {
    const column = document.createElement('section');
    column.className = final ? 'final-column' : 'round-column';
    const title = document.createElement('h2');
    title.className = 'round-title';
    title.textContent = state.tournament.rounds[roundIndex].name;
    const matches = document.createElement('div');
    matches.className = 'round-matches';
    for (let i = 0; i < indices.length; i += 2) {
      if (indices.length === 1) matches.append(renderMatch(roundIndex, indices[i]));
      else {
        const pair = document.createElement('div');
        pair.className = 'match-pair';
        pair.append(renderMatch(roundIndex, indices[i]), renderMatch(roundIndex, indices[i + 1]));
        matches.append(pair);
      }
    }
    column.append(title, matches);
    return column;
  }

  function renderBracket() {
    const { rounds, size } = state.tournament;
    const bracket = $('bracket');
    bracket.replaceChildren();
    bracket.style.setProperty('--bracket-height', `${Math.max(220, size / 4 * 112)}px`);
    const finalIndex = rounds.length - 1;
    const sides = ['left', 'right'].map((side, sideIndex) => {
      const group = document.createElement('div');
      group.className = `bracket-side ${side}`;
      for (let r = 0; r < finalIndex; r++) {
        const half = rounds[r].matches.length / 2;
        const indices = Array.from({ length: half }, (_, i) => sideIndex * half + i);
        group.append(renderColumn(r, indices));
      }
      return group;
    });
    if (finalIndex > 0) bracket.append(sides[0]);
    bracket.append(renderColumn(finalIndex, [0], true));
    if (finalIndex > 0) bracket.append(sides[1]);
    const champion = winnerOf(rounds[finalIndex].matches[0]);
    $('champion').hidden = !champion;
    $('champion').textContent = champion ? `✦ Campeão: ${champion.name}` : '';
  }

  $('entry-mode').addEventListener('change', () => {
    const duo = $('entry-mode').value === 'duo';
    $('second-player').hidden = !duo;
    $('name-two').required = duo;
    $('name-one-label').textContent = duo ? 'Nome do primeiro participante' : 'Nome do participante';
  });

  $('entry-form').addEventListener('submit', event => {
    event.preventDefault();
    if (state.entries.length >= 32) return announce('Limite de 32 participantes atingido.');
    const duo = $('entry-mode').value === 'duo';
    const members = [$('name-one').value.trim()];
    if (duo) members.push($('name-two').value.trim());
    if (members.some(name => !name)) return announce('Preencha todos os nomes com pelo menos um caractere.');
    const entry = { id: `team-${state.nextId++}`, members, name: members.join(' / ') };
    state.entries.push(entry);
    $('name-one').value = '';
    $('name-two').value = '';
    renderEntries();
    $('name-one').focus();
    announce(`${entry.name} adicionado.`);
  });

  $('demo-button').addEventListener('click', () => {
    if (state.entries.length) return;
    const names = ['Aurora', 'Atlas', 'Cometa', 'Eclipse', 'Fênix', 'Lince', 'Nébula', 'Órbita', 'Pulso', 'Vórtice'];
    state.entries = names.map(name => ({ id: `team-${state.nextId++}`, members: [name], name }));
    renderEntries();
    $('draw-button').click();
  });

  $('draw-button').addEventListener('click', () => {
    if (state.entries.length < 2) return;
    state.tournament = createTournament(state.entries);
    $('registration').hidden = true;
    $('tournament').hidden = false;
    $('tournament-summary').textContent = `${state.entries.length} participantes · ${state.tournament.rounds.length} rodada(s) · ${state.tournament.byeCount} bye(s)`;
    renderBracket();
    $('reset-button').focus();
    announce('Chave sorteada! Os byes já avançaram automaticamente.');
  });

  $('clear-entries').addEventListener('click', () => {
    if (!window.confirm('Remover todos os participantes da lista de inscrições?')) return;
    state.entries = [];
    renderEntries();
    $('name-one').focus();
    announce('Lista de participantes limpa. As inscrições estão abertas.');
  });

  $('reset-button').addEventListener('click', () => {
    if (!window.confirm('Voltar às inscrições? O sorteio e os resultados serão apagados. A lista de participantes será mantida.')) return;
    state.tournament = null;
    $('tournament').hidden = true;
    $('registration').hidden = false;
    renderEntries();
    $('name-one').focus();
    announce('Inscrições reabertas. A lista de participantes foi mantida.');
  });
  renderEntries();
}

if (typeof document !== 'undefined') initApp();
// Optional export lets the pure model be verified with Node.js as well.
if (typeof module !== 'undefined') module.exports = { nextPowerOfTwo, shuffle, seedOrder, createTournament, selectWinner, winnerOf };
