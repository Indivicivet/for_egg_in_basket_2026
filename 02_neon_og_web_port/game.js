"use strict";

const WIDTH = 1280;
const HEIGHT = 720;

const BASE_FONTSIZE = 24;
const BASE_FONT = BASE_FONTSIZE;
const BIG_FONT = BASE_FONTSIZE * 2;
const TITLE_FONT = BASE_FONTSIZE * 3;
const HUGE_FONT = BASE_FONTSIZE * 4;
const SMALL_FONT = BASE_FONTSIZE * 0.7;

const EGG_TYPES = [
  { col: "blue", striped: false, sprite_name: "egg_blue_dotty" },
  { col: "green", striped: false, sprite_name: "egg_green_dotty" },
  { col: "red", striped: false, sprite_name: "egg_red_dotty" },
  { col: "blue", striped: true, sprite_name: "egg_blue_striped" },
  { col: "green", striped: true, sprite_name: "egg_green_striped" },
  { col: "red", striped: true, sprite_name: "egg_red_striped" },
  { col: "gold", striped: false, sprite_name: "egg_golden" },
];
const EGG_SPRITE_BOT = { x: 62, y: 110 };
const TRASH_SPRITE_MID = { x: 64, y: 66 };
const BASKET_TOP_MID = { x: 63, y: 40 };

const CONVEYOR_BACKWARDS_SOUND_TIME = 0.35;

const ARROW_CHARS = { right: "→", up: "↑", down: "↓", left: "←" };
const WASD = { right: "d", up: "w", down: "s", left: "a" };

const TASK_TYPES = {
  click_egg: { str: "click the egg!" },
  click_next_egg: { str: "click the next egg after the current one!" },
  click_any_xcol: {
    str: "click any %s egg!",
    fmt_col: true,
  },
  click_any_striped: { str: "click any striped egg!" },
  click_n_eggs: {
    str: "click any %d eggs!",
    fmt_n: true,
  },
  keyseq: {
    str: "press the key sequence! %s",
    fmt_arrowseq: true,
  },
  mash_keys: {
    str: "mash any keys!",
  },
};

const STATUS = { not_done: 0, current: 1, done: 2 };
const TASK_STATUS_COLOURS = {
  [STATUS.not_done]: [1, 1, 1],
  [STATUS.current]: [0.6, 0.7, 1],
  [STATUS.done]: [0.5, 1, 0.8],
};

const GRAVITY = 10;
const EGG_Y = 560;
const EGG_MAXFALL = 100;
const MAX_TASKS = 12;

const SCREEN = { splash: 1, game: 2, fadeout: 3, scores: 4 };
const FADEOUT_TIME = 1.5;
const SCORE_FADEIN_TIME = 0.5;

const NEXT_EGG_TIME = 1.6;
const CONVEYOR_SPEED = 60;
const CONVEYOR_BACKSPEED_RATIO = 0.7;
const MAX_LIVES = 4;

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

let currentFontSize = BASE_FONT;

// Assets
let BACKGROUND;
let BG_TITLE;
let EGG_TICK_BEHIND;
let EGG_GREY_CENTER;
let EGG_LIFE_CRACKED;
let EGG_LIFE_INTACT;
let TRASH_CAN;
let BASKET_FRONT;
let BASKET_BACK;
const CONVEYOR_FRAMES = [];
let CURSOR;

let eggHitbox = [];
let eggHitboxWidth = 0;
let eggHitboxHeight = 0;

let DEAD_EGG;
let FINISH_TASK;
let FINISH_EGG;
let FINISH_BASKET;
let EGG_SPAWN;
let CONVEYOR_BACKWARDS;
let MUSIC;
let musicWanted = true;

// Input state
let mouseX = 0;
let mouseY = 0;
let mouseLeftDown = false;

// Toggleable OG preserved bugs (default on)
let bugsEnabled = true;
const BUGS_TOGGLE_RECT = { x: 1110, y: 672, w: 152, h: 32 };

// Game state
let clickHighlights = [];
let screen = SCREEN.splash;
let fadeT = 0;
let t = 0;

let taskQueue = [];
let tasks = [];
let currentTaskIdx = 0;
let currentTask = null;

let spawnedEggs = [];
let fadeoutEggs = [];

let eggsLost = 0;
let eggsCleared = 0;
let basketsCleared = 0;
let lives = MAX_LIVES;

let basketEggsSet = [];
let eggsPerBasket = 2;
let basketEggs = [];
let nextEggTimer = 0;

let eventMsgs = [];
let won = false;

let conveyorMoving = false;
let conveyorT = 0;
let conveyorResetTimer = 0;
let conveyorBackSoundT = 0;

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomNormal(stddev, mean = 0) {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return mean + z * stddev;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function createAudio(src, loop = false) {
  const audio = new Audio(src);
  audio.preload = "auto";
  audio.loop = loop;
  return audio;
}

function playSound(audio) {
  // Matches LÖVE2D Source:play() — calling play() on an already-playing static source is a no-op.
  if (!audio.paused && !audio.ended) {
    return;
  }
  const p = audio.play();
  if (p !== undefined) {
    p.catch(() => {});
  }
}

function ensureMusicStarted() {
  if (musicWanted && MUSIC && MUSIC.paused) {
    const p = MUSIC.play();
    if (p !== undefined) {
      p.catch(() => {});
    }
  }
}

function setColor(r, g, b, a = 1) {
  const cr = Math.round(Math.max(0, Math.min(1, r)) * 255);
  const cg = Math.round(Math.max(0, Math.min(1, g)) * 255);
  const cb = Math.round(Math.max(0, Math.min(1, b)) * 255);
  const ca = Math.max(0, Math.min(1, a));
  const color = `rgb(${cr}, ${cg}, ${cb})`;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.globalAlpha = ca;
}

function setFont(size) {
  currentFontSize = size;
  ctx.font = `${size}px "VCR OSD Mono", monospace`;
  ctx.textBaseline = "top";
}

function drawSprite(sprite, x, y) {
  ctx.drawImage(
    sprite,
    Math.floor((x ?? 0) + 0.5),
    Math.floor((y ?? 0) + 0.5)
  );
}

function drawPrint(text, x, y) {
  ctx.textAlign = "left";
  ctx.fillText(String(text), x, y);
}

function drawPrintf(text, x, y, limit, align = "left") {
  const str = String(text);
  const paragraphs = str.split("\n");
  const lines = [];

  for (const para of paragraphs) {
    const words = para.split(" ");
    let line = "";
    for (const word of words) {
      const candidate = line.length === 0 ? word : `${line} ${word}`;
      if (line.length > 0 && ctx.measureText(candidate).width > limit) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }

  let drawX = x;
  if (align === "center") {
    ctx.textAlign = "center";
    drawX = x + limit / 2;
  } else if (align === "right") {
    ctx.textAlign = "right";
    drawX = x + limit;
  } else {
    ctx.textAlign = "left";
  }

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], drawX, y + i * currentFontSize);
  }
}

function resetTaskProgress() {
  for (const task of tasks) {
    task.status = STATUS.not_done;
    task.progress = null;
  }
  tasks[0].status = STATUS.current;
  currentTaskIdx = 0;
  currentTask = tasks[currentTaskIdx];
  setupCurrentTask();
}

function newBasket(n) {
  const bask = [];
  for (let i = 0; i < n; i++) {
    bask.push(basketEggsSet[i % basketEggsSet.length]);
  }
  return bask;
}

function popRandom(arr) {
  const selected = Math.floor(Math.random() * arr.length);
  return arr.splice(selected, 1)[0];
}

function resetGame() {
  const easyTasks = [
    { tasktype: TASK_TYPES.click_egg },
    { tasktype: TASK_TYPES.click_egg },
    { tasktype: TASK_TYPES.click_egg },
    { tasktype: TASK_TYPES.click_n_eggs, n: 2 },
    { tasktype: TASK_TYPES.click_next_egg },
    { tasktype: TASK_TYPES.click_next_egg },
    { tasktype: TASK_TYPES.keyseq, seq: ["up", "down"] },
    { tasktype: TASK_TYPES.keyseq, seq: ["left", "right"] },
    { tasktype: TASK_TYPES.mash_keys, n: 3 },
  ];

  const mediumTasks = [
    { tasktype: TASK_TYPES.click_next_egg },
    { tasktype: TASK_TYPES.click_any_striped },
    { tasktype: TASK_TYPES.click_n_eggs, n: 2 },
    { tasktype: TASK_TYPES.click_any_xcol, col: "red" },
    { tasktype: TASK_TYPES.click_any_xcol, col: "blue" },
    { tasktype: TASK_TYPES.click_any_xcol, col: "green" },
    { tasktype: TASK_TYPES.keyseq, seq: ["up", "left", "down"] },
    { tasktype: TASK_TYPES.keyseq, seq: ["left", "left", "left"] },
    { tasktype: TASK_TYPES.keyseq, seq: ["down", "down", "down"] },
    { tasktype: TASK_TYPES.mash_keys, n: 5 },
  ];

  const hardTasks = [
    { tasktype: TASK_TYPES.click_n_eggs, n: 3 },
    { tasktype: TASK_TYPES.click_n_eggs, n: 3 },
    { tasktype: TASK_TYPES.keyseq, seq: ["up", "left", "down", "right"] },
    { tasktype: TASK_TYPES.keyseq, seq: ["up", "right", "down", "left"] },
    { tasktype: TASK_TYPES.keyseq, seq: ["down", "down", "right", "right"] },
    { tasktype: TASK_TYPES.keyseq, seq: ["up", "down", "up", "down", "up"] },
    { tasktype: TASK_TYPES.keyseq, seq: ["down", "left", "left", "right", "left"] },
    { tasktype: TASK_TYPES.keyseq, seq: ["left", "down", "left", "down", "left"] },
    { tasktype: TASK_TYPES.keyseq, seq: ["up", "down", "left", "right", "up"] },
    { tasktype: TASK_TYPES.mash_keys, n: 10 },
  ];

  const finaleTasks = [
    { tasktype: TASK_TYPES.click_n_eggs, n: 4 },
    { tasktype: TASK_TYPES.mash_keys, n: 20 },
    {
      tasktype: TASK_TYPES.keyseq,
      seq: [
        "up",
        "up",
        "down",
        "down",
        "left",
        "right",
        "left",
        "right",
        "a",
        "b",
      ],
    },
  ];

  taskQueue = [{ tasktype: TASK_TYPES.click_egg }];
  // 1-indexed i matches original slot schedule:
  // egg, easy, easy, med, easy, med, easy, hard, easy, med, easy, finale
  for (let i = 2; i <= MAX_TASKS; i++) {
    if (i <= 3 || i % 2 === 1) {
      taskQueue.push(popRandom(easyTasks));
    } else if (i <= 6 || i === 10) {
      taskQueue.push(popRandom(mediumTasks));
    } else if (i < MAX_TASKS) {
      taskQueue.push(popRandom(hardTasks));
    } else {
      taskQueue.push(popRandom(finaleTasks));
    }
  }

  tasks = [taskQueue[0]];

  spawnedEggs = [];
  fadeoutEggs = [];

  eggsLost = 0;
  eggsCleared = 0;
  basketsCleared = 0;
  lives = MAX_LIVES;

  basketEggsSet = [];
  for (let i = 0; i < 6; i++) {
    basketEggsSet.push(EGG_TYPES[i]);
  }
  eggsPerBasket = 2;
  basketEggs = newBasket(eggsPerBasket);

  conveyorMoving = true;
  conveyorT = 0;
  conveyorResetTimer = 0;
  conveyorBackSoundT = 0;
  fadeT = 0;

  spawnEgg();

  eventMsgs = [{ str: "begin" }];

  resetTaskProgress();
  screen = SCREEN.game;
  won = false;
}

function drawTasks(offsetX = 0, offsetY = 0) {
  setFont(BASE_FONT);
  setColor(1, 1, 1);
  let textDX = 50 + offsetX;
  let textDY = 40 + offsetY;
  drawPrint("for egg in basket:", textDX, textDY);
  textDX += 50;
  for (const task of tasks) {
    const col = TASK_STATUS_COLOURS[task.status] || [1, 1, 1];
    setColor(col[0], col[1], col[2]);
    textDY += BASE_FONTSIZE * 1.25;
    let taskStr = task.tasktype.str;
    if (task.tasktype.fmt_col != null) {
      taskStr = taskStr.replace("%s", task.col);
    }
    if (task.tasktype.fmt_n != null) {
      taskStr = taskStr.replace("%d", String(task.n));
    }
    if (task.tasktype.fmt_arrowseq != null) {
      let arrStr = "";
      for (const dir of task.seq) {
        arrStr += ARROW_CHARS[dir] || dir;
      }
      taskStr = taskStr.replace("%s", arrStr);
    }
    if (task.progress != null) {
      taskStr = `${taskStr} (${task.progress}/${task.n})`;
    }
    drawPrint(taskStr, textDX, textDY);
    if (task.status === STATUS.current && Math.floor(t * 2) % 2 === 0) {
      drawPrint(">", textDX - 25, textDY);
    }
  }
}

function drawStats(offsetX = 0, offsetY = 0) {
  setColor(1, 1, 1);
  setFont(BASE_FONT);
  const textDX = 800 + offsetX;
  let textDY = 200 + offsetY;
  drawPrint(`eggs cleared: ${eggsCleared}`, textDX, textDY);
  textDY += BASE_FONTSIZE * 1.25;
  drawPrint(`eggs lost: ${eggsLost}`, textDX, textDY);
  textDY += BASE_FONTSIZE * 1.25;
  drawPrint(`baskets cleared: ${basketsCleared}`, textDX, textDY);
}

function isInBugsToggle(x, y) {
  return (
    x >= BUGS_TOGGLE_RECT.x &&
    x <= BUGS_TOGGLE_RECT.x + BUGS_TOGGLE_RECT.w &&
    y >= BUGS_TOGGLE_RECT.y &&
    y <= BUGS_TOGGLE_RECT.y + BUGS_TOGGLE_RECT.h
  );
}

function drawBugsTooltip() {
  const header = bugsEnabled
    ? "OG bugs on (untick to fix):"
    : "OG bugs off (tick to restore):";
  const lines = [
    header,
    "- click-N-eggs requires order 1..N",
    "- overlapping eggs double-complete",
    "- fps-dependent egg fall speed",
    "- conveyor skips frame 9",
  ];

  setFont(SMALL_FONT);
  const padX = 12;
  const padY = 10;
  const lineH = Math.ceil(SMALL_FONT * 1.3);
  let maxW = 0;
  for (const line of lines) {
    const w = ctx.measureText(line).width;
    if (w > maxW) {
      maxW = w;
    }
  }

  const tipW = Math.ceil(maxW + padX * 2);
  const tipH = lines.length * lineH + padY * 2 - 4;
  const tipX = BUGS_TOGGLE_RECT.x + BUGS_TOGGLE_RECT.w - tipW;
  const tipY = BUGS_TOGGLE_RECT.y - tipH - 8;

  setColor(0.08, 0.09, 0.12, 0.92);
  ctx.fillRect(tipX, tipY, tipW, tipH);
  setColor(1, 1, 1, 0.85);
  ctx.lineWidth = 2;
  ctx.strokeRect(tipX, tipY, tipW, tipH);

  if (bugsEnabled) {
    setColor(1, 0.85, 0.55, 1);
  } else {
    setColor(0.5, 1, 0.8, 1);
  }
  drawPrint(lines[0], tipX + padX, tipY + padY);

  setColor(1, 1, 1, 0.95);
  for (let i = 1; i < lines.length; i++) {
    drawPrint(lines[i], tipX + padX, tipY + padY + i * lineH);
  }
}

function drawBugsToggle() {
  const hovered = screen !== SCREEN.fadeout && isInBugsToggle(mouseX, mouseY);
  const alpha = hovered ? 1 : 0.75;
  const boxX = BUGS_TOGGLE_RECT.x + 4;
  const boxY = BUGS_TOGGLE_RECT.y + 6;
  const boxSize = 20;

  setColor(1, 1, 1, alpha);
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxSize, boxSize);

  if (bugsEnabled) {
    ctx.beginPath();
    ctx.moveTo(boxX + 4, boxY + 10);
    ctx.lineTo(boxX + 9, boxY + 15);
    ctx.lineTo(boxX + 16, boxY + 5);
    ctx.stroke();
  }

  setFont(BASE_FONT);
  drawPrint("bugs!?", boxX + boxSize + 10, BUGS_TOGGLE_RECT.y + 4);

  if (hovered) {
    drawBugsTooltip();
  }
}

function drawCursor() {
  setColor(1, 1, 1, 0.5);
  ctx.lineWidth = 1;
  for (const hl of clickHighlights) {
    ctx.beginPath();
    ctx.arc(hl.x, hl.y, (hl.t || 0) * 60, 0, Math.PI * 2);
    ctx.stroke();
  }
  let drawMouseX = mouseX;
  let drawMouseY = mouseY;
  if (mouseLeftDown) {
    drawMouseX += 1;
    drawMouseY += 4;
  }
  setColor(1, 1, 1);
  drawSprite(CURSOR, drawMouseX, drawMouseY);
}

function drawEndgameMessage(y) {
  setFont(HUGE_FONT);
  if (won) {
    setColor(0.3, 1, 0.4);
    drawPrintf("congratulations!", 0, y, WIDTH, "center");
  } else {
    setColor(1, 0.3, 0.3);
    drawPrintf("game over...", 0, y, WIDTH, "center");
  }
}

function draw() {
  setColor(0.25, 0.25, 0.3, 1);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (screen === SCREEN.splash || screen === SCREEN.scores) {
    setColor(1, 1, 1);
    const slowT = t / 4;
    drawSprite(
      BG_TITLE,
      -50 + 80 * (-1 + Math.sin(2 * slowT)),
      80 * (-1 + Math.cos(3 * slowT))
    );
  }

  if (screen === SCREEN.splash) {
    setColor(1, 1, 1);
    setFont(TITLE_FONT);
    drawPrintf("for egg in basket", 0, 200, WIDTH, "center");
    setFont(BASE_FONT);
    const splashLines = [
      "you are tasked with quality assurance for",
      "an premium egg manufacturer. for each egg, please",
      "carefully carry out all of the required assessments.",
      "if an egg's tasks are not completed, unfortunately",
      "that egg must be disposed of. click to start.",
      "good luck!",
    ];
    let drawY = 320;
    for (const line of splashLines) {
      drawPrintf(line, 0, drawY, WIDTH, "center");
      drawY += BASE_FONTSIZE * 1.2;
    }
    setFont(SMALL_FONT);
    const footnoteLines = [
      "you can use WASD for tasks requiring arrow usage.",
      "if not enough eggs are left to complete a task, you will get free progress towards the task so it's possible.",
      "when you clear a basket, you get a life back.",
      'you can press "m" to toggle music.',
    ];
    drawY = 600;
    for (const line of footnoteLines) {
      drawPrintf(line, 0, drawY, WIDTH, "center");
      drawY += BASE_FONTSIZE * 1.2 * 0.7;
    }
    drawBugsToggle();
    drawCursor();
    return;
  }

  if (screen === SCREEN.scores) {
    setFont(BIG_FONT);
    setColor(1, 1, 1);
    drawPrint("final loop", 150, 160);
    drawTasks(75, 190);
    drawStats(0, 60);
    drawEndgameMessage(40);
    setColor(1, 1, 1);
    setFont(BASE_FONT);
    drawPrintf("click anywhere to play again", 0, 630, WIDTH, "center");
    drawBugsToggle();
    if (fadeT < SCORE_FADEIN_TIME) {
      setColor(0, 0, 0, 1 - fadeT / SCORE_FADEIN_TIME);
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    drawCursor();
    return;
  }

  // In-game or fadeout
  setColor(1, 1, 1);
  drawSprite(BACKGROUND);

  drawTasks();

  // Event messages
  setFont(HUGE_FONT);
  for (let i = 0; i < eventMsgs.length; i++) {
    const eventMsg = eventMsgs[i];
    if (i > 0 && eventMsg.dY == null) {
      eventMsg.dY = randomInt(-50, 50);
    }
    const [cr, cg, cb] = eventMsg.col || [1, 1, 1];
    const eventT = eventMsg.t ?? 1;
    const eventDY = eventMsg.dY || 0;
    setColor(cr, cg, cb, 0.7 * (1 - eventT));
    drawPrintf(eventMsg.str, 0, 270 + eventDY + eventT * 10, WIDTH, "center");
  }

  // Fading out eggs
  for (const egg of fadeoutEggs) {
    setColor(1, 1, 1, egg.alpha ?? 0.95);
    drawSprite(
      egg.eggtype.sprite,
      egg.x - EGG_SPRITE_BOT.x,
      egg.y - EGG_SPRITE_BOT.y
    );
  }

  // Current egg highlighter
  setColor(1, 1, 1);
  if (spawnedEggs.length >= 1) {
    const egg = spawnedEggs[0];
    setFont(BIG_FONT);
    drawPrintf("↓", egg.x - 30, egg.y - 150, 60, "center");
  }

  // When bugsEnabled is true, deliberately use 9 frames (skipping conveyor9.png)
  // to preserve the original Lua bug where #CONVEYOR_FRAMES ignored index 0.
  const frameCount = bugsEnabled
    ? CONVEYOR_FRAMES.length - 1
    : CONVEYOR_FRAMES.length;
  const rawFrame = Math.floor((conveyorT * CONVEYOR_SPEED) / 4);
  const convFrameNum = ((rawFrame % frameCount) + frameCount) % frameCount;
  drawSprite(CONVEYOR_FRAMES[convFrameNum], 210, EGG_Y - 5);
  setFont(BASE_FONT);

  // Eggs
  for (let i = 0; i < spawnedEggs.length; i++) {
    const egg = spawnedEggs[i];
    drawSprite(
      egg.eggtype.sprite,
      egg.x - EGG_SPRITE_BOT.x,
      egg.y - EGG_SPRITE_BOT.y
    );
    if (currentTask.hitIdxs && currentTask.hitIdxs.has(i)) {
      setColor(1, 1, 1, 0.6);
      drawSprite(
        EGG_GREY_CENTER,
        egg.x - EGG_SPRITE_BOT.x,
        egg.y - EGG_SPRITE_BOT.y
      );
      setColor(1, 1, 1, 1);
    }
  }

  // Trash can
  drawSprite(
    TRASH_CAN,
    155 - TRASH_SPRITE_MID.x,
    EGG_Y + EGG_MAXFALL - TRASH_SPRITE_MID.y
  );

  // Basket
  const basketX = 1180;
  const basketY = EGG_Y - 150;
  drawSprite(BASKET_BACK, basketX - BASKET_TOP_MID.x, basketY - BASKET_TOP_MID.y);
  setFont(HUGE_FONT);
  setColor(1, 1, 1);
  drawPrintf(basketEggs.length, basketX - 50, basketY - 45, 100, "center");
  drawSprite(
    BASKET_FRONT,
    basketX - BASKET_TOP_MID.x,
    basketY - BASKET_TOP_MID.y
  );

  // Lives
  let lifeDX = 780;
  const lifeDY = 100;
  setFont(BASE_FONT);
  drawPrintf("lives:", lifeDX, lifeDY + 20, 100, "center");
  lifeDX += 100;
  for (let i = 1; i <= MAX_LIVES; i++) {
    drawSprite(lives >= i ? EGG_LIFE_INTACT : EGG_LIFE_CRACKED, lifeDX, lifeDY);
    lifeDX += 60;
  }

  drawStats();
  drawBugsToggle();

  // Screen fadeout
  if (screen === SCREEN.fadeout) {
    setColor(0, 0, 0, fadeT / FADEOUT_TIME);
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    drawEndgameMessage(300);
  }

  drawCursor();
}

function spawnEgg() {
  nextEggTimer = NEXT_EGG_TIME * (1 + randomNormal(0.1, 0));
  if (!conveyorMoving) {
    return;
  }
  if (basketEggs.length > 0) {
    playSound(EGG_SPAWN);
    spawnedEggs.push({
      eggtype: basketEggs[0],
      x: 1000,
      y: EGG_Y,
      vdown: 0,
    });
    basketEggs.shift();
  }
}

function update(dt) {
  t += dt;

  if (screen === SCREEN.splash) {
    return;
  }

  if (screen === SCREEN.scores) {
    fadeT += dt;
    return;
  }

  if (screen === SCREEN.fadeout) {
    fadeT += dt;
    if (fadeT >= FADEOUT_TIME) {
      screen = SCREEN.scores;
      fadeT = 0;
    }
  }

  if (conveyorMoving) {
    conveyorT += dt;
  } else {
    conveyorT -= dt * CONVEYOR_BACKSPEED_RATIO;
  }

  nextEggTimer -= dt;
  if (nextEggTimer < 0) {
    spawnEgg();
  }

  for (let i = 0; i < eventMsgs.length; i++) {
    const eventMsg = eventMsgs[i];
    if (eventMsg.t == null) {
      eventMsg.t = 0;
    }
    eventMsg.t += dt;
    if (eventMsg.t > 1) {
      eventMsgs.splice(i, 1);
    }
  }

  for (let i = 0; i < clickHighlights.length; i++) {
    const click = clickHighlights[i];
    click.t += dt;
    if (click.t > 0.3) {
      clickHighlights.splice(i, 1);
    }
  }

  for (let i = 0; i < fadeoutEggs.length; i++) {
    const egg = fadeoutEggs[i];
    egg.alpha = (egg.alpha ?? 1) - 3 * dt;
    if (egg.alpha < 0) {
      fadeoutEggs.splice(i, 1);
    }
  }

  for (const egg of fadeoutEggs) {
    egg.x -= CONVEYOR_SPEED * dt * 0.5;
    egg.vdown += GRAVITY * dt;
    egg.y += bugsEnabled ? egg.vdown : egg.vdown * 60 * dt;
  }

  if (!conveyorMoving) {
    conveyorBackSoundT += dt;
    if (conveyorBackSoundT >= CONVEYOR_BACKWARDS_SOUND_TIME) {
      conveyorBackSoundT = 0;
      playSound(CONVEYOR_BACKWARDS);
    }

    conveyorResetTimer -= dt;
    if (conveyorResetTimer <= 0) {
      conveyorMoving = true;
    }
  }

  for (let i = 0; i < spawnedEggs.length; i++) {
    const egg = spawnedEggs[i];
    let moveBy = CONVEYOR_SPEED * dt - randomNormal(20, 0) * dt;
    if (!conveyorMoving) {
      moveBy *= -CONVEYOR_BACKSPEED_RATIO;
    }
    egg.x -= moveBy;
    if (egg.x < 200) {
      egg.vdown += GRAVITY * dt;
      egg.y += bugsEnabled ? egg.vdown : egg.vdown * 60 * dt;
      if (egg.y > EGG_Y + EGG_MAXFALL) {
        if (screen !== SCREEN.game) {
          spawnedEggs.shift();
          return;
        }
        eggsLost += 1;
        lives -= 1;
        removeFirstEgg(false);
        eventMsgs.push({ str: "egg failed!", col: [1, 0.3, 0.3] });
        playSound(DEAD_EGG);
        conveyorMoving = false;
        conveyorResetTimer = 1.5;
        if (lives > 0) {
          resetTaskProgress();
        } else {
          screen = SCREEN.fadeout;
          fadeT = 0;
        }
      }
    }
  }
}

function setupCurrentTask() {
  if (currentTask.tasktype === TASK_TYPES.click_egg) {
    if (spawnedEggs.length + basketEggs.length < 1) {
      completeTask();
    }
  } else if (currentTask.tasktype === TASK_TYPES.click_next_egg) {
    if (spawnedEggs.length + basketEggs.length < 2) {
      completeTask();
    }
  } else if (currentTask.tasktype === TASK_TYPES.click_any_xcol) {
    let exists = false;
    for (const egg of spawnedEggs) {
      if (egg.eggtype.col === currentTask.col) {
        exists = true;
      }
    }
    if (!exists) {
      completeTask();
    }
  } else if (currentTask.tasktype === TASK_TYPES.click_any_striped) {
    let exists = false;
    for (const egg of spawnedEggs) {
      if (egg.eggtype.striped) {
        exists = true;
      }
    }
    if (!exists) {
      completeTask();
    }
  } else if (currentTask.tasktype === TASK_TYPES.click_n_eggs) {
    currentTask.excess = 0;
    currentTask.hitIdxs = new Set();
    const totalEggs = spawnedEggs.length + basketEggs.length;
    if (totalEggs < currentTask.n) {
      currentTask.excess = currentTask.n - totalEggs;
      currentTask.progress = currentTask.excess;
      if (currentTask.excess === currentTask.n) {
        completeTask();
      }
    }
  } else if (currentTask.tasktype === TASK_TYPES.keyseq) {
    currentTask.n = currentTask.seq.length;
  }
}

function removeFirstEgg(cleared) {
  spawnedEggs.shift();
  if (lives === 0) {
    return;
  }
  if (spawnedEggs.length === 0 && basketEggs.length === 0) {
    if (!cleared) {
      basketEggs = newBasket(eggsPerBasket);
      return;
    }
    basketsCleared += 1;
    if (tasks.length >= taskQueue.length) {
      screen = SCREEN.fadeout;
      fadeT = 0;
      won = true;
      return;
    }
    tasks.push(taskQueue[tasks.length]);
    if (tasks.length <= 5 || tasks.length % 2 === 1) {
      eggsPerBasket += 1;
    }
    basketEggs = newBasket(eggsPerBasket);
    eventMsgs.push({ str: "basket cleared!", col: [0.3, 1, 0.4] });
    if (lives < MAX_LIVES) {
      lives += 1;
    }
    playSound(FINISH_BASKET);
  } else if (spawnedEggs.length === 0) {
    spawnEgg();
  }
}

function completeTask() {
  currentTask.status = STATUS.done;
  currentTaskIdx += 1;
  if (currentTaskIdx < tasks.length) {
    currentTask = tasks[currentTaskIdx];
    currentTask.status = STATUS.current;
    setupCurrentTask();
    eventMsgs.push({ str: "task completed!" });
    playSound(FINISH_TASK);
    return;
  }
  eventMsgs.push({ str: "egg cleared!", col: [0.3, 1, 0.4] });
  eggsCleared += 1;
  playSound(FINISH_EGG);
  fadeoutEggs.push(spawnedEggs[0]);
  removeFirstEgg(true);
  if (screen === SCREEN.game) {
    resetTaskProgress();
  }
}

function isInEgg(egg, x, y) {
  const relX = Math.floor(x - (egg.x - EGG_SPRITE_BOT.x));
  const relY = Math.floor(y - (egg.y - EGG_SPRITE_BOT.y));
  if (
    relX < 0 ||
    relX >= eggHitboxWidth ||
    relY < 0 ||
    relY >= eggHitboxHeight
  ) {
    return false;
  }
  return eggHitbox[relY][relX];
}

function handleMousePressed(x, y) {
  ensureMusicStarted();
  clickHighlights.push({ x, y, t: 0 });

  if (screen !== SCREEN.fadeout && isInBugsToggle(x, y)) {
    bugsEnabled = !bugsEnabled;
    return;
  }

  if (screen === SCREEN.splash || screen === SCREEN.scores) {
    resetGame();
    return;
  }

  if (screen !== SCREEN.game || spawnedEggs.length === 0) {
    return;
  }

  if (currentTask.tasktype === TASK_TYPES.click_egg) {
    if (isInEgg(spawnedEggs[0], x, y)) {
      completeTask();
    }
  } else if (currentTask.tasktype === TASK_TYPES.click_next_egg) {
    if (spawnedEggs.length < 2) {
      return;
    }
    if (isInEgg(spawnedEggs[1], x, y)) {
      completeTask();
    }
  } else if (currentTask.tasktype === TASK_TYPES.click_any_xcol) {
    for (const egg of spawnedEggs) {
      if (egg.eggtype.col === currentTask.col && isInEgg(egg, x, y)) {
        completeTask();
        if (!bugsEnabled) {
          break;
        }
      }
    }
  } else if (currentTask.tasktype === TASK_TYPES.click_any_striped) {
    for (const egg of spawnedEggs) {
      if (egg.eggtype.striped && isInEgg(egg, x, y)) {
        completeTask();
        if (!bugsEnabled) {
          break;
        }
      }
    }
  } else if (currentTask.tasktype === TASK_TYPES.click_n_eggs) {
    if (currentTask.hitIdxs == null) {
      currentTask.hitIdxs = new Set();
    }
    for (let i = 0; i < spawnedEggs.length; i++) {
      if (isInEgg(spawnedEggs[i], x, y)) {
        currentTask.hitIdxs.add(i);
      }
    }
    let hitCount;
    if (bugsEnabled) {
      // Deliberately mimic Lua's # operator on a sparse table: only counts
      // contiguous indices starting from 0 (Lua index 1).
      hitCount = 0;
      while (currentTask.hitIdxs.has(hitCount)) {
        hitCount += 1;
      }
    } else {
      hitCount = currentTask.hitIdxs.size;
    }
    currentTask.progress = hitCount + (currentTask.excess || 0);
    if (currentTask.progress >= currentTask.n) {
      completeTask();
    }
  }
}

function mapDomKey(domKey) {
  switch (domKey) {
    case "ArrowUp":
      return "up";
    case "ArrowDown":
      return "down";
    case "ArrowLeft":
      return "left";
    case "ArrowRight":
      return "right";
    case "Escape":
      return "escape";
    default:
      return domKey.toLowerCase();
  }
}

function handleKeyPressed(key) {
  if (
    key === "m" &&
    !(
      screen === SCREEN.game &&
      currentTask.tasktype === TASK_TYPES.mash_keys
    )
  ) {
    if (!MUSIC.paused) {
      musicWanted = false;
      MUSIC.pause();
    } else {
      musicWanted = true;
      playSound(MUSIC);
    }
  } else {
    ensureMusicStarted();
  }

  if (screen !== SCREEN.game) {
    return;
  }

  if (currentTask.tasktype === TASK_TYPES.keyseq) {
    const targetKey = currentTask.seq[currentTask.progress || 0];
    const targetWasdKey = WASD[targetKey];
    if (key === targetKey || key === targetWasdKey) {
      currentTask.progress = (currentTask.progress || 0) + 1;
    }
    if (currentTask.progress === currentTask.n) {
      completeTask();
    }
  } else if (currentTask.tasktype === TASK_TYPES.mash_keys) {
    currentTask.progress = (currentTask.progress || 0) + 1;
    if (currentTask.progress >= currentTask.n) {
      completeTask();
    }
  }
}

function canvasCoordsFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * WIDTH,
    y: ((e.clientY - rect.top) / rect.height) * HEIGHT,
  };
}

function setupInput() {
  canvas.addEventListener("mousemove", (e) => {
    const pos = canvasCoordsFromEvent(e);
    mouseX = pos.x;
    mouseY = pos.y;
  });

  canvas.addEventListener("mousedown", (e) => {
    const pos = canvasCoordsFromEvent(e);
    mouseX = pos.x;
    mouseY = pos.y;
    if (e.button === 0) {
      mouseLeftDown = true;
      handleMousePressed(pos.x, pos.y);
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) {
      mouseLeftDown = false;
    }
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  window.addEventListener("keydown", (e) => {
    if (e.repeat) {
      return;
    }
    if (
      e.key === "ArrowUp" ||
      e.key === "ArrowDown" ||
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight" ||
      e.key === " "
    ) {
      e.preventDefault();
    }
    handleKeyPressed(mapDomKey(e.key));
  });
}

function buildEggHitbox(hitboxImg) {
  eggHitboxWidth = hitboxImg.width;
  eggHitboxHeight = hitboxImg.height;
  const offscreen = document.createElement("canvas");
  offscreen.width = eggHitboxWidth;
  offscreen.height = eggHitboxHeight;
  const offCtx = offscreen.getContext("2d");
  offCtx.drawImage(hitboxImg, 0, 0);
  const { data } = offCtx.getImageData(0, 0, eggHitboxWidth, eggHitboxHeight);
  eggHitbox = [];
  for (let y = 0; y < eggHitboxHeight; y++) {
    const row = new Array(eggHitboxWidth);
    for (let x = 0; x < eggHitboxWidth; x++) {
      row[x] = data[(y * eggHitboxWidth + x) * 4 + 3] > 0;
    }
    eggHitbox.push(row);
  }
}

async function init() {
  setColor(0.25, 0.25, 0.3, 1);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  setColor(1, 1, 1);
  ctx.font = "24px monospace";
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  ctx.fillText("loading...", WIDTH / 2, HEIGHT / 2 - 12);

  const fontFace = new FontFace(
    "VCR OSD Mono",
    'url("fonts/VCR_OSD_MONO_1.001.ttf")'
  );
  await fontFace.load();
  document.fonts.add(fontFace);

  const eggSpritePromises = EGG_TYPES.map((eggtype) =>
    loadImage(`graphics/${eggtype.sprite_name}.png`).then((img) => {
      eggtype.sprite = img;
    })
  );

  const conveyorPromises = [];
  for (let i = 0; i <= 9; i++) {
    conveyorPromises.push(
      loadImage(`graphics/conveyor${i}.png`).then((img) => {
        CONVEYOR_FRAMES[i] = img;
      })
    );
  }

  const [
    hitboxImg,
    background,
    bgTitle,
    eggTickBehind,
    eggGreyCenter,
    eggLifeCracked,
    eggLifeIntact,
    trashCan,
    basketFront,
    basketBack,
    cursor,
  ] = await Promise.all([
    loadImage("graphics/egg_hitbox.png"),
    loadImage("graphics/background.png"),
    loadImage("graphics/bg_title.png"),
    loadImage("graphics/egg_tick_behind.png"),
    loadImage("graphics/egg_grey_center.png"),
    loadImage("graphics/egg_life_cracked.png"),
    loadImage("graphics/egg_life_intact.png"),
    loadImage("graphics/trash_can.png"),
    loadImage("graphics/basket_front.png"),
    loadImage("graphics/basket_back.png"),
    loadImage("graphics/cursor.png"),
    ...eggSpritePromises,
    ...conveyorPromises,
  ]);

  buildEggHitbox(hitboxImg);
  BACKGROUND = background;
  BG_TITLE = bgTitle;
  EGG_TICK_BEHIND = eggTickBehind;
  EGG_GREY_CENTER = eggGreyCenter;
  EGG_LIFE_CRACKED = eggLifeCracked;
  EGG_LIFE_INTACT = eggLifeIntact;
  TRASH_CAN = trashCan;
  BASKET_FRONT = basketFront;
  BASKET_BACK = basketBack;
  CURSOR = cursor;

  DEAD_EGG = createAudio("sound/dead_egg.wav");
  FINISH_TASK = createAudio("sound/finish_task.wav");
  FINISH_EGG = createAudio("sound/finish_egg.wav");
  FINISH_BASKET = createAudio("sound/finish_basket.wav");
  EGG_SPAWN = createAudio("sound/egg_spawn.wav");
  CONVEYOR_BACKWARDS = createAudio("sound/conveyor_backwards.wav");
  MUSIC = createAudio("sound/bgmusic.mp3", true);
  ensureMusicStarted();

  setupInput();

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

init();
