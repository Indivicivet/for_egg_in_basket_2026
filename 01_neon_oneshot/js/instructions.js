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
    return line;
  }

  function createStarterLoop() {
    return [
      createInstruction("press_wasd"),
      createInstruction("click_egg", { count: 1 }),
    ];
  }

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

  // Clears per-egg checkmarks and transient state on every line before a new egg starts.
  function resetLoopForNewEgg(loop) {
    loop.forEach((line) => {
      line.progress = 0;
      line.clickedEggIds = new Set();
      line.autoSkipTimer = 0;
      line.autoSkipMessage = "";
      line.scootX = 0;
      if (isBeltFilterKind(line.kind)) {
        line.targetCount = 0;
      }
    });
  }

  // Prepares a line right as the execution arrow enters it for the current egg.
  function prepareInstructionForEgg(line, beltEggs, score) {
    line.progress = 0;
    line.clickedEggIds = new Set();
    line.autoSkipTimer = 0;
    line.autoSkipMessage = "";
    line.scootX = 0;

    if (line.kind === "press_wasd") {
      line.keys = line.reverse ? ["D", "S", "A", "W"] : ["W", "A", "S", "D"];
      line.targetCount = line.keys.length;
    } else if (line.kind === "key_combo") {
      const prev = line.keys.join(",");
      const pool = score >= 26 || line.comboLength >= 4 ? COMBO_POOL_4 : COMBO_POOL_3;
      line.keys = pickRandom(pool, prev).slice();
      line.targetCount = line.keys.length;
    } else if (line.kind === "mash_space") {
      line.keys = Array.from({ length: line.count }, () => "SPACE");
      line.targetCount = line.count;
    } else if (line.kind === "click_egg" || line.kind === "click_this_text") {
      line.targetCount = line.count;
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

  // Computes the score threshold for the next "new stuff" event.
  // First unlock happens at 2 eggs so players feel escalation immediately, then every 3 eggs.
  function getNextMilestone(currentScore) {
    if (currentScore < 2) return 2;
    return 2 + (Math.floor((currentScore - 2) / 3) + 1) * 3;
  }

  function eggsUntilNextMilestone(currentScore) {
    return getNextMilestone(currentScore) - currentScore;
  }

  function isMilestoneScore(score) {
    if (score === 2) return true;
    return score > 2 && (score - 2) % 3 === 0;
  }

  // Applies the milestone mutation ("new stuff comes in every n eggs") to `loop`.
  // Returns { banner, detail, lineId } describing what changed.
  function applyMilestoneToLoop(loop, score) {
    if (score === 2) {
      const added = createInstruction("click_this_text", {
        isNew: true,
        badgeText: "NEW!",
      });
      loop.push(added);
      return {
        banner: "NEW LINE ADDED!",
        detail: "click this text",
        lineId: added.id,
      };
    }

    if (score === 5) {
      const added = createInstruction("click_next_egg", {
        isNew: true,
        badgeText: "NEW!",
      });
      const idx = loop.findIndex((l) => l.kind === "click_egg");
      loop.splice(idx >= 0 ? idx + 1 : loop.length, 0, added);
      return {
        banner: "NEW LINE ADDED!",
        detail: "click next egg",
        lineId: added.id,
      };
    }

    if (score === 8) {
      const added = createInstruction("click_egg", {
        count: 3,
        isNew: true,
        badgeText: "NEW!",
      });
      const idx = loop.findIndex((l) => l.kind === "click_next_egg");
      loop.splice(idx >= 0 ? idx + 1 : loop.length, 0, added);
      return {
        banner: "NEW LINE ADDED!",
        detail: "click egg x 3",
        lineId: added.id,
      };
    }

    if (score === 11) {
      const added = createInstruction("click_red_eggs", {
        isNew: true,
        badgeText: "NEW!",
      });
      const idx = loop.findIndex((l) => l.kind === "click_this_text");
      loop.splice(idx >= 0 ? idx : loop.length, 0, added);
      return {
        banner: "NEW LINE ADDED!",
        detail: "click red eggs",
        lineId: added.id,
      };
    }

    if (score === 14) {
      const added = createInstruction("key_combo", {
        comboLength: 3,
        isNew: true,
        badgeText: "NEW!",
      });
      loop.push(added);
      return {
        banner: "KEY COMBO UNLOCKED!",
        detail: "key combo!",
        lineId: added.id,
      };
    }

    if (score === 17) {
      const added = createInstruction("click_small_eggs", {
        isNew: true,
        badgeText: "NEW!",
      });
      loop.push(added);
      return {
        banner: "NEW LINE ADDED!",
        detail: "click small eggs",
        lineId: added.id,
      };
    }

    // Egg 20+: loop is at 8 lines (full code block height). Mutate, upgrade, or shuffle!
    const tier = Math.floor((score - 20) / 3);

    if (tier === 0) {
      // Replace single click_egg with click_basket
      const idx = loop.findIndex((l) => l.kind === "click_egg" && l.count === 1);
      const replaced = createInstruction("click_basket", {
        isNew: true,
        badgeText: "NEW!",
      });
      if (idx >= 0) loop[idx] = replaced;
      else loop[0] = replaced;
      return {
        banner: "LOOP MUTATED!",
        detail: "click basket",
        lineId: replaced.id,
      };
    }

    if (tier === 1) {
      const line = loop.find((l) => l.kind === "click_this_text");
      if (line) {
        line.count = 2;
        line.newBadgeTimer = 3.2;
        line.badgeText = "x2!";
        line.slideIn = 0;
        return {
          banner: "LINE UPGRADED!",
          detail: "click this text x 2",
          lineId: line.id,
        };
      }
    }

    if (tier === 2) {
      const idx = loop.findIndex((l) => l.kind === "click_next_egg");
      const replaced = createInstruction("if_red_branch", {
        isNew: true,
        badgeText: "NEW!",
      });
      if (idx >= 0) loop[idx] = replaced;
      else loop.splice(2, 1, replaced);
      return {
        banner: "BRANCH ADDED!",
        detail: "if red: click else: SPACE",
        lineId: replaced.id,
      };
    }

    if (tier === 3) {
      const idx = loop.findIndex((l) => l.kind === "click_small_eggs");
      const replaced = createInstruction("click_big_eggs", {
        isNew: true,
        badgeText: "SWAP!",
      });
      if (idx >= 0) loop[idx] = replaced;
      return {
        banner: "SIZE FLIP!",
        detail: "click big eggs",
        lineId: replaced.id,
      };
    }

    if (tier === 4) {
      const line = loop.find((l) => l.kind === "press_wasd");
      if (line) {
        line.reverse = true;
        line.newBadgeTimer = 3.5;
        line.badgeText = "FLIP!";
        line.slideIn = 0;
        return {
          banner: "REVERSE WASD!",
          detail: "press DSAW",
          lineId: line.id,
        };
      }
    }

    if (tier === 5) {
      const idx = loop.findIndex((l) => l.kind === "click_basket");
      const replaced = createInstruction("shift_click_egg", {
        isNew: true,
        badgeText: "NEW!",
      });
      if (idx >= 0) loop[idx] = replaced;
      else loop[1] = replaced;
      return {
        banner: "CHORD UNLOCKED!",
        detail: "SHIFT + click egg",
        lineId: replaced.id,
      };
    }

    if (tier === 6) {
      const line = loop.find((l) => l.kind === "click_egg" && l.count >= 3);
      if (line) {
        line.count = 5;
        line.newBadgeTimer = 3.2;
        line.badgeText = "x5!";
        line.slideIn = 0;
        return {
          banner: "CLICK FRENZY!",
          detail: "click egg x 5",
          lineId: line.id,
        };
      }
    }

    if (tier === 7) {
      const idx = loop.findIndex((l) => l.kind === "click_red_eggs");
      const replaced = createInstruction("click_white_eggs", {
        isNew: true,
        badgeText: "SWAP!",
      });
      if (idx >= 0) loop[idx] = replaced;
      return {
        banner: "COLOR FLIP!",
        detail: "click white eggs",
        lineId: replaced.id,
      };
    }

    if (tier === 8) {
      const idx = loop.findIndex((l) => l.kind === "click_big_eggs");
      const replaced = createInstruction("mash_space", {
        count: 3,
        isNew: true,
        badgeText: "NEW!",
      });
      if (idx >= 0) loop[idx] = replaced;
      return {
        banner: "SPACE MASH!",
        detail: "press SPACE x 3",
        lineId: replaced.id,
      };
    }

    // Endless high-level loop chaos: alternate shuffling order and spicy swaps
    if (tier % 2 === 1) {
      const a = Math.floor(Math.random() * loop.length);
      let b = (a + 1 + Math.floor(Math.random() * (loop.length - 1))) % loop.length;
      const tmp = loop[a];
      loop[a] = loop[b];
      loop[b] = tmp;
      loop[a].newBadgeTimer = 2.8;
      loop[a].badgeText = "MOVED";
      loop[a].slideIn = 0.2;
      loop[b].newBadgeTimer = 2.8;
      loop[b].badgeText = "MOVED";
      loop[b].slideIn = 0.2;
      return {
        banner: "LOOP SHUFFLED!",
        detail: "watch the line order!",
        lineId: loop[a].id,
      };
    }

    // Otherwise flip one filter/direction line to break muscle memory
    const wasd = loop.find((l) => l.kind === "press_wasd");
    if (wasd && Math.random() < 0.45) {
      wasd.reverse = !wasd.reverse;
      wasd.newBadgeTimer = 3.0;
      wasd.badgeText = "FLIP!";
      wasd.slideIn = 0.1;
      return {
        banner: wasd.reverse ? "REVERSE WASD!" : "NORMAL WASD!",
        detail: wasd.reverse ? "press DSAW" : "press WASD",
        lineId: wasd.id,
      };
    }

    const filterIdx = loop.findIndex((l) => isBeltFilterKind(l.kind));
    if (filterIdx >= 0) {
      const choices = [
        "click_red_eggs",
        "click_white_eggs",
        "click_small_eggs",
        "click_big_eggs",
      ].filter((k) => k !== loop[filterIdx].kind);
      const nextKind = choices[Math.floor(Math.random() * choices.length)];
      const replaced = createInstruction(nextKind, {
        isNew: true,
        badgeText: "SWAP!",
      });
      loop[filterIdx] = replaced;
      const labels = {
        click_red_eggs: "click red eggs",
        click_white_eggs: "click white eggs",
        click_small_eggs: "click small eggs",
        click_big_eggs: "click big eggs",
      };
      return {
        banner: "TARGET SWAPPED!",
        detail: labels[nextKind],
        lineId: replaced.id,
      };
    }

    return {
      banner: "SPEED UP!",
      detail: "belt faster!",
      lineId: loop[0].id,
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
    resetLoopForNewEgg,
    prepareInstructionForEgg,
    getMatchingEggs,
    isBeltFilterKind,
    getNextMilestone,
    eggsUntilNextMilestone,
    isMilestoneScore,
    applyMilestoneToLoop,
    loopNeedsRedEggs,
  };
})();
