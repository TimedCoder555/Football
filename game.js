
"use strict";

/* =========================================
   TIMED FC vs ZOROX FC
   Tactical 2D football engine
========================================= */

const canvas = document.getElementById("pitch");
const ctx = canvas.getContext("2d");

const W = 1200;
const H = 760;

const field = {
  left: 45,
  right: 1155,
  top: 35,
  bottom: 725,
  width: 1110,
  height: 690,
  centerX: 600,
  centerY: 380,
  goalTop: 300,
  goalBottom: 460,
  goalDepth: 25
};

const $ = id => document.getElementById(id);

const ui = {
  homeScore: $("homeScore"),
  awayScore: $("awayScore"),
  time: $("matchTime"),
  status: $("matchStatus"),
  player: $("playerInfo"),
  possession: $("possessionInfo"),
  goal: $("goalMessage"),
  pause: $("pauseOverlay")
};

const TEAM = {
  TIMED: "timed",
  ZOROX: "zorox"
};

const roster = {
  timed: [
    ["Martínez", "GK"],
    ["Hakimi", "RB"],
    ["Saliba", "CB"],
    ["Ramos", "CB"],
    ["Mendes", "LB"],
    ["Modrić", "DM"],
    ["Bellingham", "DM"],
    ["Raphinha", "AM"],
    ["Ronaldinho", "AM"],
    ["Mbappé", "ST"],
    ["CR7", "ST"]
  ],
  zorox: [
    ["Neuer", "GK"],
    ["Dani Alves", "RB"],
    ["Ramos", "CB"],
    ["Van Dijk", "CB"],
    ["Marcelo", "LB"],
    ["Modrić", "CM"],
    ["Kroos", "CM"],
    ["De Bruyne", "CM"],
    ["Messi", "RW"],
    ["R9", "ST"],
    ["Cristiano", "LW"]
  ]
};

/*
  Positions use percentages of the pitch.
  Timed attacks toward the RIGHT.
  Zorox attacks toward the LEFT.
*/

const formations = {
  timed: [
    [0.075, 0.50], // GK
    [0.20, 0.16],  // RB
    [0.18, 0.39],  // CB
    [0.18, 0.61],  // CB
    [0.20, 0.84],  // LB
    [0.37, 0.39],  // DM
    [0.39, 0.61],  // DM
    [0.56, 0.22],  // AM
    [0.58, 0.78],  // AM
    [0.78, 0.36],  // ST
    [0.80, 0.64]   // ST
  ],
  zorox: [
    [0.925, 0.50], // GK
    [0.80, 0.16],  // RB
    [0.82, 0.39],  // CB
    [0.82, 0.61],  // CB
    [0.80, 0.84],  // LB
    [0.63, 0.28],  // CM
    [0.61, 0.50],  // CM
    [0.63, 0.72],  // CM
    [0.43, 0.18],  // RW
    [0.25, 0.50],  // ST
    [0.43, 0.82]   // LW
  ]
};

const colors = {
  timed: {
    shirt: "#ffd34e",
    trim: "#fff3b1",
    shorts: "#183b9a",
    socks: "#f3d34e"
  },
  zorox: {
    shirt: "#3295ff",
    trim: "#d5efff",
    shorts: "#102b56",
    socks: "#3295ff"
  }
};

let players = [];
let ball;
let selectedPlayer = null;
let controlledTeam = TEAM.TIMED;

let score = { timed: 0, zorox: 0 };
let remaining = 180;
let running = true;
let matchOver = false;
let lastTime = 0;
let elapsed = 0;
let goalCooldown = 0;
let goalFlash = 0;

let joystick = { x: 0, y: 0, active: false };
let sprinting = false;
let keys = {};

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const lerp = (a, b, t) => a + (b - a) * t;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rand = (a, b) => a + Math.random() * (b - a);

function pitchX(p) {
  return field.left + p * field.width;
}

function pitchY(p) {
  return field.top + p * field.height;
}

function createPlayer(team, index) {
  const [name, role] = roster[team][index];
  const [px, py] = formations[team][index];

  return {
    team,
    index,
    name,
    role,
    x: pitchX(px),
    y: pitchY(py),
    homeX: pitchX(px),
    homeY: pitchY(py),
    vx: 0,
    vy: 0,
    facing: team === "timed" ? 1 : -1,
    radius: role === "GK" ? 17 : 15,
    speed: role === "GK" ? 150 : role === "ST" ? 190 : 170,
    stamina: 100,
    action: "idle",
    actionTimer: 0,
    runPhase: rand(0, Math.PI * 2),
    kickCooldown: 0,
    selected: false
  };
}

function createTeams() {
  players = [];

  for (const team of ["timed", "zorox"]) {
    for (let i = 0; i < 11; i++) {
      players.push(createPlayer(team, i));
    }
  }

  selectedPlayer = players.find(
    p => p.team === controlledTeam && p.index === 9
  );

  selectedPlayer.selected = true;
}

function getTeam(team) {
  return players.filter(p => p.team === team);
}

function getKeeper(team) {
  return players.find(p => p.team === team && p.role === "GK");
}

function createBall() {
  ball = {
    x: field.centerX,
    y: field.centerY,
    vx: 0,
    vy: 0,
    radius: 8,
    spin: 0,
    height: 0,
    vz: 0,
    owner: null,
    lastTouch: null,
    trail: []
  };
}

function resetPositions(kickoffTeam = "timed") {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.action = "idle";
    p.actionTimer = 0;
  }

  ball.x = field.centerX;
  ball.y = field.centerY;
  ball.vx = 0;
  ball.vy = 0;
  ball.height = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = null;
  ball.trail = [];

  const team = getTeam(kickoffTeam);
  const striker = team.find(p => p.role === "ST");

  striker.x = field.centerX + (kickoffTeam === "timed" ? -18 : 18);
  striker.y = field.centerY;
  ball.owner = striker;
  ball.lastTouch = striker;
  selectedPlayer.selected = false;

  if (kickoffTeam === controlledTeam) {
    selectedPlayer = striker;
  } else {
    selectedPlayer = getTeam(controlledTeam).find(p => p.role === "ST");
  }

  selectedPlayer.selected = true;
}

function resetMatch() {
  score = { timed: 0, zorox: 0 };
  remaining = 180;
  matchOver = false;
  running = true;
  goalCooldown = 0;

  createTeams();
  createBall();
  resetPositions("timed");
  updateUI();
  ui.pause.style.display = "none";
}

/* =========================================
   TACTICAL POSITIONING
========================================= */

function getTacticalTarget(p) {
  const direction = p.team === "timed" ? 1 : -1;
  const own = p.team === "timed" ? "left" : "right";
  const hasBall = ball.owner && ball.owner.team === p.team;
  const enemyHasBall = ball.owner && ball.owner.team !== p.team;

  let x = p.homeX;
  let y = p.homeY;

  const ballOffsetX = (ball.x - field.centerX) * 0.12;
  const ballOffsetY = (ball.y - field.centerY) * 0.17;

  // Goalkeeper stays in the penalty area.
  if (p.role === "GK") {
    const goalX = own === "left" ? field.left + 38 : field.right - 38;
    const threatX = ball.x;
    const depth = own === "left"
      ? clamp((threatX - field.left) / 450, 0, 1)
      : clamp((field.right - threatX) / 450, 0, 1);

    x = goalX + direction * depth * 35;
    y = clamp(
      ball.y,
      field.centerY - 66,
      field.centerY + 66
    );

    x = own === "left"
      ? clamp(x, field.left + 25, field.left + 105)
      : clamp(x, field.right - 105, field.right - 25);

    return { x, y };
  }

  // Defenders keep their defensive line.
  if (["RB", "LB", "CB"].includes(p.role)) {
    const lineShift = hasBall ? 22 : enemyHasBall ? -12 : 0;
    x = p.homeX + direction * lineShift + ballOffsetX * 0.35;
    y = p.homeY + ballOffsetY * 0.55;

    // Centre backs stay central; fullbacks protect the wings.
    if (p.role === "CB") {
      y = lerp(p.homeY, ball.y, 0.10);
    }

    if (p.role === "RB") y = Math.min(y, pitchY(0.34));
    if (p.role === "LB") y = Math.max(y, pitchY(0.66));

    if (enemyHasBall) {
      const danger = direction === 1
        ? clamp((ball.x - field.left) / 500, 0, 1)
        : clamp((field.right - ball.x) / 500, 0, 1);

      x -= direction * danger * 30;
    }
  }

  // Midfielders create passing lanes and help defend.
  else if (["DM", "CM"].includes(p.role)) {
    x = p.homeX + direction * (hasBall ? 45 : enemyHasBall ? -35 : 0);
    y = p.homeY + ballOffsetY * 0.75;

    if (p.role === "DM") {
      x = p.homeX + direction * (hasBall ? 20 : -10);
    }

    if (p.role === "CM" && hasBall) {
      x += direction * 25;
    }
  }

  // Attacking midfielders and wingers move into space.
  else if (["AM", "RW", "LW"].includes(p.role)) {
    x = p.homeX + direction * (hasBall ? 55 : enemyHasBall ? -15 : 15);
    y = p.homeY + ballOffsetY * 0.55;

    if (p.role === "AM" && hasBall) {
      y += Math.sign(ball.y - p.homeY) * 18;
    }
  }

  // Strikers stay ahead and look for space.
  else if (p.role === "ST") {
    x = p.homeX + direction * (hasBall ? 70 : 10);
    y = p.homeY + ballOffsetY * 0.35;

    if (hasBall && ball.owner !== p) {
      x += direction * 12;
    }
  }

  // Team shape shifts as a unit, but not wildly.
  x += clamp(ballOffsetX, -65, 65);
  y += clamp(ballOffsetY, -65, 65);

  // Keep players on the pitch.
  x = clamp(x, field.left + 20, field.right - 20);
  y = clamp(y, field.top + 20, field.bottom - 20);

  return { x, y };
}

function getClosestOutfield(team, targetX, targetY) {
  return getTeam(team)
    .filter(p => p.role !== "GK")
    .sort((a, b) =>
      Math.hypot(a.x - targetX, a.y - targetY) -
      Math.hypot(b.x - targetX, b.y - targetY)
    )[0];
}

function updateTeamShape(dt) {
  for (const p of players) {
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    p.actionTimer = Math.max(0, p.actionTimer - dt);

    if (p === selectedPlayer) continue;

    let target = getTacticalTarget(p);

    // Only one defender/midfielder presses the ball carrier.
    if (ball.owner && ball.owner.team !== p.team && p.role !== "GK") {
      const challenger = getClosestOutfield(p.team, ball.x, ball.y);

      if (challenger === p) {
        const distanceToBall = distance(p, ball);
        const pressDistance = p.role === "CB" ? 145 : 175;

        if (distanceToBall < pressDistance) {
          target = {
            x: ball.x - (p.team === "timed" ? 13 : -13),
            y: ball.y
          };
        }
      }
    }

    // Teammates offer a passing option without crowding the ball.
    if (ball.owner && ball.owner.team === p.team && p !== ball.owner) {
      if (p.role === "ST" || p.role === "AM" || p.role === "RW" || p.role === "LW") {
        const openSpace = Math.abs(p.x - ball.owner.x) > 65;
        if (openSpace) {
          target.x += p.team === "timed" ? 16 : -16;
        }
      }
    }

    moveToward(p, target.x, target.y, dt, false);
  }
}

/* =========================================
   MOVEMENT
========================================= */

function moveToward(p, tx, ty, dt, sprint = false) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);

  if (d < 2) {
    p.vx *= 0.7;
    p.vy *= 0.7;
    return;
  }

  const speed = p.speed * (sprint ? 1.35 : 0.88);
  const desiredVx = dx / d * speed;
  const desiredVy = dy / d * speed;

  const smooth = Math.min(1, dt * 7);
  p.vx = lerp(p.vx, desiredVx, smooth);
  p.vy = lerp(p.vy, desiredVy, smooth);

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  p.facing = p.vx >= 0 ? 1 : -1;
  p.runPhase += d > 4 ? dt * 12 : dt * 3;

  p.x = clamp(p.x, field.left + 15, field.right - 15);
  p.y = clamp(p.y, field.top + 15, field.bottom - 15);
}

function updateControlledPlayer(dt) {
  if (!selectedPlayer) return;

  let dx = joystick.x;
  let dy = joystick.y;

  if (keys.ArrowLeft || keys.a) dx -= 1;
  if (keys.ArrowRight || keys.d) dx += 1;
  if (keys.ArrowUp || keys.w) dy -= 1;
  if (keys.ArrowDown || keys.s) dy += 1;

  const magnitude = Math.hypot(dx, dy);

  if (magnitude > 1) {
    dx /= magnitude;
    dy /= magnitude;
  }

  const p = selectedPlayer;
  const active = magnitude > 0.08;

  if (active) {
    const speed = p.speed * (sprinting && p.stamina > 0 ? 1.55 : 1);
    const targetX = p.x + dx * speed * dt;
    const targetY = p.y + dy * speed * dt;

    moveToward(p, targetX, targetY, dt, false);

    if (sprinting && p.stamina > 0) {
      p.stamina = Math.max(0, p.stamina - 20 * dt);
    }
  } else {
    p.vx *= Math.pow(0.02, dt);
    p.vy *= Math.pow(0.02, dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.stamina = Math.min(100, p.stamina + 9 * dt);
  }

  p.x = clamp(p.x, field.left + 15, field.right - 15);
  p.y = clamp(p.y, field.top + 15, field.bottom - 15);

  if (ball.owner === p) {
    const facing = p.facing || (p.team === "timed" ? 1 : -1);
    const targetBallX = p.x + facing * 22;
    const targetBallY = p.y + dy * 7;

    ball.x = lerp(ball.x, targetBallX, Math.min(1, dt * 14));
    ball.y = lerp(ball.y, targetBallY, Math.min(1, dt * 14));
    ball.vx = p.vx;
    ball.vy = p.vy;
  }
}

/* =========================================
   BALL PHYSICS
========================================= */

function updateBall(dt) {
  if (!ball.owner) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    const drag = Math.pow(0.985, dt * 60);
    ball.vx *= drag;
    ball.vy *= drag;

    ball.height += ball.vz * dt;
    ball.vz -= 470 * dt;

    if (ball.height < 0) {
      ball.height = 0;
      ball.vz = Math.abs(ball.vz) > 50 ? -ball.vz * 0.34 : 0;
    }

    ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.04;

    ball.trail.push({ x: ball.x, y: ball.y, life: 1 });
    if (ball.trail.length > 7) ball.trail.shift();

    for (const t of ball.trail) t.life -= dt * 2.4;
    ball.trail = ball.trail.filter(t => t.life > 0);

    checkBallBounds();
    tryTakeBall();
  }
}

function checkBallBounds() {
  const insideGoal = ball.y > field.goalTop && ball.y < field.goalBottom;

  if (ball.x < field.left) {
    if (insideGoal && ball.x < field.left - field.goalDepth) {
      awardGoal("zorox");
      return;
    }

    if (!insideGoal) {
      ball.x = field.left + ball.radius;
      ball.vx = Math.abs(ball.vx) * 0.72;
    }
  }

  if (ball.x > field.right) {
    if (insideGoal && ball.x > field.right + field.goalDepth) {
      awardGoal("timed");
      return;
    }

    if (!insideGoal) {
      ball.x = field.right - ball.radius;
      ball.vx = -Math.abs(ball.vx) * 0.72;
    }
  }

  if (ball.y < field.top + ball.radius) {
    ball.y = field.top + ball.radius;
    ball.vy = Math.abs(ball.vy) * 0.72;
  }

  if (ball.y > field.bottom - ball.radius) {
    ball.y = field.bottom - ball.radius;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }
}

function tryTakeBall() {
  if (ball.height > 18) return;

  for (const p of players) {
    if (p === ball.owner) continue;

    const d = distance(p, ball);

    if (d < p.radius + ball.radius + 3) {
      if (ball.owner && ball.owner.team === p.team) continue;

      const speed = Math.hypot(ball.vx, ball.vy);

      // A fast ball is harder to control.
      if (speed > 550 && d > 18) continue;

      if (p.role === "GK") {
        const ownGoalX = p.team === "timed" ? field.left : field.right;
        const inBox = Math.abs(p.x - ownGoalX) < 115 &&
          Math.abs(p.y - field.centerY) < 120;

        if (!inBox) continue;
      }

      givePossession(p);
      break;
    }
  }
}

function givePossession(p) {
  ball.owner = p;
  ball.lastTouch = p;
  ball.vx = p.vx;
  ball.vy = p.vy;
  ball.height = 0;
  ball.vz = 0;

  if (p.team === controlledTeam && p !== selectedPlayer) {
    selectPlayer(p);
  }
}

/* =========================================
   PASSING AND SHOOTING
========================================= */

function selectPlayer(p) {
  if (!p || p.team !== controlledTeam) return;

  if (selectedPlayer) selectedPlayer.selected = false;
  selectedPlayer = p;
  selectedPlayer.selected = true;

  ui.player.textContent = "CONTROL: " + p.name.toUpperCase();
}

function findPassTarget(p) {
  const teammates = getTeam(p.team).filter(
    t => t !== p && t.role !== "GK"
  );

  const direction = p.team === "timed" ? 1 : -1;

  let best = null;
  let bestScore = -Infinity;

  for (const mate of teammates) {
    const dx = (mate.x - p.x) * direction;
    const dy = Math.abs(mate.y - p.y);
    const d = Math.hypot(dx, dy);

    if (d < 25 || d > 420) continue;

    const score = dx * 0.9 - dy * 0.28 - d * 0.08;

    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }

  if (!best) {
    best = teammates.sort(
      (a, b) => distance(a, p) - distance(b, p)
    )[0];
  }

  return best;
}

function passBall(p = selectedPlayer) {
  if (!p || ball.owner !== p || p.kickCooldown > 0) return;

  const target = findPassTarget(p);
  if (!target) return;

  const dx = target.x - ball.x;
  const dy = target.y - ball.y;
  const d = Math.max(1, Math.hypot(dx, dy));

  ball.owner = null;
  ball.lastTouch = p;
  ball.vx = dx / d * 390;
  ball.vy = dy / d * 390;
  ball.vz = 12;
  p.kickCooldown = 0.45;
}

function shootBall(p = selectedPlayer) {
  if (!p || ball.owner !== p || p.kickCooldown > 0) return;

  const direction = p.team === "timed" ? 1 : -1;
  const goalX = direction === 1 ? field.right + 35 : field.left - 35;

  const targetY = clamp(
    field.centerY + (ball.y - field.centerY) * 0.45,
    field.goalTop + 18,
    field.goalBottom - 18
  );

  const dx = goalX - ball.x;
  const dy = targetY - ball.y;
  const d = Math.max(1, Math.hypot(dx, dy));

  ball.owner = null;
  ball.lastTouch = p;
  ball.vx = dx / d * 680;
  ball.vy = dy / d * 680;
  ball.vz = 105;
  p.kickCooldown = 0.65;
}

function switchPlayer() {
  const candidates = getTeam(controlledTeam)
    .filter(p => p.role !== "GK")
    .sort((a, b) => distance(a, ball) - distance(b, ball));

  const next = candidates[0];
  if (next) selectPlayer(next);
}

/* =========================================
   OPPONENT AI
========================================= */

function updateOpponentAI(dt) {
  const opponent = controlledTeam === "timed" ? "zorox" : "timed";

  if (!ball.owner || ball.owner.team !== opponent) return;

  const carrier = ball.owner;
  const direction = opponent === "timed" ? 1 : -1;
  const goalX = opponent === "timed" ? field.right : field.left;

  if (carrier.role === "GK") return;

  const distanceToGoal = Math.abs(goalX - carrier.x);

  // AI looks for a shot when near the opponent box.
  if (distanceToGoal < 300 && carrier.kickCooldown <= 0) {
    const keeper = getKeeper(controlledTeam);
    const targetY = clamp(
      keeper.y + rand(-40, 40),
      field.goalTop + 12,
      field.goalBottom - 12
    );

    const shootingLane = Math.abs(carrier.y - field.centerY) < 190;

    if (shootingLane && Math.random() < 0.9 * dt) {
      shootAI(carrier, targetY);
      return;
    }
  }

  // AI passes if surrounded or a teammate is in a better position.
  const nearbyDefenders = getTeam(controlledTeam)
    .filter(p => p.role !== "GK" && distance(p, carrier) < 75);

  if (nearbyDefenders.length >= 2 && Math.random() < dt * 1.4) {
    passAI(carrier);
  }
}

function shootAI(p, targetY) {
  const direction = p.team === "timed" ? 1 : -1;
  const goalX = direction === 1 ? field.right + 35 : field.left - 35;

  const dx = goalX - ball.x;
  const dy = targetY - ball.y;
  const d = Math.max(1, Math.hypot(dx, dy));

  ball.owner = null;
  ball.lastTouch = p;
  ball.vx = dx / d * 630;
  ball.vy = dy / d * 630;
  ball.vz = 100;
  p.kickCooldown = 0.8;
}

function passAI(p) {
  const target = findPassTarget(p);
  if (!target) return;

  const dx = target.x - ball.x;
  const dy = target.y - ball.y;
  const d = Math.max(1, Math.hypot(dx, dy));

  ball.owner = null;
  ball.lastTouch = p;
  ball.vx = dx / d * 370;
  ball.vy = dy / d * 370;
  ball.vz = 10;
  p.kickCooldown = 0.8;
}

/* =========================================
   GOALKEEPER
========================================= */

function updateGoalkeepers(dt) {
  for (const team of ["timed", "zorox"]) {
    const keeper = getKeeper(team);
    if (!keeper || ball.owner === keeper) continue;

    const ownGoalX = team === "timed"
      ? field.left + 35
      : field.right - 35;

    const danger = team === "timed"
      ? clamp((ball.x - field.left) / 430, 0, 1)
      : clamp((field.right - ball.x) / 430, 0, 1);

    const targetX = ownGoalX + (team === "timed" ? 1 : -1) * danger * 38;
    const targetY = clamp(
      ball.y,
      field.centerY - 65,
      field.centerY + 65
    );

    // Keeper can rush a little, but never leaves the penalty zone.
    const closeShot = !ball.owner &&
      Math.abs(ball.x - ownGoalX) < 185 &&
      Math.abs(ball.y - keeper.y) < 95;

    const finalX = closeShot
      ? ownGoalX + (team === "timed" ? 20 : -20)
      : targetX;

    moveToward(keeper, finalX, targetY, dt, closeShot);

    keeper.x = team === "timed"
      ? clamp(keeper.x, field.left + 18, field.left + 115)
      : clamp(keeper.x, field.right - 115, field.right - 18);

    keeper.y = clamp(
      keeper.y,
      field.centerY - 100,
      field.centerY + 100
    );

    // Save a shot if the ball enters the keeper's reach.
    if (!ball.owner && ball.height < 70) {
      const d = distance(keeper, ball);

      if (d < 34) {
        ball.vx = team === "timed"
          ? Math.abs(ball.vx) * 0.72
          : -Math.abs(ball.vx) * 0.72;

        ball.vy += (ball.y - keeper.y) * 2.4;
        ball.vz = 35;
        ball.lastTouch = keeper;
        keeper.action = "save";
        keeper.actionTimer = 0.4;
      }
    }
  }
}

/* =========================================
   GOALS AND MATCH
========================================= */

function awardGoal(team) {
  if (goalCooldown > 0 || matchOver) return;

  score[team]++;
  goalCooldown = 2.0;
  goalFlash = 1.5;

  ui.goal.textContent = "GOAL!";
  ui.goal.classList.add("show");

  setTimeout(() => ui.goal.classList.remove("show"), 1300);

  updateUI();

  setTimeout(() => {
    if (!matchOver) {
      resetPositions(team === "timed" ? "zorox" : "timed");
    }
  }, 1100);
}

function updateClock(dt) {
  if (goalCooldown > 0) {
    goalCooldown = Math.max(0, goalCooldown - dt);
  }

  if (goalFlash > 0) {
    goalFlash = Math.max(0, goalFlash - dt);
  }

  if (matchOver) return;

  remaining = Math.max(0, remaining - dt);

  if (remaining <= 0) {
    matchOver = true;
    running = false;
    ui.status.textContent = "FULL TIME";
    ui.goal.textContent =
      score.timed === score.zorox
        ? "DRAW!"
        : score.timed > score.zorox
          ? "TIMED FC WIN!"
          : "ZOROX FC WIN!";

    ui.goal.classList.add("show");
  }

  updateUI();
}

function updateUI() {
  ui.homeScore.textContent = score.timed;
  ui.awayScore.textContent = score.zorox;

  const min = Math.floor(remaining / 60);
  const sec = Math.floor(remaining % 60);

  ui.time.textContent =
    String(min).padStart(2, "0") + ":" +
    String(sec).padStart(2, "0");

  if (ui.status.textContent !== "FULL TIME") {
    ui.status.textContent = "MATCH";
  }

  if (ball.owner) {
    ui.possession.textContent =
      ball.owner.team.toUpperCase() + " POSSESSION";
  } else {
    ui.possession.textContent = "LOOSE BALL";
  }

  if (selectedPlayer) {
    ui.player.textContent =
      "CONTROL: " + selectedPlayer.name.toUpperCase();
  }
}

/* =========================================
   DRAW PITCH
========================================= */

function drawPitch() {
  ctx.clearRect(0, 0, W, H);

  // Pitch base.
  ctx.fillStyle = "#17643d";
  ctx.fillRect(0, 0, W, H);

  // Alternating grass strips.
  const stripeCount = 10;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0
      ? "rgba(255,255,255,.035)"
      : "rgba(0,0,0,.035)";

    ctx.fillRect(
      field.left + i * field.width / stripeCount,
      field.top,
      field.width / stripeCount,
      field.height
    );
  }

  // Pitch markings.
  ctx.strokeStyle = "rgba(255,255,255,.83)";
  ctx.lineWidth = 3;

  ctx.strokeRect(
    field.left,
    field.top,
    field.width,
    field.height
  );

  ctx.beginPath();
  ctx.moveTo(field.centerX, field.top);
  ctx.lineTo(field.centerX, field.bottom);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(
    field.centerX,
    field.centerY,
    93,
    0,
    Math.PI * 2
  );
  ctx.stroke();

  ctx.fillStyle = "white";
  ctx.beginPath();
  ctx.arc(field.centerX, field.centerY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes.
  ctx.strokeRect(field.left, 235, 170, 290);
  ctx.strokeRect(field.right - 170, 235, 170, 290);

  // Six-yard boxes.
  ctx.strokeRect(field.left, 310, 65, 140);
  ctx.strokeRect(field.right - 65, 310, 65, 140);

  // Penalty spots.
  ctx.beginPath();
  ctx.arc(field.left + 115, field.centerY, 4, 0, Math.PI * 2);
  ctx.arc(field.right - 115, field.centerY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Goal areas.
  ctx.fillStyle = "#d5e5d9";
  ctx.fillRect(field.left - 24, field.goalTop, 24, 160);
  ctx.fillRect(field.right, field.goalTop, 24, 160);

  ctx.strokeStyle = "rgba(255,255,255,.9)";
  ctx.lineWidth = 2;
  ctx.strokeRect(field.left - 24, field.goalTop, 24, 160);
  ctx.strokeRect(field.right, field.goalTop, 24, 160);

  // Corner arcs.
  for (const x of [field.left, field.right]) {
    for (const y of [field.top, field.bottom]) {
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI / 2);
      ctx.stroke();
    }
  }

  // Subtle centre logo.
  ctx.fillStyle = "rgba(255,255,255,.07)";
  ctx.font = "900 23px Arial";
  ctx.textAlign = "center";
  ctx.fillText("TIMED  ×  ZOROX", field.centerX, field.centerY - 118);
}

/* =========================================
   DRAW PLAYERS
========================================= */

function drawPlayer(p) {
  const c = colors[p.team];
  const moving = Math.hypot(p.vx, p.vy) > 15;
  const bob = moving ? Math.sin(p.runPhase) * 2.2 : 0;
  const x = p.x;
  const y = p.y + bob;

  // Player shadow.
  ctx.fillStyle = "rgba(0,0,0,.27)";
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 11, 15, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Selected player ring.
  if (p.selected) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#fff";
    ctx.font = "bold 10px Arial";
    ctx.textAlign = "center";
    ctx.fillText("YOU", x, y - 29);
  }

  // Direction marker.
  ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.beginPath();
  ctx.moveTo(x + p.facing * 16, y - 2);
  ctx.lineTo(x + p.facing * 8, y - 6);
  ctx.lineTo(x + p.facing * 8, y + 2);
  ctx.closePath();
  ctx.fill();

  // Body.
  ctx.fillStyle = c.shirt;
  ctx.beginPath();
  ctx.arc(x, y, p.radius, 0, Math.PI * 2);
  ctx.fill();

  // Shirt trim.
  ctx.strokeStyle = c.trim;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Jersey centre detail.
  ctx.strokeStyle = "rgba(0,0,0,.24)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y - 8);
  ctx.lineTo(x, y + 8);
  ctx.stroke();

  // Number.
  ctx.fillStyle = p.team === "timed" ? "#182c5b" : "#fff";
  ctx.font = "bold 9px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(p.index + 1), x, y + 1);

  // Player name.
  ctx.fillStyle = "#fff";
  ctx.font = "bold 10px Arial";
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "#000";
  ctx.shadowBlur = 4;
  ctx.fillText(p.name, x, y + 30);
  ctx.shadowBlur = 0;

  // Possession indicator.
  if (ball.owner === p) {
    ctx.fillStyle = "#fff4a5";
    ctx.beginPath();
    ctx.arc(x, y - 25, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* =========================================
   DRAW BALL
========================================= */

function drawBall() {
  // Ball trail.
  for (const t of ball.trail) {
    ctx.globalAlpha = Math.max(0, t.life) * 0.22;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(t.x, t.y, 4 * t.life, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const drawY = ball.y - ball.height;

  // Ball shadow.
  ctx.fillStyle = `rgba(0,0,0,${0.25 - Math.min(.13, ball.height / 700)})`;
  ctx.beginPath();
  ctx.ellipse(
    ball.x,
    ball.y + 4,
    9 + ball.height * 0.025,
    5 + ball.height * 0.01,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.save();
  ctx.translate(ball.x, drawY);
  ctx.rotate(ball.spin);

  // White ball.
  ctx.fillStyle = "#f8faf8";
  ctx.beginPath();
  ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
  ctx.fill();

  // Classic dark panels.
  ctx.fillStyle = "#17201b";

  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const px = Math.cos(a) * 3;
    const py = Math.sin(a) * 3;

    ctx.beginPath();
    ctx.arc(px, py, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "#c6d0ca";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Highlight.
  ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.beginPath();
  ctx.arc(-3, -3, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/* =========================================
   GAME LOOP
========================================= */

function update(dt) {
  if (!running || matchOver) return;

  elapsed += dt;

  updateClock(dt);
  updateTeamShape(dt);
  updateControlledPlayer(dt);
  updateOpponentAI(dt);
  updateGoalkeepers(dt);
  updateBall(dt);

  // Keep a player from overlapping the ball carrier.
  if (ball.owner) {
    for (const p of players) {
      if (p === ball.owner || p.role === "GK") continue;

      const d = distance(p, ball.owner);

      if (d < 24) {
        const angle = Math.atan2(
          p.y - ball.owner.y,
          p.x - ball.owner.x
        );

        p.x += Math.cos(angle) * 2;
        p.y += Math.sin(angle) * 2;
      }
    }
  }
}

function render() {
  drawPitch();

  // Draw players behind the ball.
  for (const p of players) {
    drawPlayer(p);
  }

  drawBall();

  if (goalFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${goalFlash * 0.07})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function loop(timestamp) {
  const dt = Math.min(0.033, (timestamp - lastTime) / 1000 || 0);
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(loop);
}

/* =========================================
   TOUCH CONTROLS
========================================= */

const joystickEl = $("joystick");
const knob = $("joyKnob");

let joyPointer = null;

function updateJoystick(event) {
  const rect = joystickEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  let dx = event.clientX - cx;
  let dy = event.clientY - cy;

  const max = rect.width * 0.32;
  const d = Math.hypot(dx, dy);

  if (d > max) {
    dx = dx / d * max;
    dy = dy / d * max;
  }

  joystick.x = dx / max;
  joystick.y = dy / max;

  knob.style.left = `calc(50% + ${dx}px)`;
  knob.style.top = `calc(50% + ${dy}px)`;
}

function resetJoystick() {
  joystick.x = 0;
  joystick.y = 0;
  joystick.active = false;
  joyPointer = null;
  knob.style.left = "50%";
  knob.style.top = "50%";
}

joystickEl.addEventListener("pointerdown", e => {
  e.preventDefault();
  joyPointer = e.pointerId;
  joystick.active = true;
  joystickEl.setPointerCapture(e.pointerId);
  updateJoystick(e);
});

joystickEl.addEventListener("pointermove", e => {
  if (e.pointerId !== joyPointer) return;
  updateJoystick(e);
});

joystickEl.addEventListener("pointerup", e => {
  if (e.pointerId === joyPointer) resetJoystick();
});

joystickEl.addEventListener("pointercancel", resetJoystick);

function bindHoldButton(id, down, up = () => {}) {
  const el = $(id);

  el.addEventListener("pointerdown", e => {
    e.preventDefault();
    down();
  });

  ["pointerup", "pointercancel", "pointerleave"].forEach(type => {
    el.addEventListener(type, up);
  });
}

bindHoldButton("sprintBtn", () => sprinting = true, () => sprinting = false);

$("passBtn").addEventListener("pointerdown", e => {
  e.preventDefault();
  passBall();
});

$("shootBtn").addEventListener("pointerdown", e => {
  e.preventDefault();
  shootBall();
});

$("switchBtn").addEventListener("pointerdown", e => {
  e.preventDefault();
  switchPlayer();
});

/* =========================================
   KEYBOARD CONTROLS
========================================= */

window.addEventListener("keydown", e => {
  keys[e.key] = true;

  if (e.key === " " && !e.repeat) {
    e.preventDefault();
    switchPlayer();
  }

  if (e.key.toLowerCase() === "j" && !e.repeat) passBall();
  if (e.key.toLowerCase() === "k" && !e.repeat) shootBall();
  if (e.key === "Shift") sprinting = true;
});

window.addEventListener("keyup", e => {
  keys[e.key] = false;
  if (e.key === "Shift") sprinting = false;
});

/* =========================================
   PAUSE / RESTART / ORIENTATION
========================================= */

function togglePause() {
  if (matchOver) return;

  running = !running;
  ui.pause.style.display = running ? "none" : "flex";
}

$("pauseBtn").addEventListener("click", togglePause);
$("resumeBtn").addEventListener("click", togglePause);
$("restartBtn").addEventListener("click", resetMatch);

async function requestLandscape() {
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock("landscape");
    }
  } catch (err) {
    // Browser may not permit orientation lock.
  }
}

document.addEventListener("click", requestLandscape, { once: true });
document.addEventListener("touchstart", requestLandscape, { once: true });

/* =========================================
   START
========================================= */

resetMatch();
requestAnimationFrame(loop);
