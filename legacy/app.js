// ── State ──────────────────────────────────────────────────────────────────
const state = {
  players: [],
  settings: {
    totalGames: 8,
    courts: 1,
    battleLevelMode: true,
    avoidImbalance: true,
    avoidPartners: [],   // [{a: id, b: id}]
  },
  matches: [],
  nextId: 1,
};

let currentLevel = 4.0;
let editLevel = 4.0;
let activeScoreId = null;
let activeEditId = null;
let activeEditMatchId = null;

// ── Persistence ────────────────────────────────────────────────────────────
function save() {
  localStorage.setItem('bmt_v1', JSON.stringify(state));
}

function load() {
  try {
    const raw = localStorage.getItem('bmt_v1');
    if (raw) Object.assign(state, JSON.parse(raw));
  } catch (e) { /* ignore */ }
}

// ── Helpers ────────────────────────────────────────────────────────────────
function getPlayer(id) {
  return state.players.find(p => p.id === id);
}

function pairKey(a, b) {
  return [a, b].sort((x, y) => x - y).join('-');
}

function battleLevel(pairIds) {
  return pairIds.reduce((s, id) => s + (getPlayer(id)?.level ?? 0), 0);
}

function pairGender(pairIds) {
  const s = pairIds.map(id => getPlayer(id)?.sex);
  if (s.includes('M') && s.includes('F')) return 'mixed';
  return s.every(x => x === 'M') ? 'male' : 'female';
}

function playerName(id) {
  return getPlayer(id)?.name ?? '?';
}

// ── Tab Switching ──────────────────────────────────────────────────────────
function switchTab(name) {
  document.querySelectorAll('.tab').forEach(t =>
    t.classList.toggle('active', t.dataset.tab === name)
  );
  document.querySelectorAll('.tab-content').forEach(s =>
    s.classList.toggle('active', s.id === `tab-${name}`)
  );
  if (name === 'matches') renderMatches();
  if (name === 'rankings') renderRankings();
  if (name === 'setup') { syncSettingsUI(); renderAvoidList(); }
}

document.querySelectorAll('.tab').forEach(t =>
  t.addEventListener('click', () => switchTab(t.dataset.tab))
);

// ── Level Picker ───────────────────────────────────────────────────────────
function updateLevelDisplay() {
  document.getElementById('lv-val').textContent = currentLevel.toFixed(1);
}

document.getElementById('lv-dec').addEventListener('click', () => {
  if (currentLevel > 1.0) {
    currentLevel = Math.round((currentLevel - 0.5) * 10) / 10;
    updateLevelDisplay();
  }
});
document.getElementById('lv-inc').addEventListener('click', () => {
  if (currentLevel < 7.0) {
    currentLevel = Math.round((currentLevel + 0.5) * 10) / 10;
    updateLevelDisplay();
  }
});

// Edit modal level picker
function updateEditLevelDisplay() {
  document.getElementById('elv-val').textContent = editLevel.toFixed(1);
}

document.getElementById('elv-dec').addEventListener('click', () => {
  if (editLevel > 1.0) {
    editLevel = Math.round((editLevel - 0.5) * 10) / 10;
    updateEditLevelDisplay();
  }
});
document.getElementById('elv-inc').addEventListener('click', () => {
  if (editLevel < 7.0) {
    editLevel = Math.round((editLevel + 0.5) * 10) / 10;
    updateEditLevelDisplay();
  }
});

// Enter key on player name
document.getElementById('player-name').addEventListener('keydown', e => {
  if (e.key === 'Enter') App.addPlayer();
});
document.getElementById('edit-name').addEventListener('keydown', e => {
  if (e.key === 'Enter') App.saveEdit();
});

// ── App Object ─────────────────────────────────────────────────────────────
const App = {

  // Players ---
  showAddForm() {
    currentLevel = 4.0;
    updateLevelDisplay();
    document.getElementById('player-name').value = '';
    document.querySelector('input[name="psex"][value="M"]').checked = true;
    document.getElementById('add-player-form').classList.remove('hidden');
    document.getElementById('player-name').focus();
  },

  hideAddForm() {
    document.getElementById('add-player-form').classList.add('hidden');
  },

  addPlayer() {
    const name = document.getElementById('player-name').value.trim();
    if (!name) { alert('Please enter a player name.'); return; }
    const sex = document.querySelector('input[name="psex"]:checked').value;
    state.players.push({ id: state.nextId++, name, sex, level: currentLevel });
    save();
    this.hideAddForm();
    renderPlayers();
  },

  removePlayer(id) {
    state.players = state.players.filter(p => p.id !== id);
    state.settings.avoidPartners = state.settings.avoidPartners.filter(
      ap => ap.a !== id && ap.b !== id
    );
    save();
    renderPlayers();
  },

  openEdit(id) {
    const p = getPlayer(id);
    if (!p) return;
    activeEditId = id;
    editLevel = Number(p.level);

    document.getElementById('edit-name').value = p.name;
    document.querySelector(`input[name="esex"][value="${p.sex}"]`).checked = true;
    updateEditLevelDisplay();

    document.getElementById('edit-modal').classList.remove('hidden');
    setTimeout(() => document.getElementById('edit-name').focus(), 50);
  },

  closeEdit() {
    document.getElementById('edit-modal').classList.add('hidden');
    activeEditId = null;
  },

  saveEdit() {
    const name = document.getElementById('edit-name').value.trim();
    if (!name) { alert('Please enter a player name.'); return; }
    const sex = document.querySelector('input[name="esex"]:checked').value;

    const p = getPlayer(activeEditId);
    if (p) {
      p.name = name;
      p.sex = sex;
      p.level = editLevel;
      save();
    }
    this.closeEdit();
    renderPlayers();
  },

  // Avoid Pairs ---
  addAvoidPair() {
    const a = parseInt(document.getElementById('avoid-a').value);
    const b = parseInt(document.getElementById('avoid-b').value);
    if (!a || !b) { alert('Select two players.'); return; }
    if (a === b) { alert('Select two different players.'); return; }
    const key = pairKey(a, b);
    if (state.settings.avoidPartners.some(ap => pairKey(ap.a, ap.b) === key)) {
      alert('This pair is already in the list.');
      return;
    }
    state.settings.avoidPartners.push({ a, b });
    save();
    renderAvoidList();
  },

  removeAvoidPair(key) {
    state.settings.avoidPartners = state.settings.avoidPartners.filter(
      ap => pairKey(ap.a, ap.b) !== key
    );
    save();
    renderAvoidList();
  },

  // Match Generation ---
  generateMatches() {
    const n = parseInt(document.getElementById('total-games').value) || 8;
    const c = parseInt(document.getElementById('courts').value) || 1;
    state.settings.totalGames = n;
    state.settings.courts = c;
    state.settings.battleLevelMode = document.getElementById('opt-battle-level').checked;
    state.settings.avoidImbalance = document.getElementById('opt-avoid-imbalance').checked;
    save();

    if (state.players.length < 4) {
      alert('Need at least 4 players! Go to Players tab to add some.');
      return;
    }

    state.matches = buildSchedule();
    save();
    switchTab('matches');
  },

  confirmRegenerate() {
    if (state.matches.length > 0) {
      if (!confirm('Regenerate schedule? All entered scores will be lost.')) return;
    }
    this.generateMatches();
  },

  // Scoring ---
  openScore(matchId) {
    const m = state.matches.find(x => x.id === matchId);
    if (!m) return;
    activeScoreId = matchId;

    const n1 = m.pair1.map(playerName).join(' & ');
    const n2 = m.pair2.map(playerName).join(' & ');
    const bl1 = battleLevel(m.pair1).toFixed(1);
    const bl2 = battleLevel(m.pair2).toFixed(1);

    document.getElementById('modal-info').innerHTML =
      `<strong>Game ${m.gameNum}</strong>${state.settings.courts > 1 ? ` · Court ${m.court}` : ''}<br>
       ${n1} <small>(Lv ${bl1})</small> vs ${n2} <small>(Lv ${bl2})</small>`;

    document.getElementById('slabel-1').textContent = n1;
    document.getElementById('slabel-2').textContent = n2;
    document.getElementById('sinput-1').value = m.score1 ?? '';
    document.getElementById('sinput-2').value = m.score2 ?? '';

    document.getElementById('score-modal').classList.remove('hidden');
    setTimeout(() => document.getElementById('sinput-1').focus(), 50);
  },

  closeScore() {
    document.getElementById('score-modal').classList.add('hidden');
    activeScoreId = null;
  },

  saveScore() {
    const s1 = parseInt(document.getElementById('sinput-1').value);
    const s2 = parseInt(document.getElementById('sinput-2').value);
    if (isNaN(s1) || isNaN(s2) || s1 < 0 || s2 < 0) {
      alert('Please enter valid scores for both teams.');
      return;
    }
    const m = state.matches.find(x => x.id === activeScoreId);
    if (m) {
      m.score1 = s1;
      m.score2 = s2;
      save();
    }
    this.closeScore();
    renderMatches();
    renderRankings();
  },

  // Edit Match Players ---
  openEditMatch(id) {
    const m = state.matches.find(x => x.id === id);
    if (!m) return;
    activeEditMatchId = id;

    const opts = state.players.map(p =>
      `<option value="${p.id}">${p.name} (Lv ${Number(p.level).toFixed(1)})</option>`
    ).join('');

    const sel = (slotId, selectedId) => `
      <select id="${slotId}">${opts}</select>`;

    document.getElementById('em-game-info').textContent =
      `Game ${m.gameNum}${state.settings.courts > 1 ? ` · Court ${m.court}` : ''}`;

    const fields = ['em-p1a', 'em-p1b', 'em-p2a', 'em-p2b'];
    const values = [...m.pair1, ...m.pair2];
    fields.forEach((fid, i) => {
      document.getElementById(fid).innerHTML = opts;
      document.getElementById(fid).value = values[i];
    });

    document.getElementById('edit-match-modal').classList.remove('hidden');
  },

  closeEditMatch() {
    document.getElementById('edit-match-modal').classList.add('hidden');
    activeEditMatchId = null;
  },

  saveEditMatch() {
    const ids = ['em-p1a', 'em-p1b', 'em-p2a', 'em-p2b'].map(fid =>
      parseInt(document.getElementById(fid).value)
    );

    if (ids.some(isNaN)) { alert('Please select a player for every slot.'); return; }
    if (new Set(ids).size < 4) { alert('Each slot must have a different player.'); return; }

    const m = state.matches.find(x => x.id === activeEditMatchId);
    if (m) {
      m.pair1 = [ids[0], ids[1]];
      m.pair2 = [ids[2], ids[3]];
      save();
    }
    this.closeEditMatch();
    renderMatches();
  },

  // Reorder games ---
  moveGame(gameNum, direction) {
    const gameNums = [...new Set(state.matches.map(m => m.gameNum))].sort((a, b) => a - b);
    const idx = gameNums.indexOf(gameNum);
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= gameNums.length) return;
    const swapNum = gameNums[swapIdx];

    state.matches.forEach(m => {
      if (m.gameNum === gameNum) m.gameNum = swapNum;
      else if (m.gameNum === swapNum) m.gameNum = gameNum;
    });

    save();
    renderMatches();
  },
};

// ── Matching Algorithm ─────────────────────────────────────────────────────
function buildSchedule() {
  const { players, settings } = state;
  const { totalGames, courts, battleLevelMode, avoidImbalance, avoidPartners } = settings;

  const matches = [];
  const played = {};
  players.forEach(p => played[p.id] = 0);

  const avoidSet = new Set(avoidPartners.map(ap => pairKey(ap.a, ap.b)));

  function isAvoided(a, b) {
    return avoidSet.has(pairKey(a, b));
  }

  function pickFour() {
    // Sort players by number of games played, break ties randomly
    const sorted = [...players].sort((a, b) =>
      (played[a.id] - played[b.id]) || (Math.random() - 0.5)
    );

    if (sorted.length < 4) return null;

    if (avoidImbalance) {
      // Try to pull 2M + 2F from the fairest-played pool
      const minPlayed = played[sorted[0].id];
      const eligible = sorted.filter(p => played[p.id] <= minPlayed + 2);
      const M = eligible.filter(p => p.sex === 'M');
      const F = eligible.filter(p => p.sex === 'F');
      if (M.length >= 2 && F.length >= 2) {
        return [M[0], M[1], F[0], F[1]];
      }
    }

    return sorted.slice(0, 4);
  }

  function bestPairing(four) {
    const [a, b, c, d] = four;
    const options = [
      { pair1: [a.id, b.id], pair2: [c.id, d.id] },
      { pair1: [a.id, c.id], pair2: [b.id, d.id] },
      { pair1: [a.id, d.id], pair2: [b.id, c.id] },
    ];

    // Remove options that violate avoid-partner rules
    const valid = options.filter(o =>
      !isAvoided(o.pair1[0], o.pair1[1]) &&
      !isAvoided(o.pair2[0], o.pair2[1])
    );
    const pool = valid.length > 0 ? valid : options;

    let best = pool[0];
    let bestScore = Infinity;

    for (const o of pool) {
      let score = 0;

      // Penalise large battle-level gap between the two pairs
      if (battleLevelMode) {
        score += Math.abs(battleLevel(o.pair1) - battleLevel(o.pair2)) * 10;
      }

      // Heavy penalty for all-male vs all-female
      if (avoidImbalance) {
        const g1 = pairGender(o.pair1);
        const g2 = pairGender(o.pair2);
        if ((g1 === 'male' && g2 === 'female') || (g1 === 'female' && g2 === 'male')) {
          score += 200;
        }
      }

      if (score < bestScore) { bestScore = score; best = o; }
    }

    return best;
  }

  for (let game = 1; game <= totalGames; game++) {
    for (let court = 1; court <= courts; court++) {
      const four = pickFour();
      if (!four) continue;

      const { pair1, pair2 } = bestPairing(four);

      matches.push({
        id: matches.length + 1,
        gameNum: game,
        court,
        pair1,
        pair2,
        score1: null,
        score2: null,
      });

      four.forEach(p => played[p.id]++);
    }
  }

  return matches;
}

// ── Render Functions ────────────────────────────────────────────────────────
function renderPlayers() {
  const grid = document.getElementById('players-grid');
  const noMsg = document.getElementById('no-players');
  const count = document.getElementById('player-count');

  if (state.players.length === 0) {
    grid.innerHTML = '';
    noMsg.classList.remove('hidden');
    count.textContent = '';
  } else {
    noMsg.classList.add('hidden');
    const M = state.players.filter(p => p.sex === 'M').length;
    const F = state.players.filter(p => p.sex === 'F').length;
    count.textContent = `${state.players.length} total · ${M}M ${F}F`;

    grid.innerHTML = state.players.map(p => `
      <div class="player-card ${p.sex === 'M' ? 'male' : 'female'}">
        <button class="p-remove" onclick="App.removePlayer(${p.id})" title="Remove">✕</button>
        <div class="p-icon">${p.sex === 'M' ? '🧑' : '👩'}</div>
        <div class="p-name">${p.name}</div>
        <div class="p-level">Level ${Number(p.level).toFixed(1)}</div>
        <button class="p-edit" onclick="App.openEdit(${p.id})" title="Edit">✏️ Edit</button>
      </div>
    `).join('');
  }

  // Refresh avoid-pair dropdowns
  const opts = ['<option value="">— select —</option>',
    ...state.players.map(p => `<option value="${p.id}">${p.name}</option>`)
  ].join('');
  document.getElementById('avoid-a').innerHTML = opts;
  document.getElementById('avoid-b').innerHTML = opts;
}

function renderAvoidList() {
  const list = document.getElementById('avoid-list');
  if (state.settings.avoidPartners.length === 0) {
    list.innerHTML = '<p class="hint" style="margin-top:0.5rem;margin-bottom:0">None added yet.</p>';
    return;
  }
  list.innerHTML = state.settings.avoidPartners.map(ap => {
    const key = pairKey(ap.a, ap.b);
    return `<div class="avoid-item">
      <span>${playerName(ap.a)} + ${playerName(ap.b)}</span>
      <button class="btn btn-danger" onclick="App.removeAvoidPair('${key}')">Remove</button>
    </div>`;
  }).join('');
}

function syncSettingsUI() {
  document.getElementById('total-games').value = state.settings.totalGames;
  document.getElementById('courts').value = state.settings.courts;
  document.getElementById('opt-battle-level').checked = state.settings.battleLevelMode;
  document.getElementById('opt-avoid-imbalance').checked = state.settings.avoidImbalance;
}

function renderMatches() {
  const list = document.getElementById('matches-list');
  const noMsg = document.getElementById('no-matches');

  if (state.matches.length === 0) {
    list.innerHTML = '';
    noMsg.classList.remove('hidden');
    return;
  }

  noMsg.classList.add('hidden');

  // Group by game number, sorted
  const groups = {};
  state.matches.forEach(m => {
    if (!groups[m.gameNum]) groups[m.gameNum] = [];
    groups[m.gameNum].push(m);
  });
  const gameNums = Object.keys(groups).map(Number).sort((a, b) => a - b);
  const total = gameNums.length;

  list.innerHTML = gameNums.map((gNum, idx) => {
    const ms = groups[gNum];
    const upBtn = idx > 0
      ? `<button class="reorder-btn" onclick="App.moveGame(${gNum}, -1)" title="Move up">↑</button>` : '';
    const dnBtn = idx < total - 1
      ? `<button class="reorder-btn" onclick="App.moveGame(${gNum}, 1)" title="Move down">↓</button>` : '';
    return `
      <div class="game-group">
        <div class="game-group-title">
          <span>Game ${gNum}</span>
          <span class="reorder-btns">${upBtn}${dnBtn}</span>
        </div>
        ${ms.map(m => matchCardHtml(m)).join('')}
      </div>`;
  }).join('');
}

function matchCardHtml(m) {
  const n1 = m.pair1.map(playerName).join(' & ');
  const n2 = m.pair2.map(playerName).join(' & ');
  const bl1 = battleLevel(m.pair1).toFixed(1);
  const bl2 = battleLevel(m.pair2).toFixed(1);
  const scored = m.score1 !== null && m.score2 !== null;

  let scoreHtml;
  if (scored) {
    const c1 = m.score1 > m.score2 ? 'c-win' : m.score1 < m.score2 ? 'c-loss' : '';
    const c2 = m.score2 > m.score1 ? 'c-win' : m.score2 < m.score1 ? 'c-loss' : '';
    scoreHtml = `<div class="match-score-area">
      <div class="score-display">
        <span class="${c1}">${m.score1}</span>–<span class="${c2}">${m.score2}</span>
      </div>
    </div>`;
  } else {
    scoreHtml = `<div class="match-score-area"><span class="score-add">+ Score</span></div>`;
  }

  const courtTag = state.settings.courts > 1
    ? `<span class="court-tag">Court ${m.court}</span>` : '';

  return `
    <div class="match-card ${scored ? 'scored' : ''}">
      ${courtTag}
      <div class="match-body" onclick="App.openScore(${m.id})" style="cursor:pointer;flex:1;display:flex;align-items:center;gap:0.6rem;">
        <div class="match-team">
          <div class="team-names">${n1}</div>
          <div class="team-level">Lv ${bl1}</div>
        </div>
        <span class="match-vs">vs</span>
        <div class="match-team">
          <div class="team-names">${n2}</div>
          <div class="team-level">Lv ${bl2}</div>
        </div>
      </div>
      ${scoreHtml}
      <button class="match-edit-btn" onclick="App.openEditMatch(${m.id})" title="Edit players">✏️</button>
    </div>`;
}

function renderRankings() {
  const tbody = document.getElementById('rank-body');
  const noMsg = document.getElementById('no-rankings');
  const scored = state.matches.filter(m => m.score1 !== null && m.score2 !== null);

  if (scored.length === 0) {
    tbody.innerHTML = '';
    noMsg.classList.remove('hidden');
    return;
  }

  noMsg.classList.add('hidden');

  const stats = {};
  state.players.forEach(p => {
    stats[p.id] = { played: 0, wins: 0, points: 0 };
  });

  scored.forEach(m => {
    const p1Won = m.score1 > m.score2;
    const p2Won = m.score2 > m.score1;

    m.pair1.forEach(id => {
      if (!stats[id]) return;
      stats[id].played++;
      if (p1Won) { stats[id].wins++; stats[id].points += 2; }
      else if (p2Won) { stats[id].points -= 2; }
    });

    m.pair2.forEach(id => {
      if (!stats[id]) return;
      stats[id].played++;
      if (p2Won) { stats[id].wins++; stats[id].points += 2; }
      else if (p1Won) { stats[id].points -= 2; }
    });
  });

  const ranked = state.players
    .filter(p => stats[p.id].played > 0)
    .sort((a, b) =>
      (stats[b.id].points - stats[a.id].points) ||
      (stats[b.id].wins - stats[a.id].wins)
    );

  const medals = ['🥇', '🥈', '🥉'];

  tbody.innerHTML = ranked.map((p, i) => {
    const s = stats[p.id];
    const pts = s.points;
    const ptsClass = pts > 0 ? 'pts-positive' : pts < 0 ? 'pts-negative' : 'pts-zero';
    const ptsText = pts > 0 ? `+${pts}` : `${pts}`;

    return `<tr>
      <td>${medals[i] ?? (i + 1)}</td>
      <td>
        <div class="player-cell">
          <div class="gender-dot ${p.sex === 'M' ? 'male' : 'female'}"></div>
          ${p.name}
        </div>
      </td>
      <td>${s.played}</td>
      <td>${s.wins}</td>
      <td class="${ptsClass}">${ptsText}</td>
    </tr>`;
  }).join('');
}

// ── Close modal on Escape ──────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (activeScoreId !== null) App.closeScore();
    if (activeEditId !== null) App.closeEdit();
    if (activeEditMatchId !== null) App.closeEditMatch();
  }
});

// ── Boot ───────────────────────────────────────────────────────────────────
load();
syncSettingsUI();
renderPlayers();
renderAvoidList();
renderMatches();
renderRankings();
