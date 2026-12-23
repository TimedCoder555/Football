
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const $ = id => document.getElementById(id);
const W = 960, H = 540;

const field = {
  x: 55, y: 90, w: 850, h: 360,
  mid: 480, cy: 270, goalTop: 220, goalBottom: 320
};

const img = {};

const assetList = {
  pitch: 'assets/art/backgrounds/pitch-background.png',
  pattern: 'assets/art/backgrounds/pitch-pattern.png',
  lines: 'assets/art/backgrounds/pitch-lines.png',
  topWall: 'assets/art/backgrounds/top-wall.png',
  bottomWall: 'assets/art/backgrounds/bottom-wall.png',
  goalTop: 'assets/art/backgrounds/goal-top.png',
  goalBottom: 'assets/art/backgrounds/goal-bottom.png',
  player: 'assets/art/characters/soccer-player.png',
  playerShadow: 'assets/art/characters/player-shadow.png',
  ball: 'assets/art/props/soccer-ball.png',
  ballShadow: 'assets/art/props/ball-shadow.png',
  spark: 'assets/art/particles/spark.png'
};

for (const [key, src] of Object.entries(assetList)) {
  img[key] = new Image();
  img[key].src = src;
}

const teams = {
  timed: {
    label: 'TIMED FC',
    color: '#f4c83f',
    trim: '#fff2a3',
    names: [
      'Martínez', 'Hakimi', 'Saliba', 'Ramos',
      'Mendes', 'Modrić', 'Bellingham', 'Raphinha',
      'Ronaldinho', 'Mbappé', 'CR7'
    ],
    roles: [
      'GK', 'RB', 'CB', 'CB', 'LB',
      'CM', 'CM', 'AM', 'AM', 'ST', 'ST'
    ],
    formation: [
      [.055,.5], [.20,.15], [.17,.39], [.17,.61],
      [.20,.85], [.38,.39], [.40,.61], [.57,.22],
      [.59,.78], [.79,.37], [.80,.63]
    ],
    direction: 1
  },

  zorox: {
    label: 'ZOROX FC',
    color: '#48a7ed',
    trim: '#d4f1ff',
    names: [
      'Neuer', 'Dani Alves', 'Ramos', 'Van Dijk',
      'Marcelo', 'Modrić', 'Kroos', 'De Bruyne',
      'Messi', 'R9', 'Cristiano'
    ],
    roles: [
      'GK', 'RB', 'CB', 'CB', 'LB',
      'CM', 'CM', 'CM', 'RW', 'ST', 'LW'
    ],
    formation: [
      [.945,.5], [.80,.15], [.83,.39], [.83,.61],
      [.80,.85], [.64,.28], [.62,.5], [.64,.72],
      [.43,.18], [.25,.5], [.43,.82]
    ],
    direction: -1
  }
};

let players = [];
let selected = null;
let ball = null;

let score = { timed: 0, zorox: 0 };
let timeLeft = 180;
let playing = false;
let ended = false;

let last = 0;
let sprint = false;
let joystick = { x: 0, y: 0 };
let keys = {};
let messageTimer = 0;

const playerFrames = [
  [8,2,18,31],
  [39,2,18,31],
  [71,2,18,31],
  [104,2,18,31],
  [4,35,22,31],
  [34,35,22,31],
  [70,35,18,31],
  [99,35,22,31],
  [129,35,23,31],
  [166,35,18,31],
  [5,67,19,32],
  [39,67,17,31],
  [71,67,16,31],
  [100,67,20,31],
  [133,67,18,31],
  [166,67,18,31]
];

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function makePlayer(team, i) {
  const data = teams[team];
  const [px, py] = data.formation[i];

  return {
    team,
    index: i,
    name: data.names[i],
    role: data.roles[i],

    x: field.x + px * field.w,
    y: field.y + py * field.h,

    hx: field.x + px * field.w,
    hy: field.y + py * field.h,

    vx: 0,
    vy: 0,

    dir: data.direction,
    stamina: 100,
    frame: 0,
    anim: 0,

    selected: false,
    kick: 0,
    tackle: 0,

    moveSpeed: data.roles[i] === 'GK' ? 105 : 150
  };
}

function teamPlayers(team) {
  return players.filter(p => p.team === team);
}

function keeper(team) {
  return players.find(p => p.team === team && p.role === 'GK');
}

function initPlayers() {
  players = [];

  for (const team of ['timed', 'zorox']) {
    for (let i = 0; i < 11; i++) {
      players.push(makePlayer(team, i));
    }
  }

  selected = players.find(
    p => p.team === 'timed' && p.index === 9
  );

  selected.selected = true;

  resetBall('timed');
}

function select(p) {
  if (!p || p.team !== 'timed') return;

  if (selected) selected.selected = false;

  selected = p;
  p.selected = true;

  $('controlled').textContent =
    'CONTROL: ' + p.name.toUpperCase();
}

function resetBall(team = 'timed') {
  ball = {
    x: field.mid,
    y: field.cy,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    owner: null,
    spin: 0,
    last: null
  };

  for (const p of players) {
    p.x = p.hx;
    p.y = p.hy;
    p.vx = 0;
    p.vy = 0;
    p.kick = 0;
    p.tackle = 0;
  }

  const striker = teamPlayers(team).find(p => p.role === 'ST');

  striker.x = field.mid + (team === 'timed' ? -15 : 15);
  striker.y = field.cy;

  ball.owner = striker;
  ball.last = striker;

  if (team === 'timed') {
    select(striker);
  } else {
    select(teamPlayers('timed').find(p => p.index === 9));
  }
}

function approach(p, tx, ty, dt, speed = p.moveSpeed) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);

  if (d < 2) {
    p.vx *= 0.7;
    p.vy *= 0.7;
    return;
  }

  const step = Math.min(d, speed * dt);

  p.vx = dx / d * speed;
  p.vy = dy / d * speed;

  p.x += dx / d * step;
  p.y += dy / d * step;

  p.dir = p.vx >= 0 ? 1 : -1;
  p.anim += dt * (d > 8 ? 12 : 3);

  p.x = clamp(p.x, field.x + 8, field.x + field.w - 8);
  p.y = clamp(p.y, field.y + 8, field.y + field.h - 8);
}

function tacticalTarget(p) {
  const t = teams[p.team];
  const dir = t.direction;

  const has = ball.owner && ball.owner.team === p.team;
  const enemy = ball.owner && ball.owner.team !== p.team;

  const bx = clamp((ball.x - field.mid) * 0.13, -60, 60);
  const by = clamp((ball.y - field.cy) * 0.16, -65, 65);

  let x = p.hx + bx;
  let y = p.hy + by;

  if (p.role === 'GK') {
    const gx = p.team === 'timed'
      ? field.x + 24
      : field.x + field.w - 24;

    x = gx + dir * clamp(Math.abs(ball.x - gx) / 430, 0, 1) * 24;
    y = clamp(ball.y, field.cy - 48, field.cy + 48);

    return {
      x: p.team === 'timed'
        ? clamp(x, field.x + 10, field.x + 100)
        : clamp(x, field.x + field.w - 100, field.x + field.w - 10),
      y
    };
  }

  if (['RB', 'LB', 'CB'].includes(p.role)) {
    x = p.hx + dir * (has ? 25 : enemy ? -10 : 0) + bx * 0.25;

    if (p.role === 'CB') {
      y = clamp(p.hy + by * 0.25, field.cy - 80, field.cy + 80);
    }

    if (p.role === 'RB') {
      y = Math.min(p.hy + by * 0.2, field.y + field.h * 0.34);
    }

    if (p.role === 'LB') {
      y = Math.max(p.hy + by * 0.2, field.y + field.h * 0.66);
    }

  } else if (['CM', 'DM'].includes(p.role)) {
    x = p.hx + dir * (has ? 42 : enemy ? -28 : 0) + bx * 0.45;
    y = p.hy + by * 0.65;

  } else if (['AM', 'RW', 'LW'].includes(p.role)) {
    x = p.hx + dir * (has ? 52 : enemy ? -12 : 12) + bx * 0.55;
    y = p.hy + by * 0.4;

  } else if (p.role === 'ST') {
    x = p.hx + dir * (has ? 70 : 8) + bx * 0.35;
    y = p.hy + by * 0.25;
  }

  return {
    x: clamp(x, field.x + 10, field.x + field.w - 10),
    y: clamp(y, field.y + 10, field.y + field.h - 10)
  };
}

function closest(team) {
  return teamPlayers(team)
    .filter(p => p.role !== 'GK')
    .sort((a, b) => dist(a, ball) - dist(b, ball))[0];
}

function updateFormation(dt) {
  for (const p of players) {
    if (p === selected) continue;

    p.kick = Math.max(0, p.kick - dt);
    p.tackle = Math.max(0, p.tackle - dt);

    let target = tacticalTarget(p);

    if (ball.owner && ball.owner.team !== p.team && p.role !== 'GK') {
      const press = closest(p.team);

      if (press === p && dist(p, ball) < 155) {
        target = {
          x: ball.x - p.dir * 8,
          y: ball.y
        };
      }
    }

    if (
      ball.owner &&
      ball.owner.team === p.team &&
      p !== ball.owner &&
      ['ST', 'AM', 'RW', 'LW'].includes(p.role)
    ) {
      target.x += p.team === 'timed' ? 12 : -12;
    }

    approach(
      p,
      target.x,
      target.y,
      dt,
      p.role === 'GK' ? 95 : p.moveSpeed * 0.72
    );
  }
}

function updateControlled(dt) {
  if (!selected) return;

  let x = joystick.x;
  let y = joystick.y;

  if (keys.ArrowLeft || keys.a) x--;
  if (keys.ArrowRight || keys.d) x++;
  if (keys.ArrowUp || keys.w) y--;
  if (keys.ArrowDown || keys.s) y++;

  const m = Math.hypot(x, y);

  if (m > 1) {
    x /= m;
    y /= m;
  }

  if (m > 0.08) {
    const speed = selected.moveSpeed *
      (sprint && selected.stamina > 0 ? 1.5 : 1);

    selected.x = clamp(
      selected.x + x * speed * dt,
      field.x + 8,
      field.x + field.w - 8
    );

    selected.y = clamp(
      selected.y + y * speed * dt,
      field.y + 8,
      field.y + field.h - 8
    );

    selected.vx = x * speed;
    selected.vy = y * speed;

    if (x) selected.dir = Math.sign(x);

    selected.anim += dt * 15;

    if (sprint) {
      selected.stamina = Math.max(0, selected.stamina - 22 * dt);
    }

  } else {
    selected.vx *= 0.5;
    selected.vy *= 0.5;

    selected.stamina = Math.min(
      100,
      selected.stamina + 12 * dt
    );
  }

  if (ball.owner === selected) {
    ball.x = selected.x + selected.dir * 13;
    ball.y = selected.y + selected.vy * 0.025;
    ball.vx = selected.vx;
    ball.vy = selected.vy;
  }
}

function closestMate(p) {
  const mates = teamPlayers(p.team)
    .filter(q => q !== p && q.role !== 'GK');

  let best = null;
  let bs = -1e9;

  for (const q of mates) {
    const forward = (q.x - p.x) *
      (p.team === 'timed' ? 1 : -1);

    const d = dist(p, q);

    if (d < 20 || d > 320) continue;

    const s = forward * 0.8 -
      Math.abs(q.y - p.y) * 0.25 -
      d * 0.12;

    if (s > bs) {
      bs = s;
      best = q;
    }
  }

  return best || mates.sort((a, b) => dist(a, p) - dist(b, p))[0];
}

function kickTo(target, power = 330, lift = 0) {
  if (!ball.owner) return;

  const p = ball.owner;
  const dx = target.x - ball.x;
  const dy = target.y - ball.y;
  const d = Math.max(1, Math.hypot(dx, dy));

  ball.owner = null;
  ball.last = p;

  ball.vx = dx / d * power;
  ball.vy = dy / d * power;
  ball.vz = lift;

  p.kick = 0.55;
}

function pass() {
  if (!selected || ball.owner !== selected || selected.kick > 0) return;

  const mate = closestMate(selected);

  if (mate) {
    kickTo({ x: mate.x, y: mate.y }, 350, 18);
  }
}

function shoot() {
  if (!selected || ball.owner !== selected || selected.kick > 0) return;

  const dir = teams[selected.team].direction;

  const target = {
    x: dir === 1 ? field.x + field.w + 35 : field.x - 35,
    y: clamp(
      field.cy + (ball.y - field.cy) * 0.35,
      field.goalTop + 10,
      field.goalBottom - 10
    )
  };

  kickTo(target, 610, 75);
}

function tackle() {
  if (!selected) return;

  selected.tackle = 0.25;

  const enemy = teamPlayers('zorox')
    .filter(p => dist(p, selected) < 38)
    .sort((a, b) => dist(a, selected) - dist(b, selected))[0];

  if (enemy && ball.owner === enemy) {
    ball.owner = selected;
    ball.last = selected;
    ball.vx = 0;
    ball.vy = 0;
  }
}

function switchPlayer() {
  const p = closest('timed');
  if (p) select(p);
}

function kickAI(p, target, power, lift) {
  const dx = target.x - ball.x;
  const dy = target.y - ball.y;
  const d = Math.max(1, Math.hypot(dx, dy));

  ball.owner = null;
  ball.last = p;

  ball.vx = dx / d * power;
  ball.vy = dy / d * power;
  ball.vz = lift;

  p.kick = 0.7;
}

function ai(dt) {
  if (!ball.owner || ball.owner.team !== 'zorox') return;

  const carrier = ball.owner;
  const goalX = field.x - 28;
  const near = Math.abs(carrier.x - goalX) < 260;

  if (near && carrier.kick <= 0 && Math.random() < dt * 0.8) {
    const g = keeper('timed');

    kickAI(
      carrier,
      {
        x: goalX,
        y: clamp(
          g.y + Math.random() * 65 - 32,
          field.goalTop + 10,
          field.goalBottom - 10
        )
      },
      570,
      70
    );

    return;
  }

  const pressure = teamPlayers('timed')
    .filter(p => dist(p, carrier) < 65).length;

  if (pressure > 1 && Math.random() < dt) {
    const mate = closestMate(carrier);
    if (mate) kickAI(carrier, mate, 340, 15);
  }
}

function showMessage(text) {
  const el = $('message');
  el.textContent = text;
  el.classList.add('show');
  messageTimer = 1.25;
}

function goal(team) {
  if (!playing || ended) return;

  score[team]++;

  $('homeScore').textContent = score.timed;
  $('awayScore').textContent = score.zorox;

  showMessage('GOAL!');
  playing = false;

  setTimeout(() => {
    resetBall(team === 'timed' ? 'zorox' : 'timed');
    playing = true;
  }, 1100);
}

function updateBall(dt) {
  if (ball.owner) {
    ball.spin += dt * 8;
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  ball.vx *= Math.pow(0.987, dt * 60);
  ball.vy *= Math.pow(0.987, dt * 60);

  ball.z += ball.vz * dt;
  ball.vz -= 380 * dt;

  if (ball.z < 0) {
    ball.z = 0;
    ball.vz = Math.abs(ball.vz) > 40
      ? -ball.vz * 0.32
      : 0;
  }

  if (ball.y < field.y + 5) {
    ball.y = field.y + 5;
    ball.vy = Math.abs(ball.vy) * 0.65;
  }

  if (ball.y > field.y + field.h - 5) {
    ball.y = field.y + field.h - 5;
    ball.vy = -Math.abs(ball.vy) * 0.65;
  }

  const inGoal =
    ball.y > field.goalTop &&
    ball.y < field.goalBottom;

  if (ball.x < field.x - 24 && inGoal) {
    goal('zorox');
    return;
  }

  if (ball.x > field.x + field.w + 24 && inGoal) {
    goal('timed');
    return;
  }

  if (ball.x < field.x + 5 && !inGoal) {
    ball.x = field.x + 5;
    ball.vx = Math.abs(ball.vx) * 0.7;
  }

  if (ball.x > field.x + field.w - 5 && !inGoal) {
    ball.x = field.x + field.w - 5;
    ball.vx = -Math.abs(ball.vx) * 0.7;
  }

  if (ball.z < 20) {
    for (const p of players) {
      if (
        dist(p, ball) < 18 &&
        (!ball.owner || p.team !== ball.owner.team)
      ) {
        if (
          p.role === 'GK' &&
          Math.abs(
            p.x - (p.team === 'timed' ? field.x : field.x + field.w)
          ) > 110
        ) continue;

        ball.owner = p;
        ball.last = p;
        ball.z = 0;
        ball.vx = 0;
        ball.vy = 0;

        if (p.team === 'timed') select(p);

        break;
      }
    }
  }
}

function updateKeepers(dt) {
  for (const team of ['timed', 'zorox']) {
    const g = keeper(team);

    if (ball.owner === g) continue;

    const own = team === 'timed';
    const gx = own ? field.x + 17 : field.x + field.w - 17;

    const y = clamp(ball.y, field.cy - 46, field.cy + 46);

    const x = gx +
      (own ? 1 : -1) *
      clamp(Math.abs(ball.x - gx) / 420, 0, 1) * 22;

    approach(g, x, y, dt, 100);

    g.x = own
      ? clamp(g.x, field.x + 8, field.x + 90)
      : clamp(g.x, field.x + field.w - 90, field.x + field.w - 8);

    g.y = clamp(g.y, field.cy - 75, field.cy + 75);

    if (!ball.owner && ball.z < 42 && dist(g, ball) < 25) {
      ball.vx = own
        ? Math.abs(ball.vx) * 0.7
        : -Math.abs(ball.vx) * 0.7;

      ball.vy += (ball.y - g.y) * 2;
      ball.vz = 35;
    }
  }
}

function update(dt) {
  if (!playing || ended) return;

  timeLeft = Math.max(0, timeLeft - dt);

  if (timeLeft <= 0) {
    ended = true;
    playing = false;

    showMessage(
      score.timed === score.zorox
        ? 'FULL TIME — DRAW'
        : score.timed > score.zorox
          ? 'TIMED FC WINS!'
          : 'ZOROX FC WINS!'
    );

    $('phase').textContent = 'FULL TIME';
    return;
  }

  updateFormation(dt);
  updateControlled(dt);
  ai(dt);
  updateKeepers(dt);
  updateBall(dt);

  $('clock').textContent =
    String(Math.floor(timeLeft / 60)).padStart(2, '0') +
    ':' +
    String(Math.floor(timeLeft % 60)).padStart(2, '0');

  $('possession').textContent = ball.owner
    ? teams[ball.owner.team].label + ' BALL'
    : 'LOOSE BALL';
}

function drawPitch() {
  ctx.fillStyle = '#1b2418';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#5a4530';
  ctx.fillRect(34, 25, 892, 490);

  ctx.fillStyle = '#b18a54';
  ctx.fillRect(38, 29, 884, 482);

  ctx.fillStyle = '#267a32';
  ctx.fillRect(field.x, field.y, field.w, field.h);

  if (img.pattern?.complete && img.pattern.naturalWidth) {
    ctx.globalAlpha = 0.18;
    ctx.drawImage(img.pattern, field.x, field.y, field.w, field.h);
    ctx.globalAlpha = 1;
  }

  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2
      ? 'rgba(0,0,0,.035)'
      : 'rgba(255,255,255,.025)';

    ctx.fillRect(
      field.x + i * field.w / 10,
      field.y,
      field.w / 10,
      field.h
    );
  }

  if (img.lines?.complete && img.lines.naturalWidth) {
    ctx.drawImage(img.lines, field.x, field.y, field.w, field.h);
  } else {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;

    ctx.strokeRect(field.x, field.y, field.w, field.h);

    ctx.beginPath();
    ctx.moveTo(field.mid, field.y);
    ctx.lineTo(field.mid, field.y + field.h);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(field.mid, field.cy, 65, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#e7dfc6';

  ctx.fillRect(
    field.x - 20,
    field.goalTop,
    20,
    field.goalBottom - field.goalTop
  );

  ctx.fillRect(
    field.x + field.w,
    field.goalTop,
    20,
    field.goalBottom - field.goalTop
  );

  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;

  ctx.strokeRect(
    field.x - 20,
    field.goalTop,
    20,
    field.goalBottom - field.goalTop
  );

  ctx.strokeRect(
    field.x + field.w,
    field.goalTop,
    20,
    field.goalBottom - field.goalTop
  );

  ctx.fillStyle = 'rgba(255,255,255,.13)';

  ctx.fillRect(field.x, field.cy - 80, 105, 160);
  ctx.fillRect(field.x + field.w - 105, field.cy - 80, 105, 160);

  ctx.fillStyle = '#d5b16e';

  for (let x = 48; x < 920; x += 24) {
    ctx.fillRect(x, 31, 9, 5);
    ctx.fillRect(x, 504, 9, 5);
  }
}

function drawPlayer(p) {
  const moving = Math.hypot(p.vx, p.vy) > 20;
  const f = moving ? Math.floor(p.anim) % 4 : 0;
  const src = playerFrames[f];

  const x = Math.round(p.x);
  const y = Math.round(p.y);

  if (img.playerShadow?.complete) {
    ctx.drawImage(img.playerShadow, x - 11, y + 7, 22, 9);
  }

  ctx.fillStyle = p.team === 'timed' ? '#f4c83f' : '#48a7ed';
  ctx.fillRect(x - 5, y + 8, 10, 3);

  if (img.player?.complete && img.player.naturalWidth) {
    ctx.save();

    if (p.dir < 0) {
      ctx.translate(x * 2, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(
      img.player,
      src[0], src[1], src[2], src[3],
      x - 14, y - 22, 28, 42
    );

    ctx.restore();
  } else {
    ctx.fillStyle = p.team === 'timed' ? '#f4c83f' : '#48a7ed';
    ctx.fillRect(x - 7, y - 12, 14, 24);
  }

  if (p.selected) {
    ctx.strokeStyle = '#fff6a2';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 15, y - 24, 30, 46);

    ctx.fillStyle = '#fff6a2';
    ctx.font = 'bold 10px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', x, y - 28);
  }

  if (ball.owner === p) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 2, y - 30, 4, 4);
  }

  ctx.fillStyle = '#fff';
  ctx.font = '9px Arial';
  ctx.textAlign = 'center';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#142015';

  ctx.strokeText(p.name, x, y + 25);
  ctx.fillText(p.name, x, y + 25);
}

function drawBall() {
  const x = Math.round(ball.x);
  const y = Math.round(ball.y - ball.z);

  if (img.ballShadow?.complete) {
    ctx.drawImage(img.ballShadow, x - 8, ball.y - 4, 16, 9);
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ball.spin);

  if (img.ball?.complete) {
    ctx.drawImage(
      img.ball,
      Math.floor((performance.now() / 120) % 4) * 10,
      0,
      10,
      10,
      -7,
      -7,
      14,
      14
    );
  } else {
    ctx.fillStyle = '#f7ef80';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, W, H);
  drawPitch();

  const sorted = [...players].sort((a, b) => a.y - b.y);

  for (const p of sorted) {
    drawPlayer(p);
  }

  drawBall();
}

function loop(ts) {
  const dt = Math.min(0.035, (ts - last) / 1000 || 0);
  last = ts;

  update(dt);
  render();

  if (messageTimer > 0) {
    messageTimer -= dt;

    if (messageTimer <= 0) {
      $('message').classList.remove('show');
    }
  }

  requestAnimationFrame(loop);
}

// MOBILE JOYSTICK

const stick = $('stick');
const knob = $('knob');

let pointer = null;

function setStick(e) {
  const r = stick.getBoundingClientRect();

  const dx = e.clientX - (r.left + r.width / 2);
  const dy = e.clientY - (r.top + r.height / 2);

  const max = r.width * 0.31;
  const d = Math.hypot(dx, dy);
  const scale = d > max ? max / d : 1;

  const x = dx * scale;
  const y = dy * scale;

  joystick.x = x / max;
  joystick.y = y / max;

  knob.style.left = `calc(50% + ${x}px)`;
  knob.style.top = `calc(50% + ${y}px)`;
}

function clearStick() {
  pointer = null;

  joystick.x = 0;
  joystick.y = 0;

  knob.style.left = '50%';
  knob.style.top = '50%';
}

stick.addEventListener('pointerdown', e => {
  e.preventDefault();

  pointer = e.pointerId;
  stick.setPointerCapture(pointer);

  setStick(e);
});

stick.addEventListener('pointermove', e => {
  if (e.pointerId === pointer) setStick(e);
});

stick.addEventListener('pointerup', e => {
  if (e.pointerId === pointer) clearStick();
});

stick.addEventListener('pointercancel', clearStick);

function bindPress(id, fn) {
  $(id).addEventListener('pointerdown', e => {
    e.preventDefault();
    fn();
  });
}

bindPress('pass', pass);
bindPress('shoot', shoot);
bindPress('switch', switchPlayer);
bindPress('tackle', tackle);

$('shoot').addEventListener('contextmenu', e => {
  e.preventDefault();
});

// GAME MENU

$('kickoff').addEventListener('click', () => {
  $('start').style.display = 'none';
  playing = true;
});

$('pauseBtn').addEventListener('click', () => {
  if (ended) return;

  playing = !playing;
  $('pause').style.display = playing ? 'none' : 'flex';
});

$('resume').addEventListener('click', () => {
  playing = true;
  $('pause').style.display = 'none';
});

$('restart').addEventListener('click', () => {
  score = { timed: 0, zorox: 0 };
  timeLeft = 180;
  ended = false;
  playing = false;

  $('homeScore').textContent = '0';
  $('awayScore').textContent = '0';
  $('clock').textContent = '03:00';
  $('phase').textContent = 'ARCADE MATCH';

  $('pause').style.display = 'none';
  $('start').style.display = 'flex';

  initPlayers();
});

// KEYBOARD CONTROLS

window.addEventListener('keydown', e => {
  keys[e.key] = true;

  if (e.key === ' ') {
    e.preventDefault();
    switchPlayer();
  }

  if (e.key.toLowerCase() === 'j') pass();
  if (e.key.toLowerCase() === 'k') shoot();
  if (e.key.toLowerCase() === 'l') tackle();

  if (e.key === 'Shift') sprint = true;
});

window.addEventListener('keyup', e => {
  keys[e.key] = false;

  if (e.key === 'Shift') sprint = false;
});

// LANDSCAPE MODE

document.addEventListener('click', () => {
  try {
    screen.orientation?.lock?.('landscape');
  } catch (e) {}
}, { once: true });

initPlayers();
requestAnimationFrame(loop);
