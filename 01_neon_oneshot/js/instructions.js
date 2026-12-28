(function () {
  "use strict";

  let nextInstructionId = 1;

  const COMBO_POOL_3 = [
    ["Q", "E", "W"],
    ["W", "D", "S"],
    ["A", "W", "D"],
    ["D", "A", "W"],
    ["Q", "W", "E"],
    ["E", "Q", "S"],
    ["S", "D", "W"],
    ["A", "D", "A"],
    ["E", "W", "D"],
    ["Q", "A", "D"],
  ];

  const COMBO_POOL_4 = [
    ["Q", "E", "W", "S"],
    ["D", "W", "A", "S"],
    ["W", "E", "D", "A"],
    ["A", "Q", "E", "D"],
    ["S", "A", "W", "E"],
    ["E", "R", "W", "D"],
  ];

  const KEY_TO_CODE = {
    W: "KeyW",
    A: "KeyA",
    S: "KeyS",
    D: "KeyD",
    Q: "KeyQ",
    E: "KeyE",
    R: "KeyR",
    F: "KeyF",
    SPACE: "Space",
  };

  function codeToLabel(code) {
    for (const label of Object.keys(KEY_TO_CODE)) {
      if (KEY_TO_CODE[label] === code) return label;
    }
    return null;
  }

  function pickRandom(list, excludeSerialized) {
    if (list.length <= 1) return list[0];
    for (let tries = 0; tries < 8; tries++) {
      const candidate = list[Math.floor(Math.random() * list.length)];
      if (candidate.join(",") !== excludeSerialized) return candidate;
    }
    return list[0];
  }

  function pickRandomItem(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function instructionSignature(kind, opts = {}) {
    return `${kind}:${opts.count || 1}:${Boolean(opts.reverse)}`;
  }

  function lineSignature(line) {
    return instructionSignature(line.kind, {
      count: line.count,
      reverse: line.reverse,
    });
  }

  function instructionLabel(line) {
    if (line.kind === "press_wasd") return line.reverse ? "reverse DSAW" : "press WASD";
    if (line.kind === "key_combo") return "key combo!";
    if (line.kind === "random_key_combo") return "random key combo!";
    if (line.kind === "mash_space") return `mash SPACE x ${line.count}`;
    if (line.kind === "click_egg") return line.count > 1 ? `click egg x ${line.count}` : "click egg";
    if (line.kind === "click_next_egg") return "click next egg";
    if (line.kind === "click_this_text") return line.count > 1 ? `click this text x ${line.count}` : "click this text";
    if (line.kind === "click_red_eggs") return "click red eggs";
    if (line.kind === "click_white_eggs") return "click white eggs";
    if (line.kind === "click_small_eggs") return "click small eggs";
    if (line.kind === "click_big_eggs") return "click big eggs";
    if (line.kind === "click_basket") return "click basket";
    if (line.kind === "shift_click_egg") return "SHIFT + click egg";
    if (line.kind === "if_red_branch") return "if red: click else SPACE";
    return line.kind;
  }

  function rollKeysForLine(line, score) {
    if (line.kind === "press_wasd") {
      line.keys = line.reverse ? ["D", "S", "A", "W"] : ["W", "A", "S", "D"];
      line.targetCount = line.keys.length;
    } else if (line.kind === "key_combo") {
      const prev = line.keys.join(",");
      const pool = line.comboLength >= 4 ? COMBO_POOL_4 : COMBO_POOL_3;
      line.keys = pickRandom(pool, prev).slice();
      line.targetCount = line.keys.length;
    } else if (line.kind === "random_key_combo") {
      const prev = line.keys.join(",");
      const pool = score >= 26 || line.comboLength >= 4 ? COMBO_POOL_4 : COMBO_POOL_3;
      line.keys = pickRandom(pool, prev).slice();
      line.targetCount = line.keys.length;
    } else if (line.kind === "mash_space") {
      line.keys = Array.from({ length: line.count }, () => "SPACE");
      line.targetCount = line.count;
    }
  }

  function createInstruction(kind, opts = {}) {
    const line = {
      id: nextInstructionId++,
      kind,
      count: opts.count || 1,
      reverse: Boolean(opts.reverse),
      comboLength: opts.comboLength || 3,
      // Per-iteration runtime fields
      progress: 0,
      targetCount: opts.count || 1,
      keys: [],
      clickedEggIds: new Set(),
      autoSkipTimer: 0,
      autoSkipMessage: "",
      // Visual state
      scootX: 0,
      shakeTimer: 0,
      flashError: 0,
      popTimer: 0,
      newBadgeTimer: opts.isNew ? 3.2 : 0,
      badgeText: opts.badgeText || (opts.isNew ? "NEW!" : ""),
      slideIn: opts.isNew ? 0 : 1,
      // Cached click bounds written by renderer
      bounds: { x: 0, y: 0, w: 0, h: 0 },
    };
    rollKeysForLine(line, 0);
    return line;
  }

  // Randomize starter pair (1 keyboard step + 1 mouse step, shuffled order) so every run feels fresh.
  const STARTER_KEYBOARD_POOL = [
    { kind: "press_wasd", opts: {} },
    { kind: "key_combo", opts: { comboLength: 3 } },
    { kind: "mash_space", opts: { count: 3 } },
  ];

  const STARTER_MOUSE_POOL = [
    { kind: "click_egg", opts: { count: 1 } },
    { kind: "click_this_text", opts: { count: 1 } },
    { kind: "click_next_egg", opts: {} },
    { kind: "click_egg", opts: { count: 3 } },
  ];

  function createStarterLoop() {
    const kb = pickRandomItem(STARTER_KEYBOARD_POOL);
    const ms = pickRandomItem(STARTER_MOUSE_POOL);
    return shuffleInPlace([
      createInstruction(kb.kind, kb.opts),
      createInstruction(ms.kind, ms.opts),
    ]);
  }

  const MAX_LOOP_LINES = 8;

  // Core pool: every iconic step from the design doc, available right from the first unlock.
  const CORE_STEP_POOL = [
    { kind: "press_wasd", opts: {} },
    { kind: "click_egg", opts: { count: 1 } },
    { kind: "click_next_egg", opts: {} },
    { kind: "click_egg", opts: { count: 3 } },
    { kind: "click_red_eggs", opts: {} },
    { kind: "click_this_text", opts: { count: 1 } },
    { kind: "key_combo", opts: { comboLength: 3 } },
    { kind: "click_small_eggs", opts: {} },
    { kind: "click_big_eggs", opts: {} },
    { kind: "click_basket", opts: {} },
    { kind: "mash_space", opts: { count: 3 } },
  ];

  // Spicy pool: joins the random draw once the loop already has 4+ lines.
  const SPICY_STEP_POOL = [
    { kind: "random_key_combo", opts: { comboLength: 3 } },
    { kind: "shift_click_egg", opts: {} },
    { kind: "if_red_branch", opts: {} },
    { kind: "click_white_eggs", opts: {} },
    { kind: "click_this_text", opts: { count: 2 } },
    { kind: "press_wasd", opts: { reverse: true } },
    { kind: "click_egg", opts: { count: 5 } },
  ];

  function getMatchingEggs(kind, beltEggs) {
    if (kind === "click_red_eggs") {
      return beltEggs.filter((e) => e.color === "red");
    }
    if (kind === "click_white_eggs") {
      return beltEggs.filter((e) => e.color === "white");
    }
    if (kind === "click_small_eggs") {
      return beltEggs.filter((e) => e.size === "small");
    }
    if (kind === "click_big_eggs") {
      return beltEggs.filter((e) => e.size === "big");
    }
    return [];
  }

  function isBeltFilterKind(kind) {
    return (
      kind === "click_red_eggs" ||
      kind === "click_white_eggs" ||
      kind === "click_small_eggs" ||
      kind === "click_big_eggs"
    );
  }

  // Clears per-egg checkmarks and re-rolls random key combos so players can read ahead accurately.
  // Normal `key_combo` keeps its fixed key sequence across eggs.
  function resetLoopForNewEgg(loop, score = 0) {
    loop.forEach((line) => {
      line.progress = 0;
      line.clickedEggIds = new Set();
      line.autoSkipTimer = 0;
      line.autoSkipMessage = "";
      line.scootX = 0;
      if (isBeltFilterKind(line.kind)) {
        line.targetCount = 0;
      } else if (
        line.kind === "press_wasd" ||
        line.kind === "random_key_combo" ||
        line.kind === "mash_space"
      ) {
        rollKeysForLine(line, score);
      } else if (line.kind === "key_combo") {
        line.targetCount = line.keys.length;
      }
    });
  }

  function getBasketSize(basketNum) {
    if (basketNum <= 2) return 3;
    if (basketNum <= 4) return 4;
    return 5;
  }

  // Prepares a line right as the execution arrow enters it for the current egg.
  function prepareInstructionForEgg(line, beltEggs, score, totalRemainingInBasket = 2) {
    line.progress = 0;
    line.clickedEggIds = new Set();
    line.autoSkipTimer = 0;
    line.autoSkipMessage = "";
    line.scootX = 0;

    if (
      line.kind === "press_wasd" ||
      line.kind === "key_combo" ||
      line.kind === "random_key_combo" ||
      line.kind === "mash_space"
    ) {
      if (!line.keys || line.keys.length === 0) {
        rollKeysForLine(line, score);
      } else {
        line.targetCount = line.keys.length;
      }
    } else if (line.kind === "click_egg" || line.kind === "click_this_text") {
      line.targetCount = line.count;
    } else if (line.kind === "click_next_egg") {
      line.targetCount = 1;
      // On the final egg of a finite basket there is no next egg, so auto-complete cleanly.
      if (beltEggs.length < 2 && totalRemainingInBasket <= 1) {
        line.autoSkipMessage = "last egg!";
        line.autoSkipTimer = 0.28;
      }
    } else if (isBeltFilterKind(line.kind)) {
      const matches = getMatchingEggs(line.kind, beltEggs);
      line.targetCount = matches.length;
      if (matches.length === 0) {
        const label =
          line.kind === "click_red_eggs"
            ? "0 red!"
            : line.kind === "click_white_eggs"
              ? "0 white!"
              : line.kind === "click_small_eggs"
                ? "0 small!"
                : "0 big!";
        line.autoSkipMessage = label;
        line.autoSkipTimer = 0.28;
      }
    } else {
      line.targetCount = 1;
    }
  }

  function pickRandomNewStep(loop, includeSpicy) {
    const existingSigs = new Set(loop.map(lineSignature));
    const existingKinds = new Set(loop.map((l) => l.kind));
    const lastKind = loop.length > 0 ? loop[loop.length - 1].kind : null;

    const pool = includeSpicy ? CORE_STEP_POOL.concat(SPICY_STEP_POOL) : CORE_STEP_POOL;

    // First prefer completely unseen kinds so the loop stays varied and non-repetitive.
    let candidates = pool.filter((item) => !existingKinds.has(item.kind));

    // Fallback: allow distinct variants (e.g., click_egg x 3 alongside click_egg x 1) if not back-to-back.
    if (candidates.length === 0) {
      candidates = pool.filter(
        (item) =>
          !existingSigs.has(instructionSignature(item.kind, item.opts)) &&
          item.kind !== lastKind
      );
    }

    if (candidates.length === 0) {
      candidates = pool.filter((item) => item.kind !== lastKind);
    }

    const picked = pickRandomItem(candidates);
    return createInstruction(picked.kind, {
      ...picked.opts,
      isNew: true,
      badgeText: "NEW!",
    });
  }

  function tryRandomUpgrade(loop, score) {
    const upgrades = [];

    loop.forEach((line) => {
      if (line.kind === "click_egg" && line.count === 1) {
        upgrades.push(() => {
          line.count = 3;
          line.badgeText = "x3!";
          return { banner: "LINE UPGRADED!", detail: "click egg x 3", line };
        });
      } else if (line.kind === "click_egg" && line.count === 3) {
        upgrades.push(() => {
          line.count = 5;
          line.badgeText = "x5!";
          return { banner: "CLICK FRENZY!", detail: "click egg x 5", line };
        });
      } else if (line.kind === "click_this_text" && line.count === 1) {
        upgrades.push(() => {
          line.count = 2;
          line.badgeText = "x2!";
          return { banner: "LINE UPGRADED!", detail: "click this text x 2", line };
        });
      } else if (line.kind === "press_wasd" && !line.reverse) {
        upgrades.push(() => {
          line.reverse = true;
          line.badgeText = "FLIP!";
          rollKeysForLine(line, score);
          return { banner: "REVERSE WASD!", detail: "press DSAW", line };
        });
      } else if (
        (line.kind === "key_combo" || line.kind === "random_key_combo") &&
        line.comboLength < 4
      ) {
        upgrades.push(() => {
          line.comboLength = 4;
          line.badgeText = "4-KEY!";
          rollKeysForLine(line, score);
          return {
            banner: "LONGER COMBO!",
            detail: line.kind === "random_key_combo" ? "4-key random combo!" : "4-key combo!",
            line,
          };
        });
      }
    });

    if (upgrades.length === 0) return null;
    const res = pickRandomItem(upgrades)();
    res.line.newBadgeTimer = 3.2;
    res.line.slideIn = 0.15;
    return {
      banner: res.banner,
      detail: res.detail,
      lineId: res.line.id,
    };
  }

  // Called when a finite basket finishes: appends the next QA rule to the end of `loop`.
  function appendRuleForNextBasket(loop, completedBasketNum, score) {
    const includeSpicy = loop.length >= 4 || completedBasketNum >= 3;

    if (loop.length < MAX_LOOP_LINES) {
      const added = pickRandomNewStep(loop, includeSpicy);
      if (added.kind === "random_key_combo") rollKeysForLine(added, score);
      loop.push(added);
      return {
        banner: `BASKET #${completedBasketNum} CLEAR!`,
        detail: `+ ${instructionLabel(added)}`,
        lineId: added.id,
      };
    }

    // Loop is full (8 lines): randomly either upgrade an existing line in place,
    // or drop the oldest top line and append a fresh random line to the bottom.
    if (Math.random() < 0.35) {
      const upgraded = tryRandomUpgrade(loop, score);
      if (upgraded) {
        return {
          banner: `BASKET #${completedBasketNum} CLEAR!`,
          detail: upgraded.detail,
          lineId: upgraded.lineId,
        };
      }
    }

    loop.shift();
    const added = pickRandomNewStep(loop, true);
    if (added.kind === "random_key_combo") rollKeysForLine(added, score);
    loop.push(added);
    return {
      banner: `BASKET #${completedBasketNum} CLEAR!`,
      detail: `+ ${instructionLabel(added)}`,
      lineId: added.id,
    };
  }

  function loopNeedsRedEggs(loop) {
    return loop.some(
      (l) => l.kind === "click_red_eggs" || l.kind === "if_red_branch"
    );
  }

  window.LoopInstructions = {
    KEY_TO_CODE,
    codeToLabel,
    createInstruction,
    createStarterLoop,
    getBasketSize,
    resetLoopForNewEgg,
    prepareInstructionForEgg,
    getMatchingEggs,
    isBeltFilterKind,
    appendRuleForNextBasket,
    loopNeedsRedEggs,
  };
})();
