(function () {
  "use strict";

  const LAYOUT = window.GAME_LAYOUT;
  const INST = window.LoopInstructions;

  const STORAGE_KEY = "for_egg_in_basket_best_v1";
  const EGG_SPACING = 148;
  const MAX_BELT_EGGS = 5;
  const MAX_LIVES = 3;

  let nextEggId = 1;

  function pointInRect(px, py, rect, pad = 0) {
    return (
      px >= rect.x - pad &&
      px <= rect.x + rect.w + pad &&
      py >= rect.y - pad &&
      py <= rect.y + rect.h + pad
    );
  }

  function loadBestScore() {
    try {
      const val = parseInt(window.localStorage.getItem(STORAGE_KEY) || "0", 10);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveBestScore(score) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(score));
    } catch (_) {
      // Storage unavailable (e.g. restricted context); ignore silently.
    }
  }

  class ForEggInBasketGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new window.GameRenderer(canvas);
      this.sound = new window.SoundEngine();

      this.state = {
        mode: "title", // "title" | "playing" | "paused" | "gameover"
        time: 0,
        beltScroll: 0,
        beatPulse: 0,

        score: 0,
        bestScore: loadBestScore(),
        isNewBest: false,
        lives: MAX_LIVES,
        maxLives: MAX_LIVES,
        streak: 0,
        scorePop: 0,

        loop: INST.createStarterLoop(),
        currentLineIndex: 0,

        basketNum: 1,
        basketTotal: 3,
        basketRemainingToSpawn: 0,
        basketOutcomes: [],
        basketTransitionTimer: 0,
        pendingNextBasket: false,

        beltEggs: [],
        tossingEggs: [],
        fallingEggs: [],
        launchingEggs: [],
        binSplats: [],
        particles: [],
        floaters: [],

        danger: 0,
        beltPauseTimer: 0,
        failurePauseTimer: 0,
        lineSlowTimer: 0,
        inputGraceTimer: 0,
        basketBounce: 0,
        recentSizes: [],

        bannerTimer: 0,
        bannerTitle: "",
        bannerSubtitle: "",

        shakeTime: 0,
        shakeDuration: 0.25,
        shakeIntensity: 0,

        mouse: { x: 600, y: 360 },
        hoveredEggId: null,
        hoveredLineId: null,
        hoveredTarget: null,
        hoveredButton: null,
        shiftHeld: false,
        muted: false,
      };

      this._initTitleBelt();
      this._bindEvents();

      this.lastTimestamp = performance.now();
      requestAnimationFrame((ts) => this._frame(ts));
    }

    _makeEggTraits() {
      const s = this.state;
      // Avoid 3 identical sizes in a row so big/small mix stays lively
      let size;
      if (
        s.recentSizes.length >= 2 &&
        s.recentSizes[s.recentSizes.length - 1] === s.recentSizes[s.recentSizes.length - 2]
      ) {
        size = s.recentSizes[s.recentSizes.length - 1] === "big" ? "small" : "big";
      } else {
        size = Math.random() < 0.5 ? "big" : "small";
      }
      s.recentSizes.push(size);
      if (s.recentSizes.length > 4) s.recentSizes.shift();

      // Bias red egg spawns cleanly when red-egg instructions are in the loop
      const needsRed = s.mode === "playing" && INST.loopNeedsRedEggs(s.loop);
      const redCountOnBelt =
        s.beltEggs.filter((e) => e.color === "red").length +
        s.tossingEggs.filter((e) => e.color === "red").length;

      let color;
      if (needsRed && redCountOnBelt === 0) {
        color = "red";
      } else {
        const redChance = needsRed ? 0.46 : 0.36;
        color = Math.random() < redChance ? "red" : "white";
      }

      return { color, size };
    }

    _createEgg(x, y, onBelt, forcedTraits = null) {
      const { color, size } = forcedTraits || this._makeEggTraits();
      return {
        id: nextEggId++,
        x,
        y,
        color,
        size,
        onBelt,
        rotation: 0,
        wobblePhase: Math.random() * Math.PI * 2,
        squashTimer: 0,
        // Toss / fall / launch kinematics
        vx: 0,
        vy: 0,
        vRot: 0,
        tossT: 0,
        tossDur: 0.36,
        startX: x,
        startY: y,
      };
    }

    _eggFloaterY(egg) {
      const ry = egg.size === "big" ? 31 : 21;
      return egg.y - ry * 2 - 44;
    }

    _initTitleBelt() {
      const s = this.state;
      s.beltEggs = [];
      s.tossingEggs = [];
      s.fallingEggs = [];
      s.launchingEggs = [];
      s.binSplats = [];
      // Showcase all 4 egg varieties from the design sketch right on the title belt!
      const showcase = [
        { x: 310, color: "red", size: "big" },
        { x: 470, color: "white", size: "big" },
        { x: 635, color: "red", size: "small" },
        { x: 800, color: "white", size: "small" },
      ];
      showcase.forEach((item) => {
        s.beltEggs.push(
          this._createEgg(item.x, LAYOUT.belt.topY, true, {
            color: item.color,
            size: item.size,
          })
        );
      });
    }

    _remainingEggsInBasket() {
      const s = this.state;
      return s.beltEggs.length + s.tossingEggs.length + s.basketRemainingToSpawn;
    }

    _startBasket(basketNum, isFirstBasket) {
      const s = this.state;
      s.basketNum = basketNum;
      s.basketTotal = INST.getBasketSize(basketNum);
      s.basketOutcomes = [];
      s.pendingNextBasket = false;
      s.basketBounce = 1;

      // Put 2 starter eggs onto the right half of the belt and keep the rest visibly inside the basket
      const initialOnBelt = Math.min(2, s.basketTotal);
      const startX = isFirstBasket ? 540 : 625;
      s.beltEggs = [];
      s.tossingEggs = [];
      for (let i = 0; i < initialOnBelt; i++) {
        s.beltEggs.push(this._createEgg(startX + i * EGG_SPACING, LAYOUT.belt.topY, true));
      }
      s.basketRemainingToSpawn = s.basketTotal - initialOnBelt;

      s.currentLineIndex = 0;
      INST.resetLoopForNewEgg(s.loop, s.score);
      INST.prepareInstructionForEgg(s.loop[0], s.beltEggs, s.score, this._remainingEggsInBasket());
    }

    startNewRun() {
      this.sound.unlock();
      const s = this.state;

      s.mode = "playing";
      s.score = 0;
      s.isNewBest = false;
      s.lives = MAX_LIVES;
      s.streak = 0;
      s.scorePop = 0;
      s.danger = 0;
      s.beltPauseTimer = 0.25;
      s.failurePauseTimer = 0;
      s.basketTransitionTimer = 0;
      s.pendingNextBasket = false;
      s.lineSlowTimer = 0;
      s.inputGraceTimer = 0.1;
      s.bannerTimer = 0;
      s.binSplats = [];
      s.particles = [];
      s.floaters = [];
      s.fallingEggs = [];
      s.launchingEggs = [];
      s.tossingEggs = [];
      s.recentSizes = [];

      s.loop = INST.createStarterLoop();
      this._startBasket(1, true);

      this.sound.setMusicParams({ bpm: 126, intensity: 0, danger: 0, pitchShift: 0 });
      this.sound.startMusic();
      this.sound.playLineDone(2);
      this._spawnFloater("BASKET #1!", 410, 220, "#28A96A", 28);
    }

    _tossEggFromBasket() {
      const s = this.state;
      if (s.mode === "playing") {
        if (s.basketRemainingToSpawn <= 0) return;
        s.basketRemainingToSpawn--;
      }
      const b = LAYOUT.basket;
      const egg = this._createEgg(b.mouthX, b.mouthY, false);
      egg.startX = b.mouthX;
      egg.startY = b.mouthY;
      egg.tossT = 0;
      egg.tossDur = 0.36;
      s.tossingEggs.push(egg);
      s.basketBounce = 1;
      if (s.mode === "playing") {
        this.sound.playEggDropFromBasket();
      }
    }

    _clientToCanvas(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) * LAYOUT.W) / rect.width,
        y: ((clientY - rect.top) * LAYOUT.H) / rect.height,
      };
    }

    _bindEvents() {
      this.canvas.addEventListener("pointermove", (e) => {
        const pt = this._clientToCanvas(e.clientX, e.clientY);
        this.state.mouse.x = pt.x;
        this.state.mouse.y = pt.y;
        this._updateHoverState();
      });

      this.canvas.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        const pt = this._clientToCanvas(e.clientX, e.clientY);
        this.state.mouse.x = pt.x;
        this.state.mouse.y = pt.y;
        this.state.shiftHeld = Boolean(e.shiftKey || this.state.shiftHeld);
        this._handlePointerDown(pt.x, pt.y, e);
      });

      window.addEventListener("keydown", (e) => {
        if (e.key === "Shift") {
          this.state.shiftHeld = true;
          return;
        }
        if (e.repeat) return;
        this._handleKeyDown(e);
      });

      window.addEventListener("keyup", (e) => {
        if (e.key === "Shift") {
          this.state.shiftHeld = false;
        }
      });

      window.addEventListener("blur", () => {
        this.state.shiftHeld = false;
      });
    }

    _findEggAt(px, py) {
      let best = null;
      let bestDist = Infinity;
      for (const egg of this.state.beltEggs) {
        const rx = egg.size === "big" ? 24 : 16;
        const ry = egg.size === "big" ? 31 : 21;
        // Forgiving click radius, especially helpful on cute small eggs!
        const pad = egg.size === "big" ? 12 : 16;
        const cx = egg.x;
        const cy = egg.y - ry;
        const dx = (px - cx) / (rx + pad);
        const dy = (py - cy) / (ry + pad);
        const norm = dx * dx + dy * dy;
        if (norm <= 1) {
          const dist = Math.hypot(px - cx, py - cy);
          if (dist < bestDist) {
            bestDist = dist;
            best = egg;
          }
        }
      }
      return best;
    }

    _updateHoverState() {
      const s = this.state;
      const { x, y } = s.mouse;
      s.hoveredEggId = null;
      s.hoveredLineId = null;
      s.hoveredTarget = null;
      s.hoveredButton = null;

      // Top-right utility buttons
      const btns = LAYOUT.hud.buttons;
      if (pointInRect(x, y, btns.mute)) s.hoveredButton = "mute";
      else if (pointInRect(x, y, btns.pause)) s.hoveredButton = "pause";
      else if (pointInRect(x, y, btns.restart)) s.hoveredButton = "restart";

      if (s.mode === "title") {
        if (pointInRect(x, y, LAYOUT.titleStartCard)) {
          s.hoveredButton = "start";
        }
      } else if (s.mode === "paused") {
        if (pointInRect(x, y, LAYOUT.pauseResumeBtn)) s.hoveredButton = "resume";
        else if (pointInRect(x, y, LAYOUT.pauseRestartBtn)) s.hoveredButton = "pause_restart";
      } else if (s.mode === "gameover") {
        if (pointInRect(x, y, LAYOUT.gameOverBtn)) s.hoveredButton = "retry";
      } else if (s.mode === "playing" && !s.hoveredButton) {
        const activeLine = s.loop[s.currentLineIndex];
        if (activeLine && activeLine.kind === "click_this_text" && pointInRect(x, y, activeLine.bounds, 4)) {
          s.hoveredLineId = activeLine.id;
        }
        const hitEgg = this._findEggAt(x, y);
        if (hitEgg) {
          s.hoveredEggId = hitEgg.id;
        }
        const basketRect = {
          x: LAYOUT.basket.hitX,
          y: LAYOUT.basket.hitY,
          w: LAYOUT.basket.hitW,
          h: LAYOUT.basket.hitH,
        };
        if (pointInRect(x, y, basketRect)) {
          s.hoveredTarget = "basket";
        }
      }

      const clickable =
        Boolean(s.hoveredButton) ||
        Boolean(s.hoveredLineId) ||
        Boolean(s.hoveredEggId) ||
        (s.hoveredTarget === "basket" &&
          s.mode === "playing" &&
          s.loop[s.currentLineIndex] &&
          s.loop[s.currentLineIndex].kind === "click_basket");

      this.canvas.style.cursor = clickable ? "pointer" : "default";
    }

    _handlePointerDown(px, py, event) {
      const s = this.state;
      this.sound.unlock();

      // 1. Top-right HUD utility buttons (always accessible)
      const btns = LAYOUT.hud.buttons;
      if (pointInRect(px, py, btns.mute)) {
        s.muted = this.sound.toggleMute();
        return;
      }
      if (pointInRect(px, py, btns.pause)) {
        if (s.mode === "playing") {
          s.mode = "paused";
          this.sound.stopMusic();
        } else if (s.mode === "paused") {
          s.mode = "playing";
          this.sound.startMusic();
        }
        return;
      }
      if (pointInRect(px, py, btns.restart)) {
        this.startNewRun();
        return;
      }

      // 2. Mode screens
      if (s.mode === "title") {
        if (pointInRect(px, py, LAYOUT.titleStartCard) || py < 440) {
          this.startNewRun();
        }
        return;
      }

      if (s.mode === "paused") {
        if (pointInRect(px, py, LAYOUT.pauseResumeBtn)) {
          s.mode = "playing";
          this.sound.startMusic();
        } else if (pointInRect(px, py, LAYOUT.pauseRestartBtn)) {
          this.startNewRun();
        }
        return;
      }

      if (s.mode === "gameover") {
        if (pointInRect(px, py, LAYOUT.gameOverBtn)) {
          this.startNewRun();
        }
        return;
      }

      // 3. Active gameplay click evaluation
      if (s.basketTransitionTimer > 0 || s.beltEggs.length === 0) return;
      const line = s.loop[s.currentLineIndex];
      if (!line || line.autoSkipTimer > 0) return;

      const activeEgg = s.beltEggs[0] || null;
      const nextEgg = s.beltEggs[1] || null;
      const clickedEgg = this._findEggAt(px, py);
      const clickedLine = pointInRect(px, py, line.bounds, 5);
      const clickedBasket = pointInRect(px, py, {
        x: LAYOUT.basket.hitX,
        y: LAYOUT.basket.hitY,
        w: LAYOUT.basket.hitW,
        h: LAYOUT.basket.hitH,
      });

      if (line.kind === "click_this_text") {
        if (clickedLine) {
          line.progress++;
          this.sound.playTextClick();
          this._spawnSparks(px, py, ["#F2A918", "#E84848", "#28A96A"], 10);
          if (line.progress >= line.targetCount) {
            this._completeCurrentLine();
          } else {
            // Cheeky micro-dodge on click 1 of `click this text x 2`!
            line.scootX = line.scootX === 0 ? 30 : 0;
            this._spawnFloater("AGAIN!", px, py - 18, "#E84848", 16);
          }
        } else if (clickedEgg || clickedBasket) {
          this._triggerMistake(line, "CLICK THE TEXT!", px, py);
        }
        return;
      }

      if (line.kind === "click_basket") {
        if (clickedBasket) {
          s.basketBounce = 1;
          this.sound.playBasketClick();
          this._spawnSparks(px, py, ["#E2A65F", "#F2A918", "#28A96A"], 14);
          this._completeCurrentLine();
        } else if (clickedEgg) {
          this._triggerMistake(line, "CLICK BASKET ->", px, py);
        }
        return;
      }

      if (line.kind === "click_egg") {
        if (clickedEgg && activeEgg && clickedEgg.id === activeEgg.id) {
          activeEgg.squashTimer = 0.34;
          line.progress++;
          this.sound.playEggClick(line.progress - 1, activeEgg.size === "small", activeEgg.color === "red");
          this._spawnSparks(activeEgg.x, activeEgg.y - 26, ["#F2A918", "#FFFDF6", "#28A96A"], 9);
          if (line.progress >= line.targetCount) {
            this._completeCurrentLine();
          }
        } else if (clickedEgg) {
          this._triggerMistake(line, "CLICK ACTIVE egg!", clickedEgg.x, this._eggFloaterY(clickedEgg));
        }
        return;
      }

      if (line.kind === "shift_click_egg") {
        const shiftDown = Boolean(s.shiftHeld || event.shiftKey);
        if (clickedEgg && activeEgg && clickedEgg.id === activeEgg.id) {
          if (shiftDown) {
            activeEgg.squashTimer = 0.36;
            this.sound.playEggClick(3, activeEgg.size === "small", true);
            this._spawnSparks(activeEgg.x, activeEgg.y - 26, ["#28A96A", "#F2A918", "#8048D6"], 14);
            this._completeCurrentLine();
          } else {
            this._triggerMistake(line, "HOLD SHIFT!", activeEgg.x, this._eggFloaterY(activeEgg));
          }
        } else if (clickedEgg) {
          this._triggerMistake(line, "SHIFT + ACTIVE egg!", clickedEgg.x, this._eggFloaterY(clickedEgg));
        }
        return;
      }

      if (line.kind === "click_next_egg") {
        if (clickedEgg && nextEgg && clickedEgg.id === nextEgg.id) {
          nextEgg.squashTimer = 0.36;
          this.sound.playEggClick(2, nextEgg.size === "small", nextEgg.color === "red");
          this._spawnSparks(nextEgg.x, nextEgg.y - 26, ["#2D8CE0", "#FFFDF6", "#28A96A"], 12);
          this._completeCurrentLine();
        } else if (clickedEgg && activeEgg && clickedEgg.id === activeEgg.id) {
          this._triggerMistake(line, "NO! NEXT EGG!", activeEgg.x, this._eggFloaterY(activeEgg));
        } else if (clickedEgg) {
          this._triggerMistake(line, "WRONG EGG!", clickedEgg.x, this._eggFloaterY(clickedEgg));
        }
        return;
      }

      if (INST.isBeltFilterKind(line.kind)) {
        if (!clickedEgg) return;
        const matches =
          (line.kind === "click_red_eggs" && clickedEgg.color === "red") ||
          (line.kind === "click_white_eggs" && clickedEgg.color === "white") ||
          (line.kind === "click_small_eggs" && clickedEgg.size === "small") ||
          (line.kind === "click_big_eggs" && clickedEgg.size === "big");

        if (matches) {
          if (line.clickedEggIds.has(clickedEgg.id)) {
            // Harmless double-click on already checked egg
            return;
          }
          line.clickedEggIds.add(clickedEgg.id);
          line.progress++;
          clickedEgg.squashTimer = 0.34;
          this.sound.playEggClick(line.progress, clickedEgg.size === "small", clickedEgg.color === "red");
          this._spawnSparks(clickedEgg.x, clickedEgg.y - 26, ["#28A96A", "#F2A918", "#FFFFFF"], 10);

          const remainingUnclicked = INST.getMatchingEggs(line.kind, s.beltEggs).filter(
            (e) => !line.clickedEggIds.has(e.id)
          );
          if (line.progress >= line.targetCount || remainingUnclicked.length === 0) {
            this._completeCurrentLine();
          }
        } else {
          const msg =
            line.kind === "click_red_eggs"
              ? "NOT RED!"
              : line.kind === "click_white_eggs"
                ? "NOT WHITE!"
                : line.kind === "click_small_eggs"
                  ? "TOO BIG!"
                  : "TOO SMALL!";
          this._triggerMistake(line, msg, clickedEgg.x, this._eggFloaterY(clickedEgg));
        }
        return;
      }

      if (line.kind === "if_red_branch") {
        if (!activeEgg) return;
        if (clickedEgg && clickedEgg.id === activeEgg.id) {
          if (activeEgg.color === "red") {
            activeEgg.squashTimer = 0.36;
            this.sound.playEggClick(3, activeEgg.size === "small", true);
            this._spawnSparks(activeEgg.x, activeEgg.y - 26, ["#E84848", "#28A96A", "#F2A918"], 12);
            this._completeCurrentLine();
          } else {
            this._triggerMistake(line, "NOT RED! PRESS SPACE!", activeEgg.x, this._eggFloaterY(activeEgg));
          }
        } else if (clickedEgg) {
          this._triggerMistake(line, "CHECK ACTIVE egg!", clickedEgg.x, this._eggFloaterY(clickedEgg));
        }
        return;
      }

      // Keyboard-only line while player clicks an egg
      if (
        (line.kind === "press_wasd" ||
          line.kind === "key_combo" ||
          line.kind === "random_key_combo" ||
          line.kind === "mash_space") &&
        clickedEgg &&
        s.inputGraceTimer <= 0
      ) {
        this._spawnFloater("USE KEYS!", clickedEgg.x, this._eggFloaterY(clickedEgg), "#8048D6", 16);
      }
    }

    _handleKeyDown(e) {
      const s = this.state;

      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "ArrowDown") {
        e.preventDefault();
      }

      // Global utility hotkeys
      if (e.code === "KeyM") {
        s.muted = this.sound.toggleMute();
        return;
      }

      if (e.code === "KeyP" || e.code === "Escape") {
        if (s.mode === "playing") {
          s.mode = "paused";
          this.sound.stopMusic();
        } else if (s.mode === "paused") {
          s.mode = "playing";
          this.sound.startMusic();
        }
        return;
      }

      if (s.mode === "title") {
        if (e.code === "Space" || e.code === "Enter") {
          this.startNewRun();
        }
        return;
      }

      if (s.mode === "gameover") {
        if (e.code === "Space" || e.code === "Enter" || e.code === "KeyR") {
          this.startNewRun();
        }
        return;
      }

      if (s.mode !== "playing") return;
      if (s.basketTransitionTimer > 0 || s.beltEggs.length === 0) return;

      const line = s.loop[s.currentLineIndex];
      if (!line || line.autoSkipTimer > 0) return;

      // Ignore pure modifier or function keys
      if (
        e.code.startsWith("Shift") ||
        e.code.startsWith("Control") ||
        e.code.startsWith("Alt") ||
        e.code.startsWith("Meta") ||
        e.code === "Tab" ||
        e.code === "CapsLock"
      ) {
        return;
      }

      const label = INST.codeToLabel(e.code);

      if (
        line.kind === "press_wasd" ||
        line.kind === "key_combo" ||
        line.kind === "random_key_combo"
      ) {
        const expected = line.keys[line.progress];
        if (label && label === expected) {
          line.progress++;
          this.sound.playKeyPress(line.progress - 1);
          this._spawnSparks(
            line.bounds.x + 160 + line.progress * 34,
            line.bounds.y + line.bounds.h / 2,
            ["#28A96A", "#F2A918"],
            7
          );
          if (line.progress >= line.targetCount) {
            this._completeCurrentLine();
          }
        } else {
          this._triggerMistake(
            line,
            `PRESS ${expected}!`,
            line.bounds.x + 320,
            line.bounds.y + 8
          );
        }
        return;
      }

      if (line.kind === "mash_space") {
        if (e.code === "Space") {
          line.progress++;
          this.sound.playKeyPress(line.progress + 1);
          this._spawnSparks(
            line.bounds.x + 260 + line.progress * 26,
            line.bounds.y + line.bounds.h / 2,
            ["#28A96A", "#F2A918"],
            7
          );
          if (line.progress >= line.targetCount) {
            this._completeCurrentLine();
          }
        } else {
          this._triggerMistake(line, "MASH SPACE!", line.bounds.x + 300, line.bounds.y + 8);
        }
        return;
      }

      if (line.kind === "if_red_branch") {
        const activeEgg = s.beltEggs[0];
        if (!activeEgg) return;
        if (e.code === "Space") {
          if (activeEgg.color !== "red") {
            this.sound.playKeyPress(4);
            this._spawnSparks(activeEgg.x, activeEgg.y - 26, ["#28A96A", "#F2A918"], 12);
            this._completeCurrentLine();
          } else {
            this._triggerMistake(line, "IT'S RED! CLICK IT!", activeEgg.x, activeEgg.y - 44);
          }
        }
        return;
      }
    }

    _triggerMistake(line, message, fx, fy) {
      const s = this.state;
      if (s.inputGraceTimer > 0) return;

      s.streak = 0;
      line.shakeTimer = 0.28;
      line.flashError = 0.26;
      this.sound.playMistake();
      this._triggerShake(5.5, 0.16);
      this._spawnFloater(message, fx, fy, "#E84848", 18);

      // Gentle tension jolt on conveyor belt (never unfairly instant-teleports off edge)
      const activeEgg = s.beltEggs[0];
      if (activeEgg && activeEgg.x > LAYOUT.belt.leftX + 34) {
        const jolt = Math.min(20, activeEgg.x - (LAYOUT.belt.leftX + 18));
        s.beltScroll += jolt;
        s.beltEggs.forEach((egg) => {
          egg.x -= jolt;
        });
      }
    }

    _completeCurrentLine() {
      const s = this.state;
      s.streak++;
      s.inputGraceTimer = 0.12;
      s.lineSlowTimer = 0.22;

      s.currentLineIndex++;

      if (s.currentLineIndex >= s.loop.length) {
        this._completeCurrentEgg();
      } else {
        this.sound.playLineDone(s.currentLineIndex - 1);
        this._pullNextBasketEggIfNeeded();
        INST.prepareInstructionForEgg(
          s.loop[s.currentLineIndex],
          s.beltEggs,
          s.score,
          this._remainingEggsInBasket()
        );
      }
    }

    // Pulls the next egg from the finite basket if the player cleared ahead so beltEggs isn't left empty.
    _pullNextBasketEggIfNeeded() {
      const s = this.state;
      if (s.beltEggs.length === 0) {
        if (s.tossingEggs.length > 0) {
          const landed = s.tossingEggs.shift();
          landed.onBelt = true;
          landed.x = LAYOUT.basket.dropX;
          landed.y = LAYOUT.belt.topY;
          landed.rotation = 0;
          landed.squashTimer = 0.25;
          s.beltEggs.push(landed);
        } else if (s.basketRemainingToSpawn > 0) {
          s.basketRemainingToSpawn--;
          s.beltEggs.push(this._createEgg(LAYOUT.basket.dropX, LAYOUT.belt.topY, true));
          s.basketBounce = 1;
        }
      }
      if (
        s.beltEggs.length === 1 &&
        s.tossingEggs.length === 0 &&
        s.basketRemainingToSpawn > 0 &&
        s.beltEggs[0].x < LAYOUT.basket.dropX - 110
      ) {
        this._tossEggFromBasket();
      }
    }

    _finishCurrentBasket() {
      const s = this.state;
      const change = INST.appendRuleForNextBasket(s.loop, s.basketNum, s.score);
      s.bannerTitle = change.banner;
      s.bannerSubtitle = change.detail;
      s.bannerTimer = 1.9;
      s.basketTransitionTimer = 0.95;
      s.failurePauseTimer = 0;
      s.pendingNextBasket = false;
      s.danger = 0;
      s.currentLineIndex = 0;
      INST.resetLoopForNewEgg(s.loop, s.score);
      this.sound.playNewLine();
      this._triggerShake(4.5, 0.2);
    }

    _completeCurrentEgg() {
      const s = this.state;
      const doneEgg = s.beltEggs.shift();

      s.score++;
      s.scorePop = 1;
      s.basketOutcomes.push("ok");
      s.beltPauseTimer = Math.max(s.beltPauseTimer, 0.28);

      if (s.score > s.bestScore) {
        s.bestScore = s.score;
        s.isNewBest = true;
        saveBestScore(s.bestScore);
      }

      if (doneEgg) {
        doneEgg.onBelt = false;
        doneEgg.vx = (LAYOUT.hud.x + 60 - doneEgg.x) * 1.45;
        doneEgg.vy = -560;
        doneEgg.vRot = (Math.random() - 0.5) * 4;
        s.launchingEggs.push(doneEgg);

        this._spawnSparks(doneEgg.x, doneEgg.y - 30, ["#F2A918", "#28A96A", "#2D8CE0", "#E84848"], 18);
        this._spawnFloater("+1 EGG!", doneEgg.x, this._eggFloaterY(doneEgg), "#28A96A", 22);
      }

      this.sound.playEggSuccess(s.streak);

      // Extra life recovery every 15 successful eggs if below max lives
      if (s.score > 0 && s.score % 15 === 0 && s.lives < s.maxLives) {
        s.lives++;
        this.sound.playExtraLife();
        this._spawnFloater("EXTRA LIFE +1!", LAYOUT.hud.x + 90, 210, "#E84848", 22);
        this._spawnSparks(LAYOUT.hud.x + 90, 210, ["#E84848", "#FFE357", "#FFFFFF"], 22);
      }

      // If this was the last egg in the current finite basket, advance to the next basket and append a rule!
      if (this._remainingEggsInBasket() === 0) {
        this._finishCurrentBasket();
        return;
      }

      this._pullNextBasketEggIfNeeded();
      s.currentLineIndex = 0;
      INST.resetLoopForNewEgg(s.loop, s.score);
      INST.prepareInstructionForEgg(s.loop[0], s.beltEggs, s.score, this._remainingEggsInBasket());
    }

    _dropEggIntoSplatBin(egg) {
      const s = this.state;
      egg.onBelt = false;
      egg.vx = -125;
      egg.vy = -60;
      egg.vRot = -6.5;
      s.fallingEggs.push(egg);

      s.lives--;
      s.streak = 0;
      s.basketOutcomes.push("fail");
      s.danger = 0;
      this.sound.playEggSplat();
      this._triggerShake(12, 0.34);

      this._spawnFloater("EGG FAILED! -1 LIFE", LAYOUT.splatBin.x + 96, LAYOUT.splatBin.y - 26, "#E84848", 22);

      if (s.lives <= 0) {
        s.lives = 0;
        s.mode = "gameover";
        this.sound.stopMusic();
        this.sound.playGameOver();
        return;
      }

      // Pause the conveyor cleanly on egg failure so the player can recover.
      s.failurePauseTimer = 1.35;

      if (this._remainingEggsInBasket() === 0) {
        // Wait out the failure pause before clearing into the next basket
        s.pendingNextBasket = true;
        s.currentLineIndex = 0;
        return;
      }

      this._pullNextBasketEggIfNeeded();
      s.currentLineIndex = 0;
      INST.resetLoopForNewEgg(s.loop, s.score);
      INST.prepareInstructionForEgg(s.loop[0], s.beltEggs, s.score, this._remainingEggsInBasket());
    }

    _triggerShake(intensity, duration) {
      this.state.shakeIntensity = Math.max(this.state.shakeIntensity, intensity);
      this.state.shakeDuration = duration;
      this.state.shakeTime = duration;
    }

    _spawnSparks(x, y, colors, count) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 70 + Math.random() * 210;
        this.state.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          gravity: 460,
          size: 3.5 + Math.random() * 4.5,
          color: colors[i % colors.length],
          shape: Math.random() < 0.5 ? "circle" : "rect",
          outline: false,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 10,
          life: 0.38 + Math.random() * 0.28,
          maxLife: 0.66,
        });
      }
    }

    _spawnEggSplatParticles(x, y, isRed) {
      // Yolk globs
      for (let i = 0; i < 16; i++) {
        const angle = -Math.PI * 0.1 - Math.random() * Math.PI * 0.8;
        const speed = 90 + Math.random() * 240;
        this.state.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          gravity: 640,
          size: 4 + Math.random() * 6,
          color: i % 3 === 0 ? "#FFD75E" : "#F7B519",
          shape: "circle",
          outline: true,
          rot: 0,
          vRot: 0,
          life: 0.55 + Math.random() * 0.3,
          maxLife: 0.85,
        });
      }
      // Cracked eggshell shards
      const shellColor = isRed ? "#E84848" : "#FFFDF6";
      for (let i = 0; i < 10; i++) {
        const angle = -Math.random() * Math.PI;
        const speed = 110 + Math.random() * 220;
        this.state.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 70,
          gravity: 700,
          size: 6 + Math.random() * 4,
          color: shellColor,
          shape: "shard",
          outline: true,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 14,
          life: 0.5 + Math.random() * 0.35,
          maxLife: 0.85,
        });
      }

      // Leave a lasting yolk splat puddle inside the [ X ] bin!
      this.state.binSplats.push({
        rx: 26 + Math.random() * 60,
        w: 16 + Math.random() * 14,
        h: 7 + Math.random() * 5,
      });
      if (this.state.binSplats.length > 6) {
        this.state.binSplats.shift();
      }
    }

    _spawnFloater(text, x, y, color, size = 20) {
      this.state.floaters.push({
        text,
        x,
        y,
        vy: -56,
        color,
        size,
        life: 0.85,
        maxLife: 0.85,
      });
    }

    _frame(timestamp) {
      const dt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1000));
      this.lastTimestamp = timestamp;

      this._update(dt);
      this.renderer.render(this.state);

      requestAnimationFrame((ts) => this._frame(ts));
    }

    _update(dt) {
      const s = this.state;
      if (s.mode === "paused") return;

      s.time += dt;

      // Sync visual beat pulse from sound engine
      if (this.sound.beatPulse > 0) {
        s.beatPulse = Math.max(s.beatPulse, this.sound.beatPulse);
        this.sound.beatPulse = 0;
      }
      s.beatPulse = Math.max(0, s.beatPulse - dt * 5.2);

      // Decay UI/Juice timers
      s.scorePop = Math.max(0, s.scorePop - dt * 3.8);
      s.basketBounce = Math.max(0, s.basketBounce - dt * 3.2);
      s.bannerTimer = Math.max(0, s.bannerTimer - dt);
      s.inputGraceTimer = Math.max(0, s.inputGraceTimer - dt);
      s.lineSlowTimer = Math.max(0, s.lineSlowTimer - dt);
      s.shakeTime = Math.max(0, s.shakeTime - dt);
      if (s.shakeTime <= 0) s.shakeIntensity = 0;

      // Animate loop line timers (shake, error flash, slide-in, NEW badge)
      s.loop.forEach((line) => {
        line.shakeTimer = Math.max(0, line.shakeTimer - dt);
        line.flashError = Math.max(0, line.flashError - dt);
        line.newBadgeTimer = Math.max(0, line.newBadgeTimer - dt);
        if (line.slideIn < 1) {
          line.slideIn = Math.min(1, line.slideIn + dt * 5.5);
        }
      });

      // Handle auto-skip for instructions with no valid target (`0 red!`, `last egg!`)
      if (s.mode === "playing" && s.basketTransitionTimer <= 0 && s.beltEggs.length > 0) {
        const activeLine = s.loop[s.currentLineIndex];
        if (activeLine && activeLine.autoSkipTimer > 0) {
          activeLine.autoSkipTimer -= dt;
          if (activeLine.autoSkipTimer <= 0) {
            this.sound.playAutoSkip();
            this._completeCurrentLine();
          }
        }
      }

      // ---- Basket transition & Conveyor belt movement ----
      let beltDelta = 0;

      if (s.mode === "title") {
        beltDelta = 52 * dt;
      } else if (s.mode === "playing") {
        if (s.failurePauseTimer > 0) {
          s.failurePauseTimer = Math.max(0, s.failurePauseTimer - dt);
          beltDelta = 0;
          if (s.failurePauseTimer <= 0 && s.pendingNextBasket) {
            this._finishCurrentBasket();
          }
        } else if (s.basketTransitionTimer > 0) {
          s.basketTransitionTimer = Math.max(0, s.basketTransitionTimer - dt);
          beltDelta = 0;
          if (s.basketTransitionTimer <= 0) {
            this._startBasket(s.basketNum + 1, false);
          }
        } else if (s.beltPauseTimer > 0) {
          s.beltPauseTimer = Math.max(0, s.beltPauseTimer - dt);
          beltDelta = 0;
        } else {
          // Smooth scaling base speed
          const baseSpeed = 46 + Math.min(48, s.score * 1.15);
          let mult = 1;

          // Catch-up speed if active egg is still far right
          const frontEgg = s.beltEggs[0];
          if (frontEgg) {
            if (frontEgg.x > 700) mult = 2.1;
            else if (frontEgg.x > 610) mult = 1.45;
          }

          // Brief flow-state rhythm slowdown right after nailing a line
          if (s.lineSlowTimer > 0) {
            mult *= 0.65;
          }

          beltDelta = baseSpeed * mult * dt;
        }
      }

      s.beltScroll += beltDelta;
      s.beltEggs.forEach((egg) => {
        egg.x -= beltDelta;
        egg.squashTimer = Math.max(0, egg.squashTimer - dt * 1.8);
      });

      // Keep eggs neatly separated on the belt
      const minGap = 112;
      for (let i = 1; i < s.beltEggs.length; i++) {
        if (s.beltEggs[i].x < s.beltEggs[i - 1].x + minGap) {
          s.beltEggs[i].x = s.beltEggs[i - 1].x + minGap;
        }
      }

      // Check front egg reaching left end of belt
      if (s.beltEggs.length > 0) {
        const front = s.beltEggs[0];
        if (s.mode === "title") {
          if (front.x <= LAYOUT.belt.leftX + 26) {
            const hopped = s.beltEggs.shift();
            hopped.onBelt = false;
            hopped.vx = -40 + Math.random() * 80;
            hopped.vy = -420;
            hopped.vRot = (Math.random() - 0.5) * 5;
            s.launchingEggs.push(hopped);
            this._spawnSparks(hopped.x, hopped.y - 24, ["#F2A918", "#28A96A", "#E84848"], 8);
          }
        } else if (s.mode === "playing") {
          const distToEdge = front.x - LAYOUT.belt.leftX;
          s.danger =
            s.failurePauseTimer > 0
              ? 0
              : Math.max(0, Math.min(1, 1 - distToEdge / LAYOUT.belt.dangerSpan));

          if (s.failurePauseTimer <= 0 && front.x <= LAYOUT.belt.leftX) {
            const fallen = s.beltEggs.shift();
            this._dropEggIntoSplatBin(fallen);
          }
        }
      } else {
        s.danger = 0;
      }

      // Feed eggs out of the woven basket (finite during gameplay, infinite on title screen)
      const canSpawnTitle = s.mode === "title";
      const canSpawnPlaying =
        s.mode === "playing" &&
        s.basketRemainingToSpawn > 0 &&
        s.failurePauseTimer <= 0 &&
        s.beltPauseTimer <= 0 &&
        s.basketTransitionTimer <= 0;

      if ((canSpawnTitle || canSpawnPlaying) && s.tossingEggs.length === 0) {
        let rightmostX = -Infinity;
        s.beltEggs.forEach((e) => {
          if (e.x > rightmostX) rightmostX = e.x;
        });

        if (s.beltEggs.length < MAX_BELT_EGGS && rightmostX < LAYOUT.basket.dropX - EGG_SPACING) {
          this._tossEggFromBasket();
        }
      }

      // Update tossing eggs (parabolic arc from basket mouth onto belt dropX)
      for (let i = s.tossingEggs.length - 1; i >= 0; i--) {
        const egg = s.tossingEggs[i];
        egg.tossT += dt / egg.tossDur;
        const t = Math.min(1, egg.tossT);
        egg.x = egg.startX + (LAYOUT.basket.dropX - egg.startX) * t;
        const linearY = egg.startY + (LAYOUT.belt.topY - egg.startY) * t;
        const arc = -Math.sin(t * Math.PI) * 54;
        egg.y = linearY + arc;
        egg.rotation = (1 - t) * -0.4;

        if (t >= 1) {
          egg.onBelt = true;
          egg.y = LAYOUT.belt.topY;
          egg.rotation = 0;
          egg.squashTimer = 0.25;
          // Ensure landed egg respects minimum spacing behind current rightmost belt egg
          const rightmost = s.beltEggs.length > 0 ? s.beltEggs[s.beltEggs.length - 1].x : -Infinity;
          egg.x = Math.min(LAYOUT.belt.rightX - 20, Math.max(LAYOUT.basket.dropX, rightmost + 118));
          s.tossingEggs.splice(i, 1);
          s.beltEggs.push(egg);
          s.beltEggs.sort((a, b) => a.x - b.x);
        }
      }

      // Update falling eggs (tipping over roller into [ X ] splat bin)
      for (let i = s.fallingEggs.length - 1; i >= 0; i--) {
        const egg = s.fallingEggs[i];
        egg.vy += 1280 * dt;
        egg.x += egg.vx * dt;
        egg.y += egg.vy * dt;
        egg.rotation += egg.vRot * dt;

        const splatY = LAYOUT.splatBin.y + LAYOUT.splatBin.h - 14;
        if (egg.y >= splatY) {
          this._spawnEggSplatParticles(
            Math.max(LAYOUT.splatBin.x + 22, Math.min(LAYOUT.splatBin.x + LAYOUT.splatBin.w - 22, egg.x)),
            splatY - 8,
            egg.color === "red"
          );
          s.fallingEggs.splice(i, 1);
        }
      }

      // Update launching success eggs (shooting UP ↑!)
      for (let i = s.launchingEggs.length - 1; i >= 0; i--) {
        const egg = s.launchingEggs[i];
        egg.x += egg.vx * dt;
        egg.y += egg.vy * dt;
        egg.vy += 320 * dt;
        egg.rotation += egg.vRot * dt;
        if (egg.y < -80 || egg.x > LAYOUT.W + 80) {
          s.launchingEggs.splice(i, 1);
        }
      }

      // Update particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
      }

      // Update floating popups
      for (let i = s.floaters.length - 1; i >= 0; i--) {
        const f = s.floaters[i];
        f.life -= dt;
        if (f.life <= 0) {
          s.floaters.splice(i, 1);
          continue;
        }
        f.y += f.vy * dt;
        f.vy *= 0.94;
      }

      // Update live music parameters while playing
      if (s.mode === "playing") {
        const bpm = 126 + Math.min(38, s.score * 0.95 + Math.max(0, s.loop.length - 2) * 2.2);
        const intensity = Math.min(1, Math.max(0, s.loop.length - 2) / 6);
        const pitchShift = s.score >= 40 ? 2 : s.score >= 25 ? 1 : 0;
        this.sound.setMusicParams({
          bpm,
          intensity,
          danger: s.danger,
          pitchShift,
        });
      }

      this._updateHoverState();
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("game-canvas");
    if (canvas) {
      window.game = new ForEggInBasketGame(canvas);
    }
  });
})();
