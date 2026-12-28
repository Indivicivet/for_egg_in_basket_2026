(function () {
  "use strict";

  const W = 1200;
  const H = 720;

  const LAYOUT = {
    W,
    H,
    belt: {
      leftX: 196,
      rightX: 954,
      topY: 562,
      height: 54,
      rollerR: 27,
      dangerSpan: 205,
    },
    splatBin: {
      x: 64,
      y: 586,
      w: 112,
      h: 102,
    },
    basket: {
      cx: 1054,
      cy: 368,
      hitX: 952,
      hitY: 288,
      hitW: 200,
      hitH: 158,
      mouthX: 968,
      mouthY: 365,
      dropX: 912,
      dropY: 562,
    },
    code: {
      headerX: 78,
      headerY: 24,
      listX: 112,
      listY: 74,
      lineW: 668,
      lineH: 39,
      lineGap: 5,
    },
    hud: {
      x: 834,
      y: 24,
      buttons: {
        mute: { x: 1022, y: 24, w: 40, h: 36 },
        pause: { x: 1070, y: 24, w: 40, h: 36 },
        restart: { x: 1118, y: 24, w: 40, h: 36 },
      },
    },
    titleStartCard: { x: 112, y: 120, w: 560, h: 66 },
    gameOverBtn: { x: 430, y: 462, w: 340, h: 64 },
    pauseResumeBtn: { x: 455, y: 344, w: 290, h: 54 },
    pauseRestartBtn: { x: 455, y: 414, w: 290, h: 50 },
  };

  window.GAME_LAYOUT = LAYOUT;

  const COLORS = {
    ink: "#1E2433",
    inkSoft: "#4E5870",
    paper: "#FAF5E6",
    paperLine: "rgba(104, 146, 200, 0.17)",
    marginLine: "rgba(225, 102, 102, 0.30)",
    coral: "#E84848",
    coralDark: "#BA2630",
    gold: "#F2A918",
    goldSoft: "#FFF2C6",
    goldDeep: "#C97A00",
    mint: "#28A96A",
    mintBg: "#DCF7E6",
    sky: "#2D8CE0",
    skyBg: "#E3F2FF",
    purple: "#8048D6",
    wicker: "#C6833E",
    wickerLight: "#E2A65F",
    wickerDark: "#8A531E",
    beltBody: "#344156",
    beltDark: "#232C3C",
    beltTread: "#4D5E7A",
    yolk: "#F7B519",
    yolkLight: "#FFD75E",
    whiteEgg: "#FFFDF6",
    whiteEggShade: "#E7DEC8",
  };

  const FONT_MONO = '"Cascadia Mono", "Fira Code", "Consolas", "Courier New", monospace';
  const FONT_UI = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function eggSilhouettePath(ctx, rx, ry) {
    // Classic asymmetrical egg curve centered vertically around y = 0 (base at +ry, crown at -ry)
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.bezierCurveTo(rx * 0.88, -ry, rx * 1.06, -ry * 0.05, rx * 0.96, ry * 0.42);
    ctx.bezierCurveTo(rx * 0.86, ry * 0.88, rx * 0.48, ry, 0, ry);
    ctx.bezierCurveTo(-rx * 0.48, ry, -rx * 0.86, ry * 0.88, -rx * 0.96, ry * 0.42);
    ctx.bezierCurveTo(-rx * 1.06, -ry * 0.05, -rx * 0.88, -ry, 0, -ry);
    ctx.closePath();
  }

  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.paperCanvas = this._buildPaperBackground();
    }

    _buildPaperBackground() {
      const off = document.createElement("canvas");
      off.width = W;
      off.height = H;
      const c = off.getContext("2d");

      // Warm cream notebook sheet
      c.fillStyle = COLORS.paper;
      c.fillRect(0, 0, W, H);

      // Soft warm corner vignette
      const grad = c.createRadialGradient(W * 0.5, H * 0.45, 220, W * 0.5, H * 0.5, 760);
      grad.addColorStop(0, "rgba(255, 253, 246, 0.25)");
      grad.addColorStop(1, "rgba(202, 184, 148, 0.24)");
      c.fillStyle = grad;
      c.fillRect(0, 0, W, H);

      // Subtle paper fiber speckles
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 1800; i++) {
        const px = rand() * W;
        const py = rand() * H;
        c.fillStyle = rand() > 0.5 ? "rgba(130, 108, 74, 0.045)" : "rgba(255, 255, 255, 0.22)";
        c.fillRect(px, py, 2, 2);
      }

      // Faint blue ruled notebook lines
      c.strokeStyle = COLORS.paperLine;
      c.lineWidth = 1.25;
      for (let y = 34; y < H; y += 30) {
        c.beginPath();
        c.moveTo(0, y + 0.5);
        c.lineTo(W, y + 0.5);
        c.stroke();
      }

      // Subtle red notebook margin line on left
      c.strokeStyle = COLORS.marginLine;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(54.5, 0);
      c.lineTo(54.5, H);
      c.stroke();

      // Three notebook binder punch holes along left margin
      [114, 360, 606].forEach((hy) => {
        c.save();
        c.beginPath();
        c.arc(27, hy, 11, 0, Math.PI * 2);
        c.fillStyle = "#DCD1B8";
        c.fill();
        c.lineWidth = 1.6;
        c.strokeStyle = "rgba(30, 36, 51, 0.24)";
        c.stroke();
        // Inner crescent shadow
        c.beginPath();
        c.arc(28.5, hy + 1.5, 9.5, 0, Math.PI * 2);
        c.fillStyle = "#E6DCC4";
        c.fill();
        c.restore();
      });

      // Faint horizontal crease across the middle (homage to the folded design sheet)
      const crease = c.createLinearGradient(0, H * 0.5 - 6, 0, H * 0.5 + 6);
      crease.addColorStop(0, "rgba(30, 36, 51, 0)");
      crease.addColorStop(0.5, "rgba(138, 112, 74, 0.06)");
      crease.addColorStop(1, "rgba(30, 36, 51, 0)");
      c.fillStyle = crease;
      c.fillRect(0, H * 0.5 - 6, W, 12);

      return off;
    }

    render(state) {
      const ctx = this.ctx;
      ctx.save();

      // Screen shake
      if (state.shakeTime > 0) {
        const mag = state.shakeIntensity * (state.shakeTime / Math.max(0.01, state.shakeDuration));
        const sx = (Math.random() * 2 - 1) * mag;
        const sy = (Math.random() * 2 - 1) * mag;
        ctx.translate(sx, sy);
      }

      // 1. Textured notebook paper backdrop
      ctx.drawImage(this.paperCanvas, 0, 0);

      // 2. Danger pulse vignette on left when active egg nears [ X ]
      if (state.mode === "playing" && state.danger > 0.05) {
        const pulse = 0.5 + 0.5 * Math.sin(state.time * 16);
        const alpha = state.danger * (0.14 + 0.12 * pulse);
        const dg = ctx.createRadialGradient(
          LAYOUT.splatBin.x + 60,
          LAYOUT.belt.topY + 20,
          30,
          LAYOUT.splatBin.x + 60,
          LAYOUT.belt.topY + 20,
          340
        );
        dg.addColorStop(0, `rgba(232, 65, 72, ${alpha.toFixed(3)})`);
        dg.addColorStop(1, "rgba(232, 65, 72, 0)");
        ctx.fillStyle = dg;
        ctx.fillRect(0, 260, 480, H - 260);
      }

      // 3. Basket & curved drop arrow
      this._drawBasket(ctx, state);

      // 4. Conveyor belt & [ X ] splat bin
      this._drawSplatBin(ctx, state);
      this._drawConveyorBelt(ctx, state);

      // 5. Eggs (tossing from basket, riding belt, falling into bin, launching to success)
      this._drawEggs(ctx, state);

      // 6. Top-right HUD (SUCCESS EGGS, EGG LIVES, icon buttons)
      this._drawHud(ctx, state);

      // 7. Code loop area (`for egg in basket:` + instructions OR title screen code)
      if (state.mode === "title") {
        this._drawTitleCode(ctx, state);
      } else {
        this._drawCodeLoop(ctx, state);
      }

      // 8. Milestone banner ("NEW LINE ADDED!", "LOOP SHUFFLED!", etc.)
      if (state.bannerTimer > 0) {
        this._drawMilestoneBanner(ctx, state);
      }

      // 9. Particles & floating feedback popups
      this._drawParticles(ctx, state);
      this._drawFloaters(ctx, state);

      // 10. Subtle bottom-right control hint during gameplay
      if (state.mode === "playing") {
        ctx.save();
        ctx.font = `600 13px ${FONT_MONO}`;
        ctx.fillStyle = "rgba(78, 88, 112, 0.72)";
        ctx.textAlign = "right";
        ctx.fillText("LMB + WASD / Q E / SPACE / SHIFT", W - 26, H - 18);
        ctx.restore();
      }

      // 11. Modal overlays (Pause / Game Over)
      if (state.mode === "paused") {
        this._drawPauseOverlay(ctx, state);
      } else if (state.mode === "gameover") {
        this._drawGameOverOverlay(ctx, state);
      }

      ctx.restore();
    }

    _drawBasket(ctx, state) {
      const b = LAYOUT.basket;
      const pulse = state.beatPulse * 0.03;
      const bounce = state.basketBounce > 0 ? Math.sin(state.basketBounce * Math.PI * 3) * 0.12 : 0;
      const activeBasketTarget =
        state.mode === "playing" &&
        state.loop[state.currentLineIndex] &&
        state.loop[state.currentLineIndex].kind === "click_basket";

      // Curved dotted drop trajectory arrow from basket mouth to belt right end
      ctx.save();
      ctx.strokeStyle = activeBasketTarget ? COLORS.goldDeep : "rgba(30, 36, 51, 0.38)";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -state.time * 34;
      ctx.beginPath();
      ctx.moveTo(b.mouthX - 4, b.mouthY + 10);
      ctx.quadraticCurveTo(902, 392, b.dropX - 8, 494);
      ctx.stroke();
      ctx.setLineDash([]);

      // Arrowhead pointing down-left onto belt
      ctx.fillStyle = activeBasketTarget ? COLORS.goldDeep : "rgba(30, 36, 51, 0.45)";
      ctx.beginPath();
      ctx.moveTo(b.dropX - 10, 502);
      ctx.lineTo(b.dropX - 20, 486);
      ctx.lineTo(b.dropX - 2, 488);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(b.cx, b.cy);
      const scaleX = 1 + pulse + bounce;
      const scaleY = 1 - pulse * 0.6 - bounce * 0.7;
      ctx.scale(scaleX, scaleY);
      ctx.rotate(-0.18);

      // Subtle glow if basket is the active target or hovered
      if (activeBasketTarget || state.hoveredTarget === "basket") {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 6, 98, 72, 0, 0, Math.PI * 2);
        ctx.fillStyle = activeBasketTarget
          ? "rgba(242, 169, 24, 0.24)"
          : "rgba(242, 169, 24, 0.12)";
        ctx.fill();
        ctx.restore();
      }

      // Ground shadow
      ctx.fillStyle = "rgba(30, 36, 51, 0.12)";
      ctx.beginPath();
      ctx.ellipse(8, 66, 74, 16, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Back inner rim of basket
      ctx.fillStyle = COLORS.wickerDark;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -18, 78, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Peeking eggs stacked inside the basket — reflects remaining eggs in the current finite basket!
      const basketEggs = [
        { x: -38, y: -24, rx: 18, ry: 23, red: false, phase: 0 },
        { x: 0, y: -32, rx: 20, ry: 26, red: true, phase: 1.4 },
        { x: 36, y: -22, rx: 17, ry: 22, red: false, phase: 2.7 },
        { x: -18, y: -12, rx: 16, ry: 20, red: true, phase: 0.7 },
        { x: 20, y: -11, rx: 18, ry: 22, red: false, phase: 2.1 },
      ];
      const visibleCount =
        state.mode === "title" ? basketEggs.length : Math.min(basketEggs.length, state.basketRemainingToSpawn);
      basketEggs.slice(0, visibleCount).forEach((be) => {
        const bob = Math.sin(state.time * 4 + be.phase) * 2.2;
        ctx.save();
        ctx.translate(be.x, be.y + bob);
        eggSilhouettePath(ctx, be.rx, be.ry);
        ctx.fillStyle = be.red ? COLORS.coral : COLORS.whiteEgg;
        ctx.fill();
        if (be.red) {
          ctx.save();
          ctx.clip();
          ctx.strokeStyle = "rgba(120, 14, 24, 0.35)";
          ctx.lineWidth = 1.6;
          for (let d = -36; d <= 36; d += 8) {
            ctx.beginPath();
            ctx.moveTo(d, -30);
            ctx.lineTo(d + 24, 30);
            ctx.stroke();
          }
          ctx.restore();
        }
        eggSilhouettePath(ctx, be.rx, be.ry);
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();
        // Tiny cute eyes peeking out
        ctx.fillStyle = COLORS.ink;
        ctx.beginPath();
        ctx.arc(-4.5, -3, 2, 0, Math.PI * 2);
        ctx.arc(4.5, -3, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Front wicker body (trapezoid bowl shape)
      ctx.save();
      const traceBasketBody = () => {
        ctx.beginPath();
        ctx.moveTo(-78, -16);
        ctx.quadraticCurveTo(-72, 48, -44, 58);
        ctx.lineTo(44, 58);
        ctx.quadraticCurveTo(72, 48, 78, -16);
        ctx.quadraticCurveTo(0, 6, -78, -16);
        ctx.closePath();
      };

      traceBasketBody();
      ctx.fillStyle = COLORS.wicker;
      ctx.fill();

      // Clip woven crosshatch texture inside basket body
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = COLORS.wickerLight;
      ctx.lineWidth = 4;
      for (let y = -10; y <= 58; y += 14) {
        ctx.beginPath();
        ctx.moveTo(-84, y);
        ctx.quadraticCurveTo(0, y + 12, 84, y);
        ctx.stroke();
      }
      ctx.strokeStyle = COLORS.wickerDark;
      ctx.lineWidth = 2.6;
      for (let x = -66; x <= 66; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x - 6, -24);
        ctx.lineTo(x + 6, 66);
        ctx.stroke();
      }
      ctx.restore();

      // Re-trace basket body path before stroking outline so the last wicker line isn't stroked unclipped
      traceBasketBody();
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();
      ctx.restore();

      // Braided front rim lip
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-82, -16);
      ctx.quadraticCurveTo(0, 8, 82, -16);
      ctx.lineWidth = 11;
      ctx.lineCap = "round";
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      ctx.lineWidth = 6.5;
      ctx.strokeStyle = COLORS.wickerLight;
      ctx.stroke();
      ctx.restore();

      // Small "basket" tag pinned to front showing live `# in basket` during gameplay
      ctx.save();
      ctx.rotate(0.18);
      const tagText =
        state.mode === "playing" ? `basket (${state.basketRemainingToSpawn})` : "basket";
      const tagW = state.mode === "playing" ? 102 : 76;
      roundRectPath(ctx, -tagW / 2, 16, tagW, 23, 6);
      ctx.fillStyle = activeBasketTarget ? COLORS.goldSoft : "#FFF9E8";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();
      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.fillStyle =
        state.mode === "playing" && state.basketRemainingToSpawn === 0
          ? COLORS.inkSoft
          : COLORS.wickerDark;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tagText, 0, 28);
      ctx.restore();

      ctx.restore();
    }

    _drawSplatBin(ctx, state) {
      const bin = LAYOUT.splatBin;
      const pulse = state.danger > 0.1 ? 0.5 + 0.5 * Math.sin(state.time * 18) : 0;

      ctx.save();

      // Drop shadow
      roundRectPath(ctx, bin.x + 5, bin.y + 6, bin.w, bin.h, 12);
      ctx.fillStyle = "rgba(30, 36, 51, 0.16)";
      ctx.fill();

      // Main bin box
      roundRectPath(ctx, bin.x, bin.y, bin.w, bin.h, 12);
      const fill =
        state.danger > 0.2
          ? `rgba(255, ${Math.round(234 - 55 * state.danger * pulse)}, ${Math.round(
              234 - 60 * state.danger * pulse
            )}, 1)`
          : "#FBECEB";
      ctx.fillStyle = fill;
      ctx.fill();

      // Top hazard warning band inside bin
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "#F5C23B";
      ctx.fillRect(bin.x, bin.y, bin.w, 16);
      ctx.fillStyle = COLORS.ink;
      for (let sx = bin.x - 16; sx < bin.x + bin.w + 20; sx += 22) {
        ctx.beginPath();
        ctx.moveTo(sx, bin.y);
        ctx.lineTo(sx + 10, bin.y);
        ctx.lineTo(sx + 2, bin.y + 16);
        ctx.lineTo(sx - 8, bin.y + 16);
        ctx.closePath();
        ctx.fill();
      }

      // Accumulated yolk puddles from previous splats
      state.binSplats.forEach((sp) => {
        ctx.fillStyle = COLORS.yolk;
        ctx.beginPath();
        ctx.ellipse(bin.x + sp.rx, bin.y + bin.h - 10, sp.w, sp.h, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = COLORS.yolkLight;
        ctx.beginPath();
        ctx.ellipse(bin.x + sp.rx - 4, bin.y + bin.h - 13, sp.w * 0.45, sp.h * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      // Bold border
      roundRectPath(ctx, bin.x, bin.y, bin.w, bin.h, 12);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = state.danger > 0.2 ? COLORS.coral : COLORS.ink;
      ctx.stroke();

      // Big chunky X inside bin (direct nod to `[ x ]` in the sketch!)
      const cx = bin.x + bin.w / 2;
      const cy = bin.y + bin.h / 2 + 7;
      ctx.strokeStyle = state.danger > 0.2 ? COLORS.coral : "rgba(186, 38, 48, 0.72)";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 17, cy - 17);
      ctx.lineTo(cx + 17, cy + 17);
      ctx.moveTo(cx + 17, cy - 17);
      ctx.lineTo(cx - 17, cy + 17);
      ctx.stroke();

      // Downward danger arrow above bin when active egg is close
      if (state.mode === "playing" && state.danger > 0.15) {
        const bob = Math.sin(state.time * 18) * 4;
        ctx.fillStyle = COLORS.coral;
        ctx.beginPath();
        ctx.moveTo(cx, bin.y - 10 + bob);
        ctx.lineTo(cx - 12, bin.y - 25 + bob);
        ctx.lineTo(cx + 12, bin.y - 25 + bob);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    _drawConveyorBelt(ctx, state) {
      const b = LAYOUT.belt;
      const r = b.rollerR;
      const cy = b.topY + r;

      ctx.save();

      // Sturdy industrial legs under the belt
      ctx.fillStyle = "#56637A";
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3;
      [b.leftX + 68, b.rightX - 68].forEach((lx) => {
        roundRectPath(ctx, lx - 12, b.topY + b.height - 4, 24, 58, 5);
        ctx.fill();
        ctx.stroke();
        // Foot base
        roundRectPath(ctx, lx - 24, b.topY + b.height + 46, 48, 12, 5);
        ctx.fillStyle = COLORS.beltDark;
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#56637A";
      });

      // Subtle floor shadow under belt
      ctx.fillStyle = "rgba(30, 36, 51, 0.12)";
      ctx.beginPath();
      ctx.ellipse((b.leftX + b.rightX) / 2, b.topY + b.height + 58, 410, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main pill-shaped belt track
      ctx.beginPath();
      ctx.arc(b.leftX, cy, r, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(b.rightX, b.topY);
      ctx.arc(b.rightX, cy, r, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
      ctx.fillStyle = COLORS.beltBody;
      ctx.fill();

      // Clipped animated belt surface treads + danger strip on left
      ctx.save();
      ctx.clip();

      // Upper deck sheen
      ctx.fillStyle = "#41516B";
      ctx.fillRect(b.leftX - r, b.topY, b.rightX - b.leftX + r * 2, 16);

      // Left danger zone tint on belt
      const dangerGrad = ctx.createLinearGradient(b.leftX, 0, b.leftX + b.dangerSpan, 0);
      dangerGrad.addColorStop(0, "rgba(232, 65, 72, 0.45)");
      dangerGrad.addColorStop(1, "rgba(232, 65, 72, 0)");
      ctx.fillStyle = dangerGrad;
      ctx.fillRect(b.leftX - r, b.topY, b.dangerSpan + r, b.height);

      // Moving chevrons & cleats scrolling right-to-left
      const spacing = 36;
      const offset = ((state.beltScroll % spacing) + spacing) % spacing;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      for (let x = b.leftX - spacing; x < b.rightX + spacing; x += spacing) {
        const tx = x - offset;
        // Top tread notch
        ctx.fillStyle = COLORS.beltDark;
        ctx.fillRect(tx, b.topY, 6, 7);
        // Moving chevron pointing left (<)
        ctx.beginPath();
        ctx.moveTo(tx + 9, cy - 8);
        ctx.lineTo(tx + 1, cy);
        ctx.lineTo(tx + 9, cy + 8);
        ctx.stroke();
      }
      ctx.restore();

      // Outer ink outline of belt
      ctx.beginPath();
      ctx.arc(b.leftX, cy, r, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(b.rightX, b.topY);
      ctx.arc(b.rightX, cy, r, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      // Spinning left & right rollers
      const wheelAngle = -state.beltScroll / r;
      [b.leftX, b.rightX].forEach((rx) => {
        ctx.save();
        ctx.translate(rx, cy);

        // Metal wheel disc
        ctx.beginPath();
        ctx.arc(0, 0, r - 6, 0, Math.PI * 2);
        ctx.fillStyle = "#D8DFE9";
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();

        // Rotating spokes
        ctx.rotate(wheelAngle);
        ctx.strokeStyle = "#5B6A82";
        ctx.lineWidth = 2.6;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * -14, Math.sin(a) * -14);
          ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
          ctx.stroke();
        }

        // Hub cap
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.gold;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();

        ctx.restore();
      });

      // Small middle guide rollers
      for (let mx = b.leftX + 125; mx <= b.rightX - 125; mx += 125) {
        ctx.beginPath();
        ctx.arc(mx, cy + 12, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#8B99B0";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();
      }

      // Clear conveyor-paused callout during egg-failure recovery pause
      if (state.mode === "playing" && state.failurePauseTimer > 0) {
        const midX = (b.leftX + b.rightX) / 2;
        roundRectPath(ctx, midX - 98, cy - 15, 196, 30, 8);
        ctx.fillStyle = "#FFE357";
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();
        ctx.font = `900 13px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.ink;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("CONVEYOR PAUSED", midX, cy + 0.5);
      }

      ctx.restore();
    }

    _drawEggs(ctx, state) {
      const activeEgg = state.beltEggs[0] || null;
      const nextEgg = state.beltEggs[1] || null;
      const activeLine =
        state.mode === "playing" ? state.loop[state.currentLineIndex] || null : null;

      // 1. Tossing eggs arcing out of basket onto belt
      state.tossingEggs.forEach((egg) => {
        this._drawSingleEgg(ctx, egg, state, { isActive: false, isNext: false, checked: false });
      });

      // 2. Eggs on conveyor belt (draw right-to-left so active egg draws cleanly on top)
      for (let i = state.beltEggs.length - 1; i >= 0; i--) {
        const egg = state.beltEggs[i];
        const isActive = state.mode === "playing" && egg === activeEgg;
        const isNext = state.mode === "playing" && egg === nextEgg;
        const checked =
          Boolean(activeLine && activeLine.clickedEggIds && activeLine.clickedEggIds.has(egg.id));
        this._drawSingleEgg(ctx, egg, state, { isActive, isNext, checked, activeLine });
      }

      // 3. Falling eggs tipping into [ X ]
      state.fallingEggs.forEach((egg) => {
        this._drawSingleEgg(ctx, egg, state, { isActive: false, isNext: false, checked: false, panicking: true });
      });

      // 4. Launching success eggs shooting UP (↑)
      state.launchingEggs.forEach((egg) => {
        this._drawSingleEgg(ctx, egg, state, { isActive: false, isNext: false, checked: false, happy: true });
      });
    }

    _drawSingleEgg(ctx, egg, state, flags) {
      const rx = egg.size === "big" ? 24 : 16;
      const ry = egg.size === "big" ? 31 : 21;
      const isHovered = state.hoveredEggId === egg.id;

      // Subtle shadow on belt if riding belt
      if (egg.onBelt) {
        ctx.save();
        ctx.fillStyle = "rgba(20, 26, 38, 0.26)";
        ctx.beginPath();
        ctx.ellipse(egg.x, LAYOUT.belt.topY + 2, rx * 0.92, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Active `egg` spotlight bracket & `egg` tag (matches the middle-right sketch!)
      if (flags.isActive) {
        const liftPulse = Math.sin(state.time * 7) * 2.5;
        ctx.save();
        // Soft golden spotlight aura behind active egg
        ctx.beginPath();
        ctx.ellipse(egg.x, egg.y - ry, rx + 12, ry + 11, 0, 0, Math.PI * 2);
        ctx.fillStyle =
          state.danger > 0.3
            ? "rgba(232, 65, 72, 0.22)"
            : "rgba(242, 169, 24, 0.22)";
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = state.danger > 0.3 ? COLORS.coral : COLORS.goldDeep;
        ctx.stroke();
        ctx.setLineDash([]);

        // Overhead `egg` badge tag
        const tagY = egg.y - ry * 2 - 26 + liftPulse;
        roundRectPath(ctx, egg.x - 24, tagY, 48, 21, 6);
        ctx.fillStyle = state.danger > 0.3 ? COLORS.coral : COLORS.gold;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();

        // Downward pointer triangle
        ctx.beginPath();
        ctx.moveTo(egg.x - 5, tagY + 20);
        ctx.lineTo(egg.x + 5, tagY + 20);
        ctx.lineTo(egg.x, tagY + 26);
        ctx.closePath();
        ctx.fillStyle = state.danger > 0.3 ? COLORS.coral : COLORS.gold;
        ctx.fill();
        ctx.stroke();

        ctx.font = `800 13px ${FONT_MONO}`;
        ctx.fillStyle = state.danger > 0.3 ? "#FFFFFF" : COLORS.ink;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("egg", egg.x, tagY + 11);
        ctx.restore();
      }

      // Gentle teaching `next` hint only when `click next egg` is newly added or in the starter loop
      if (
        flags.isNext &&
        flags.activeLine &&
        flags.activeLine.kind === "click_next_egg" &&
        (flags.activeLine.newBadgeTimer > 0 || state.score < 2)
      ) {
        const tagY = egg.y - ry * 2 - 22;
        ctx.save();
        roundRectPath(ctx, egg.x - 24, tagY, 48, 19, 6);
        ctx.fillStyle = COLORS.skyBg;
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = COLORS.sky;
        ctx.stroke();
        ctx.font = `700 12px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.sky;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("next", egg.x, tagY + 10);
        ctx.restore();
      }

      ctx.save();
      // Anchor at bottom center of egg for natural squash-and-stretch on belt
      ctx.translate(egg.x, egg.y);

      // Danger trembling
      const isPanicking = flags.panicking || (flags.isActive && state.danger > 0.32);
      if (isPanicking && egg.onBelt) {
        const jitter = (Math.random() * 2 - 1) * (1.2 + state.danger * 2.8);
        ctx.translate(jitter, 0);
      }

      // Gentle wobble while riding belt or spinning when falling/launching
      let angle = egg.rotation || 0;
      if (egg.onBelt) {
        angle += Math.sin(state.beltScroll * 0.055 + egg.wobblePhase) * 0.075;
      }
      ctx.rotate(angle);

      // Squash & stretch
      let sx = 1;
      let sy = 1;
      if (egg.squashTimer > 0) {
        const s = Math.sin(egg.squashTimer * Math.PI * 2.4) * egg.squashTimer * 0.42;
        sx = 1 + s;
        sy = 1 - s * 0.85;
      } else if (isHovered && state.mode === "playing") {
        sx = 1.06;
        sy = 1.06;
      }
      ctx.scale(sx, sy);

      // Move up to egg center
      ctx.translate(0, -ry);

      // Speed trail when launching UP (↑)
      if (flags.happy) {
        ctx.save();
        ctx.strokeStyle = "rgba(242, 169, 24, 0.55)";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        [-10, 0, 10].forEach((ox) => {
          ctx.beginPath();
          ctx.moveTo(ox, ry + 6);
          ctx.lineTo(ox, ry + 26);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Draw egg body
      eggSilhouettePath(ctx, rx, ry);
      ctx.fillStyle = egg.color === "red" ? COLORS.coral : COLORS.whiteEgg;
      ctx.fill();

      // Clipped shading, crosshatch (for red eggs!), and specular gloss
      ctx.save();
      ctx.clip();

      // Right-bottom cel shade crescent
      ctx.fillStyle = egg.color === "red" ? COLORS.coralDark : COLORS.whiteEggShade;
      ctx.beginPath();
      ctx.ellipse(rx * 0.45, ry * 0.35, rx * 0.95, ry * 1.05, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = egg.color === "red" ? COLORS.coral : COLORS.whiteEgg;
      ctx.beginPath();
      ctx.ellipse(rx * 0.08, ry * 0.12, rx * 0.88, ry * 0.95, 0.12, 0, Math.PI * 2);
      ctx.fill();

      // Crosshatch texture on RED eggs (faithful to sketch + colorblind distinct!)
      if (egg.color === "red") {
        ctx.strokeStyle = "rgba(110, 16, 26, 0.30)";
        ctx.lineWidth = egg.size === "big" ? 2 : 1.5;
        const step = egg.size === "big" ? 10 : 8;
        for (let d = -ry * 2; d <= ry * 2; d += step) {
          ctx.beginPath();
          ctx.moveTo(d, -ry - 4);
          ctx.lineTo(d + ry * 1.1, ry + 4);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(d, ry + 4);
          ctx.lineTo(d + ry * 1.1, -ry - 4);
          ctx.stroke();
        }
      }

      // Glossy specular highlight
      ctx.fillStyle = egg.color === "red" ? "rgba(255, 255, 255, 0.34)" : "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.ellipse(-rx * 0.38, -ry * 0.36, rx * 0.18, ry * 0.26, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Crisp dark ink shell outline
      eggSilhouettePath(ctx, rx, ry);
      ctx.lineWidth = isHovered && state.mode === "playing" ? 3.8 : 2.8;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      // Draw expressive cartoon face
      this._drawEggFace(ctx, egg, state, rx, ry, isPanicking, flags.happy);

      // Sweat drops when panicking!
      if (isPanicking) {
        const dropPhase = (state.time * 5 + egg.wobblePhase) % 1;
        ctx.fillStyle = "#5BC0FF";
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 1.4;
        [-1, 1].forEach((side) => {
          const dx = side * (rx + 5 + dropPhase * 7);
          const dy = -ry * 0.45 + dropPhase * 12;
          ctx.beginPath();
          ctx.arc(dx, dy, 3.2 * (1 - dropPhase * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      }

      // Green check badge if already clicked during a multi-egg line (`click red eggs`, etc.)
      if (flags.checked) {
        ctx.save();
        ctx.translate(rx * 0.68, -ry * 0.65);
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.mint;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(-4.5, 0.5);
        ctx.lineTo(-1, 4);
        ctx.lineTo(5, -4);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    _drawEggFace(ctx, egg, state, rx, ry, isPanicking, isHappy) {
      const scale = egg.size === "big" ? 1 : 0.72;
      const eyeY = -ry * 0.04;
      const eyeSep = 7.5 * scale;

      ctx.save();
      ctx.strokeStyle = COLORS.ink;
      ctx.fillStyle = COLORS.ink;
      ctx.lineCap = "round";

      // Soft rosy cheeks on white eggs
      if (egg.color === "white") {
        ctx.fillStyle = "rgba(242, 132, 130, 0.42)";
        ctx.beginPath();
        ctx.ellipse(-eyeSep - 3.5 * scale, eyeY + 6 * scale, 4 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
        ctx.ellipse(eyeSep + 3.5 * scale, eyeY + 6 * scale, 4 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = COLORS.ink;
      }

      if (isHappy) {
        // Joyful ^ ^ eyes
        ctx.lineWidth = 2.6 * scale;
        [-1, 1].forEach((side) => {
          const ex = side * eyeSep;
          ctx.beginPath();
          ctx.moveTo(ex - 4 * scale, eyeY + 1);
          ctx.quadraticCurveTo(ex, eyeY - 5 * scale, ex + 4 * scale, eyeY + 1);
          ctx.stroke();
        });
        // Big happy grin
        ctx.beginPath();
        ctx.arc(0, eyeY + 6 * scale, 5.5 * scale, 0.1, Math.PI - 0.1);
        ctx.fillStyle = "#FF6B6B";
        ctx.fill();
        ctx.lineWidth = 2 * scale;
        ctx.stroke();
      } else if (egg.squashTimer > 0.18) {
        // Bonked > < squint eyes!
        ctx.lineWidth = 2.4 * scale;
        ctx.beginPath();
        ctx.moveTo(-eyeSep - 3.5 * scale, eyeY - 3 * scale);
        ctx.lineTo(-eyeSep + 2 * scale, eyeY);
        ctx.lineTo(-eyeSep - 3.5 * scale, eyeY + 3 * scale);
        ctx.moveTo(eyeSep + 3.5 * scale, eyeY - 3 * scale);
        ctx.lineTo(eyeSep - 2 * scale, eyeY);
        ctx.lineTo(eyeSep + 3.5 * scale, eyeY + 3 * scale);
        ctx.stroke();
        // Little 'o' mouth
        ctx.beginPath();
        ctx.arc(0, eyeY + 7 * scale, 3 * scale, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isPanicking) {
        // Wide terrified cartoon eyes
        [-1, 1].forEach((side) => {
          const ex = side * eyeSep;
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(ex, eyeY, 5.2 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 1.9 * scale;
          ctx.stroke();
          ctx.fillStyle = COLORS.ink;
          ctx.beginPath();
          ctx.arc(ex - 1 * scale, eyeY, 1.9 * scale, 0, Math.PI * 2);
          ctx.fill();
        });
        // Screaming oval mouth
        ctx.fillStyle = COLORS.ink;
        ctx.beginPath();
        ctx.ellipse(0, eyeY + 9.5 * scale, 4 * scale, 5.2 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Cute blinking eyes subtly glancing toward cursor
        const blinkCycle = (state.time + egg.wobblePhase * 1.7) % 4.2;
        const blinking = blinkCycle > 4.08;
        const dx = state.mouse.x - egg.x;
        const dy = state.mouse.y - (egg.y - ry);
        const dist = Math.hypot(dx, dy) || 1;
        const lookX = (dx / dist) * 1.4 * scale;
        const lookY = (dy / dist) * 1.1 * scale;

        if (blinking) {
          ctx.lineWidth = 2.2 * scale;
          [-1, 1].forEach((side) => {
            ctx.beginPath();
            ctx.moveTo(side * eyeSep - 3 * scale, eyeY);
            ctx.lineTo(side * eyeSep + 3 * scale, eyeY);
            ctx.stroke();
          });
        } else {
          [-1, 1].forEach((side) => {
            const ex = side * eyeSep;
            ctx.fillStyle = COLORS.ink;
            ctx.beginPath();
            ctx.arc(ex + lookX, eyeY + lookY, 3 * scale, 0, Math.PI * 2);
            ctx.fill();
            // Tiny white eye catchlight
            ctx.fillStyle = "#FFFFFF";
            ctx.beginPath();
            ctx.arc(ex + lookX - 1 * scale, eyeY + lookY - 1 * scale, 1.1 * scale, 0, Math.PI * 2);
            ctx.fill();
          });
        }

        // Cheeky angled eyebrows on red eggs!
        if (egg.color === "red") {
          ctx.lineWidth = 2.2 * scale;
          ctx.beginPath();
          ctx.moveTo(-eyeSep - 3.5 * scale, eyeY - 6 * scale);
          ctx.lineTo(-eyeSep + 3 * scale, eyeY - 3.5 * scale);
          ctx.moveTo(eyeSep + 3.5 * scale, eyeY - 6 * scale);
          ctx.lineTo(eyeSep - 3 * scale, eyeY - 3.5 * scale);
          ctx.stroke();
        }

        // Gentle smile
        ctx.lineWidth = 2 * scale;
        ctx.beginPath();
        ctx.arc(0, eyeY + 5 * scale, 3.8 * scale, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawHud(ctx, state) {
      const hud = LAYOUT.hud;

      // Top-right compact icon buttons (Mute, Pause, Restart)
      this._drawIconButton(ctx, hud.buttons.mute, state.muted ? "muted" : "sound", state.hoveredButton === "mute", state.muted);
      this._drawIconButton(ctx, hud.buttons.pause, state.mode === "paused" ? "play" : "pause", state.hoveredButton === "pause", state.mode === "paused");
      this._drawIconButton(ctx, hud.buttons.restart, "restart", state.hoveredButton === "restart", false);

      // SUCCESS EGGS counter (matches top-right design sketch!)
      ctx.save();
      const scoreY = 82;
      ctx.font = `800 15px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.inkSoft;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("SUCCESS EGGS:", hud.x, scoreY);

      // Golden mini egg emblem + chunky bouncing score number
      const scorePop = state.scorePop > 0 ? 1 + Math.sin(state.scorePop * Math.PI) * 0.28 : 1;
      ctx.save();
      ctx.translate(hud.x + 20, scoreY + 46);
      eggSilhouettePath(ctx, 13, 17);
      ctx.fillStyle = COLORS.gold;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.ellipse(-4.5, -5, 2.5, 4.5, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(hud.x + 48, scoreY + 48);
      ctx.scale(scorePop, scorePop);
      ctx.font = `900 44px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(String(state.score), 0, 0);
      ctx.restore();

      // Streak pill inline beside score when active
      if (state.streak >= 3 && state.mode === "playing") {
        const sx = hud.x + (state.score >= 100 ? 148 : state.score >= 10 ? 122 : 96);
        roundRectPath(ctx, sx, scoreY + 32, 92, 28, 8);
        ctx.fillStyle = COLORS.goldSoft;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = COLORS.goldDeep;
        ctx.stroke();
        ctx.font = `800 13px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.goldDeep;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`x${state.streak} HOT!`, sx + 46, scoreY + 47);
      }

      // EGG LIVES ♡ ♡ ♡ (matches top-right sketch!)
      const livesY = 166;
      ctx.font = `800 15px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.inkSoft;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("EGG LIVES", hud.x, livesY);

      for (let i = 0; i < state.maxLives; i++) {
        const hx = hud.x + 22 + i * 52;
        const hy = livesY + 46;
        const alive = i < state.lives;
        const beat = alive ? 1 + state.beatPulse * 0.06 : 1;
        this._drawHeart(ctx, hx, hy, 19 * beat, alive);
      }

      // Compact BEST score readout below hearts if present
      if (state.bestScore > 0) {
        ctx.font = `700 13px ${FONT_MONO}`;
        ctx.fillStyle = "rgba(78, 88, 112, 0.72)";
        ctx.fillText(`BEST: ${state.bestScore}`, hud.x, livesY + 78);
      }

      ctx.restore();
    }

    _drawHeart(ctx, cx, cy, size, filled) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.moveTo(0, size * 0.78);
      ctx.bezierCurveTo(-size * 1.15, size * 0.15, -size * 1.05, -size * 0.85, 0, -size * 0.25);
      ctx.bezierCurveTo(size * 1.05, -size * 0.85, size * 1.15, size * 0.15, 0, size * 0.78);
      ctx.closePath();

      if (filled) {
        ctx.fillStyle = COLORS.coral;
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();
        // Gloss highlight
        ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
        ctx.beginPath();
        ctx.ellipse(-size * 0.36, -size * 0.24, size * 0.16, size * 0.1, -0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "rgba(30, 36, 51, 0.06)";
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "rgba(30, 36, 51, 0.35)";
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    _drawIconButton(ctx, rect, icon, hovered, active) {
      ctx.save();
      roundRectPath(ctx, rect.x, rect.y + (hovered ? 1 : 0), rect.w, rect.h, 8);
      ctx.fillStyle = active ? COLORS.goldSoft : hovered ? "#FFFFFF" : "#F5EFE0";
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2 + (hovered ? 1 : 0);
      ctx.strokeStyle = COLORS.ink;
      ctx.fillStyle = COLORS.ink;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (icon === "sound" || icon === "muted") {
        // Speaker cone
        ctx.beginPath();
        ctx.moveTo(cx - 9, cy - 4);
        ctx.lineTo(cx - 4, cy - 4);
        ctx.lineTo(cx + 2, cy - 8);
        ctx.lineTo(cx + 2, cy + 8);
        ctx.lineTo(cx - 4, cy + 4);
        ctx.lineTo(cx - 9, cy + 4);
        ctx.closePath();
        ctx.fill();

        if (icon === "sound") {
          ctx.beginPath();
          ctx.arc(cx + 4, cy, 4.5, -0.7, 0.7);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx + 5, cy, 8, -0.75, 0.75);
          ctx.stroke();
        } else {
          ctx.strokeStyle = COLORS.coral;
          ctx.beginPath();
          ctx.moveTo(cx + 5, cy - 4);
          ctx.lineTo(cx + 12, cy + 4);
          ctx.moveTo(cx + 12, cy - 4);
          ctx.lineTo(cx + 5, cy + 4);
          ctx.stroke();
        }
      } else if (icon === "pause") {
        ctx.fillRect(cx - 6, cy - 7, 4, 14);
        ctx.fillRect(cx + 2, cy - 7, 4, 14);
      } else if (icon === "play") {
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy - 7);
        ctx.lineTo(cx + 7, cy);
        ctx.lineTo(cx - 5, cy + 7);
        ctx.closePath();
        ctx.fill();
      } else if (icon === "restart") {
        ctx.beginPath();
        ctx.arc(cx, cy, 7.5, -Math.PI * 0.75, Math.PI * 0.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy - 8);
        ctx.lineTo(cx - 6, cy - 2);
        ctx.lineTo(cx, cy - 4);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawForHeader(ctx, state, showProgressPill) {
      const hx = LAYOUT.code.headerX;
      const hy = LAYOUT.code.headerY;

      ctx.save();
      ctx.font = `900 33px ${FONT_MONO}`;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";

      let x = hx;
      const tokens = [
        { text: "for ", color: COLORS.coral },
        { text: "egg", color: COLORS.goldDeep },
        { text: " in ", color: COLORS.coral },
        { text: "basket", color: COLORS.wickerDark },
        { text: ":", color: COLORS.ink },
      ];
      tokens.forEach((tk) => {
        ctx.fillStyle = tk.color;
        ctx.fillText(tk.text, x, hy);
        x += ctx.measureText(tk.text).width;
      });

      // Inline finite-basket progress pill (`basket #1` + egg pips for this basket)
      if (showProgressPill) {
        const total = state.basketTotal;
        const done = state.basketOutcomes.length;
        const remaining = Math.max(0, total - done);
        const label = `basket #${state.basketNum}`;
        ctx.font = `800 13px ${FONT_MONO}`;
        const labelW = ctx.measureText(label).width;
        const pillX = x + 16;
        const pillY = hy + 5;
        const pillW = Math.round(labelW + 24 + total * 20);

        roundRectPath(ctx, pillX, pillY, pillW, 28, 14);
        ctx.fillStyle = remaining === 1 ? COLORS.goldSoft : "#F2EAD6";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = remaining === 1 ? COLORS.goldDeep : "rgba(30, 36, 51, 0.35)";
        ctx.stroke();

        ctx.fillStyle = remaining === 1 ? COLORS.goldDeep : COLORS.inkSoft;
        ctx.textBaseline = "middle";
        ctx.fillText(label, pillX + 12, pillY + 14.5);

        // One egg pip per egg in this basket (gold = ok, coral = failed, white = pending)
        const pipsStartX = pillX + labelW + 24;
        for (let i = 0; i < total; i++) {
          const px = pipsStartX + i * 20;
          const py = pillY + 14;
          const outcome = state.basketOutcomes[i];
          ctx.save();
          ctx.translate(px, py);
          eggSilhouettePath(ctx, 5.8, 7.6);
          ctx.fillStyle =
            outcome === "ok"
              ? COLORS.gold
              : outcome === "fail"
                ? COLORS.coral
                : "#FFFDF6";
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = COLORS.ink;
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();
    }

    _drawTitleCode(ctx, state) {
      this._drawForHeader(ctx, state, false);

      // Vertical indent guide line
      ctx.save();
      ctx.strokeStyle = "rgba(45, 140, 224, 0.45)";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(92, 82);
      ctx.lineTo(92, 344);
      ctx.stroke();

      // Subtitle note right under header
      ctx.font = `700 16px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.inkSoft;
      ctx.fillText("# stuck in a loop — finish each egg before [ X ]", 112, 80);

      // Big interactive clickable `▷ click here to start!` code line
      const card = LAYOUT.titleStartCard;
      const hovered = state.hoveredButton === "start";
      const bob = Math.sin(state.time * 5.5) * 4;

      // Active bouncing pointer ▷
      ctx.fillStyle = COLORS.coral;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(74 + bob, card.y + card.h / 2 - 12);
      ctx.lineTo(96 + bob, card.y + card.h / 2);
      ctx.lineTo(74 + bob, card.y + card.h / 2 + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Offset shadow
      roundRectPath(ctx, card.x + 5, card.y + 6, card.w, card.h, 12);
      ctx.fillStyle = COLORS.gold;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      // Button face
      const pressShift = hovered ? 2 : 0;
      roundRectPath(ctx, card.x + pressShift, card.y + pressShift, card.w, card.h, 12);
      ctx.fillStyle = hovered ? "#FFF9E2" : "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      ctx.font = `900 26px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("click this line to start!", card.x + 24 + pressShift, card.y + card.h / 2 + pressShift);

      // Key badge [SPACE] on right of start card
      roundRectPath(ctx, card.x + card.w - 104 + pressShift, card.y + 16 + pressShift, 84, 34, 8);
      ctx.fillStyle = COLORS.goldSoft;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();
      ctx.font = `800 14px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = "center";
      ctx.fillText("SPACE", card.x + card.w - 62 + pressShift, card.y + 34 + pressShift);

      // Ghost preview of upcoming loop lines so players immediately get the joke!
      const previews = [
        "press  [W] [A] [S] [D]",
        "click  egg",
        "# clear basket -> +1 new line!",
      ];
      previews.forEach((line, i) => {
        const py = card.y + card.h + 24 + i * 44;
        roundRectPath(ctx, card.x, py, 460, 34, 8);
        ctx.fillStyle = "rgba(255, 255, 255, 0.56)";
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = "rgba(30, 36, 51, 0.18)";
        ctx.stroke();
        ctx.font = `700 18px ${FONT_MONO}`;
        ctx.fillStyle = i === 2 ? "rgba(78, 88, 112, 0.72)" : "rgba(30, 36, 51, 0.55)";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(line, card.x + 16, py + 17);
      });

      // Clean control strip
      ctx.font = `700 15px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.inkSoft;
      ctx.textAlign = "left";
      ctx.fillText("controls: mouse + left hand (WASD, Q, E, SPACE, SHIFT)", 112, 376);

      ctx.restore();
    }

    _drawCodeLoop(ctx, state) {
      this._drawForHeader(ctx, state, true);

      const cfg = LAYOUT.code;
      const totalH = state.loop.length * (cfg.lineH + cfg.lineGap) - cfg.lineGap;

      // Vertical Python loop indentation rail
      ctx.save();
      ctx.strokeStyle = "rgba(45, 140, 224, 0.42)";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(92, cfg.listY + 4);
      ctx.lineTo(92, cfg.listY + Math.max(36, totalH) + 4);
      ctx.stroke();

      // Tiny loop-back return arrow curling from bottom back to `for`!
      const bottomY = cfg.listY + Math.max(36, totalH) + 4;
      ctx.strokeStyle = "rgba(45, 140, 224, 0.34)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(92, bottomY);
      ctx.lineTo(74, bottomY);
      ctx.lineTo(74, 68);
      ctx.lineTo(86, 68);
      ctx.stroke();
      ctx.fillStyle = "rgba(45, 140, 224, 0.45)";
      ctx.beginPath();
      ctx.moveTo(91, 68);
      ctx.lineTo(83, 63);
      ctx.lineTo(83, 73);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Draw every instruction line
      state.loop.forEach((line, idx) => {
        const isDone = idx < state.currentLineIndex;
        const isActive = idx === state.currentLineIndex && state.mode === "playing";
        const baseY = cfg.listY + idx * (cfg.lineH + cfg.lineGap);

        // Slide-in spring offset for newly added lines
        const slideOffset = (1 - line.slideIn) * -42;
        const shakeOffset =
          line.shakeTimer > 0 ? Math.sin(line.shakeTimer * 62) * 8 * (line.shakeTimer / 0.28) : 0;
        const activePopX = isActive ? 8 : 0;
        const x = cfg.listX + activePopX + slideOffset + shakeOffset + (line.scootX || 0);
        const y = baseY;
        const w = cfg.lineW;
        const h = cfg.lineH;

        // Store exact bounds for mouse hit-testing (`click this text`!)
        line.bounds.x = x;
        line.bounds.y = y;
        line.bounds.w = w;
        line.bounds.h = h;

        ctx.save();

        // Left execution indicator (`▷` for active, `✓` for done)
        if (isActive) {
          const bounce = Math.sin(state.time * 11) * 3;
          ctx.fillStyle = COLORS.coral;
          ctx.strokeStyle = COLORS.ink;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(76 + bounce, y + h / 2 - 9);
          ctx.lineTo(96 + bounce, y + h / 2);
          ctx.lineTo(76 + bounce, y + h / 2 + 9);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (isDone) {
          ctx.strokeStyle = COLORS.mint;
          ctx.lineWidth = 3.2;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(77, y + h / 2 + 1);
          ctx.lineTo(83, y + h / 2 + 7);
          ctx.lineTo(94, y + h / 2 - 6);
          ctx.stroke();
        }

        // Card background & drop shadow
        const isTextClickable = isActive && line.kind === "click_this_text";
        const isHoveredText = isTextClickable && state.hoveredLineId === line.id;

        if (isActive) {
          // Offset tactile shadow
          roundRectPath(ctx, x + 4, y + 4, w, h, 9);
          ctx.fillStyle = line.flashError > 0 ? COLORS.coral : COLORS.gold;
          ctx.fill();
        }

        roundRectPath(ctx, x, y + (isHoveredText ? 1 : 0), w, h, 9);
        if (line.flashError > 0) {
          ctx.fillStyle = "#FFE0E0";
        } else if (isActive) {
          ctx.fillStyle = isHoveredText ? "#FFF9DF" : "#FFFFFF";
        } else if (isDone) {
          ctx.fillStyle = "rgba(220, 247, 230, 0.85)";
        } else {
          ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
        }
        ctx.fill();

        ctx.lineWidth = isActive ? 2.8 : 1.6;
        ctx.strokeStyle =
          line.flashError > 0
            ? COLORS.coral
            : isActive
              ? COLORS.ink
              : isDone
                ? "rgba(40, 169, 106, 0.45)"
                : "rgba(30, 36, 51, 0.22)";
        ctx.stroke();

        // Render instruction text, keycaps, and checkboxes inside the card!
        this._drawInstructionContent(ctx, line, state, x, y + (isHoveredText ? 1 : 0), w, h, isActive, isDone);

        // Tilted "NEW!" / "UPGRADE!" badge on freshly introduced lines
        if (line.newBadgeTimer > 0 && line.badgeText) {
          const alpha = Math.min(1, line.newBadgeTimer * 1.5);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(x + w - 42, y + 4);
          ctx.rotate(0.12);
          roundRectPath(ctx, -34, -12, 68, 22, 6);
          ctx.fillStyle = "#FFE047";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = COLORS.ink;
          ctx.stroke();
          ctx.font = `900 12px ${FONT_MONO}`;
          ctx.fillStyle = COLORS.ink;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(line.badgeText, 0, 0);
          ctx.restore();
        }

        ctx.restore();
      });
    }

    _drawInstructionContent(ctx, line, state, x, y, w, h, isActive, isDone) {
      const cy = y + h / 2;
      let cx = x + 16;

      ctx.save();
      if (isDone) ctx.globalAlpha = 0.62;

      const drawText = (str, color, weight = "800", size = 20) => {
        ctx.font = `${weight} ${size}px ${FONT_MONO}`;
        ctx.fillStyle = color;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(str, cx, cy + 0.5);
        cx += ctx.measureText(str).width;
      };

      const drawPill = (str, bg, fg, border) => {
        ctx.font = `800 18px ${FONT_MONO}`;
        const tw = ctx.measureText(str).width;
        const pw = tw + 16;
        roundRectPath(ctx, cx, cy - 13, pw, 26, 6);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = border || fg;
        ctx.stroke();
        ctx.fillStyle = fg;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(str, cx + pw / 2, cy + 0.5);
        cx += pw + 8;
      };

      const drawCheckboxes = (total, doneCount) => {
        cx += 10;
        const size = 22;
        const gap = 7;
        for (let i = 0; i < total; i++) {
          const checked = isDone || i < doneCount;
          const bx = cx + i * (size + gap);
          const by = cy - size / 2;
          roundRectPath(ctx, bx, by, size, size, 5);
          ctx.fillStyle = checked ? COLORS.mintBg : "#FFFFFF";
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = checked ? COLORS.mint : COLORS.ink;
          ctx.stroke();

          if (checked) {
            ctx.strokeStyle = COLORS.mint;
            ctx.lineWidth = 3;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.beginPath();
            ctx.moveTo(bx + 5, by + 11.5);
            ctx.lineTo(bx + 9.5, by + 16);
            ctx.lineTo(bx + 17.5, by + 6);
            ctx.stroke();
          }
        }
        cx += total * (size + gap);
      };

      const drawKeycaps = (keys, doneCount) => {
        cx += 6;
        keys.forEach((label, i) => {
          const pressed = isDone || i < doneCount;
          const isNextKey = isActive && i === doneCount;
          const kw = label.length > 1 ? Math.max(58, label.length * 11 + 16) : 30;
          const kh = 27;
          const ky = cy - kh / 2 + (pressed ? 2 : 0);

          // 3D keycap bottom bezel
          if (!pressed) {
            roundRectPath(ctx, cx, ky + 3, kw, kh, 6);
            ctx.fillStyle = isNextKey ? COLORS.goldDeep : "#A8B0C2";
            ctx.fill();
          }

          roundRectPath(ctx, cx, ky, kw, kh, 6);
          ctx.fillStyle = pressed
            ? COLORS.mintBg
            : isNextKey
              ? COLORS.goldSoft
              : "#F5F6FA";
          ctx.fill();
          ctx.lineWidth = isNextKey ? 2.4 : 1.8;
          ctx.strokeStyle = pressed ? COLORS.mint : COLORS.ink;
          ctx.stroke();

          ctx.font = `900 ${label.length > 1 ? 13 : 16}px ${FONT_MONO}`;
          ctx.fillStyle = pressed ? COLORS.mint : COLORS.ink;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, cx + kw / 2, ky + kh / 2 + 0.5);

          cx += kw + 7;
        });
      };

      if (line.kind === "press_wasd") {
        drawText(line.reverse ? "reverse " : "press ", line.reverse ? COLORS.purple : COLORS.ink);
        const keys = line.keys.length ? line.keys : line.reverse ? ["D", "S", "A", "W"] : ["W", "A", "S", "D"];
        drawKeycaps(keys, line.progress);
      } else if (line.kind === "key_combo") {
        drawText("key combo! ", COLORS.purple);
        const keys = line.keys.length ? line.keys : ["Q", "E", "W"];
        drawKeycaps(keys, line.progress);
      } else if (line.kind === "random_key_combo") {
        drawText("random key combo! ", COLORS.coralDark);
        const keys = line.keys.length ? line.keys : ["Q", "E", "W"];
        drawKeycaps(keys, line.progress);
      } else if (line.kind === "mash_space") {
        drawText("mash ", COLORS.ink);
        drawKeycaps(["SPACE"], isDone ? 1 : 0);
        drawText(`x ${line.count}`, COLORS.ink);
        drawCheckboxes(line.count, line.progress);
      } else if (line.kind === "click_egg") {
        drawText("click ", COLORS.ink);
        drawPill("egg", COLORS.goldSoft, COLORS.goldDeep, COLORS.goldDeep);
        if (line.count > 1) {
          drawText(`x ${line.count}`, COLORS.ink);
          drawCheckboxes(line.count, line.progress);
        }
      } else if (line.kind === "click_next_egg") {
        drawText("click ", COLORS.ink);
        drawPill("next", COLORS.skyBg, COLORS.sky, COLORS.sky);
        drawText("egg", COLORS.ink);
        if (isActive && line.autoSkipTimer > 0) {
          cx += 14;
          drawPill(`${line.autoSkipMessage} skip!`, COLORS.mintBg, COLORS.mint, COLORS.mint);
        }
      } else if (line.kind === "click_this_text") {
        drawText("click ", COLORS.ink);
        drawPill(
          "this text",
          isActive ? "#FFF1C1" : "#F2EFE7",
          COLORS.coralDark,
          COLORS.coral
        );
        if (line.count > 1) {
          drawText(`x ${line.count}`, COLORS.ink);
          drawCheckboxes(line.count, line.progress);
        } else if (isActive) {
          // Small animated cursor cue cleanly placed to the right of the pill
          const wiggle = Math.sin(state.time * 10) * 3;
          ctx.font = `700 14px ${FONT_MONO}`;
          ctx.fillStyle = COLORS.coral;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText("<- click here!", cx + 8 + wiggle, cy + 0.5);
        }
      } else if (
        line.kind === "click_red_eggs" ||
        line.kind === "click_white_eggs" ||
        line.kind === "click_small_eggs" ||
        line.kind === "click_big_eggs"
      ) {
        drawText("click ", COLORS.ink);
        if (line.kind === "click_red_eggs") {
          drawPill("red", "#FFE3E5", COLORS.coralDark, COLORS.coral);
        } else if (line.kind === "click_white_eggs") {
          drawPill("white", "#FFFFFF", COLORS.ink, COLORS.inkSoft);
        } else if (line.kind === "click_small_eggs") {
          drawPill("small", COLORS.skyBg, COLORS.sky, COLORS.sky);
        } else {
          drawPill("big", "#F3E8FF", COLORS.purple, COLORS.purple);
        }
        drawText("eggs", COLORS.ink);

        if (isActive && line.autoSkipTimer > 0) {
          cx += 14;
          drawPill(`${line.autoSkipMessage} skip!`, COLORS.mintBg, COLORS.mint, COLORS.mint);
        } else if (isActive || isDone) {
          const count = isActive ? line.targetCount : Math.max(0, line.targetCount);
          if (count > 0) {
            drawCheckboxes(Math.min(7, count), line.progress);
          }
        }
      } else if (line.kind === "click_basket") {
        drawText("click ", COLORS.ink);
        drawPill("basket ->", "#FCEBD2", COLORS.wickerDark, COLORS.wicker);
      } else if (line.kind === "shift_click_egg") {
        const shiftHeld = state.shiftHeld && isActive;
        // Live [SHIFT] indicator!
        const kw = 66;
        const kh = 27;
        const ky = cy - kh / 2 + (shiftHeld ? 2 : 0);
        if (!shiftHeld) {
          roundRectPath(ctx, cx, ky + 3, kw, kh, 6);
          ctx.fillStyle = COLORS.inkSoft;
          ctx.fill();
        }
        roundRectPath(ctx, cx, ky, kw, kh, 6);
        ctx.fillStyle = shiftHeld ? COLORS.mintBg : "#F5F6FA";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = shiftHeld ? COLORS.mint : COLORS.ink;
        ctx.stroke();
        ctx.font = `900 13px ${FONT_MONO}`;
        ctx.fillStyle = shiftHeld ? COLORS.mint : COLORS.ink;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("SHIFT", cx + kw / 2, ky + kh / 2 + 0.5);
        cx += kw + 10;

        drawText("+ click ", COLORS.ink);
        drawPill("egg", COLORS.goldSoft, COLORS.goldDeep, COLORS.goldDeep);
      } else if (line.kind === "if_red_branch") {
        drawText("if ", COLORS.purple, "900", 18);
        drawPill("red", "#FFE3E5", COLORS.coralDark, COLORS.coral);
        drawText(": click ", COLORS.ink, "800", 18);
        drawPill("egg", COLORS.goldSoft, COLORS.goldDeep, COLORS.goldDeep);
        drawText("else ", COLORS.purple, "900", 18);
        drawKeycaps(["SPACE"], isDone ? 1 : 0);
      }

      ctx.restore();
    }

    _drawMilestoneBanner(ctx, state) {
      // Positioned in the open top gap between `basket #N` and the top-right buttons so it never covers eggs or code.
      const t = Math.min(1, state.bannerTimer / 0.35);
      const scale = state.bannerTimer > 1.55 ? 1 + (state.bannerTimer - 1.55) * 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t);
      ctx.translate(838, 44);
      ctx.scale(scale, scale);

      roundRectPath(ctx, -162, -24, 324, 48, 12);
      ctx.fillStyle = "#FFE357";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      ctx.font = `900 17px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.bannerTitle, 0, -7);

      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.coralDark;
      ctx.fillText(state.bannerSubtitle, 0, 12);
      ctx.restore();
    }

    _drawParticles(ctx, state) {
      state.particles.forEach((p) => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          if (p.outline) {
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = COLORS.ink;
            ctx.stroke();
          }
        } else if (p.shape === "shard") {
          ctx.beginPath();
          ctx.moveTo(-p.size, -p.size * 0.6);
          ctx.lineTo(p.size, -p.size * 0.2);
          ctx.lineTo(0, p.size);
          ctx.closePath();
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = COLORS.ink;
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
        }
        ctx.restore();
      });
    }

    _drawFloaters(ctx, state) {
      state.floaters.forEach((f) => {
        const alpha = Math.max(0, Math.min(1, f.life / (f.maxLife * 0.45)));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${f.size}px ${FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = "#FFFFFF";
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      });
    }

    _drawPauseOverlay(ctx, state) {
      ctx.save();
      ctx.fillStyle = "rgba(30, 36, 51, 0.36)";
      ctx.fillRect(0, 0, W, H);

      roundRectPath(ctx, 390, 232, 420, 266, 18);
      ctx.fillStyle = COLORS.paper;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      ctx.font = `900 32px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("LOOP PAUSED", W / 2, 290);

      this._drawModalButton(
        ctx,
        LAYOUT.pauseResumeBtn,
        "▷ resume loop  [P]",
        COLORS.gold,
        state.hoveredButton === "resume"
      );
      this._drawModalButton(
        ctx,
        LAYOUT.pauseRestartBtn,
        "restart from egg 0",
        "#FFFFFF",
        state.hoveredButton === "pause_restart"
      );

      ctx.restore();
    }

    _drawGameOverOverlay(ctx, state) {
      ctx.save();
      ctx.fillStyle = "rgba(30, 36, 51, 0.45)";
      ctx.fillRect(0, 0, W, H);

      // Notebook traceback card
      const cx = 310;
      const cy = 148;
      const cw = 580;
      const ch = 414;

      roundRectPath(ctx, cx + 8, cy + 8, cw, ch, 18);
      ctx.fillStyle = "rgba(30, 36, 51, 0.35)";
      ctx.fill();

      roundRectPath(ctx, cx, cy, cw, ch, 18);
      ctx.fillStyle = COLORS.paper;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      // Coral header strip
      ctx.save();
      roundRectPath(ctx, cx, cy, cw, 64, 18);
      ctx.clip();
      ctx.fillStyle = COLORS.coral;
      ctx.fillRect(cx, cy, cw, 64);
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(cx, cy + 64);
      ctx.lineTo(cx + cw, cy + 64);
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      ctx.font = `900 24px ${FONT_MONO}`;
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("EggDroppedError: loop crashed!", W / 2, cy + 33);

      // Playful traceback snippet
      ctx.font = `700 15px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.inkSoft;
      ctx.fillText('File "basket.py", line ' + (state.currentLineIndex + 2) + ", in <for egg in basket>", W / 2, cy + 96);

      // 3 crisp stat tiles
      const stats = [
        { label: "SUCCESS EGGS", val: String(state.score), accent: COLORS.gold },
        { label: "BEST", val: String(state.bestScore), accent: COLORS.mint },
        { label: "LOOP LINES", val: String(state.loop.length), accent: COLORS.sky },
      ];
      stats.forEach((st, i) => {
        const sx = cx + 34 + i * 176;
        const sy = cy + 132;
        roundRectPath(ctx, sx, sy, 160, 126, 12);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();

        ctx.font = `800 13px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.inkSoft;
        ctx.textAlign = "center";
        ctx.fillText(st.label, sx + 80, sy + 28);

        ctx.font = `900 48px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.ink;
        ctx.fillText(st.val, sx + 80, sy + 82);

        // Color underline accent
        ctx.fillStyle = st.accent;
        roundRectPath(ctx, sx + 26, sy + 110, 108, 6, 3);
        ctx.fill();
      });

      if (state.isNewBest && state.score > 0) {
        roundRectPath(ctx, W / 2 - 86, cy + 272, 172, 28, 14);
        ctx.fillStyle = "#FFE357";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = COLORS.ink;
        ctx.stroke();
        ctx.font = `900 14px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.ink;
        ctx.fillText("NEW BEST SCORE!", W / 2, cy + 286.5);
      }

      this._drawModalButton(
        ctx,
        LAYOUT.gameOverBtn,
        "▷ run loop again  [SPACE]",
        COLORS.gold,
        state.hoveredButton === "retry"
      );

      ctx.restore();
    }

    _drawModalButton(ctx, rect, label, bg, hovered) {
      ctx.save();
      roundRectPath(ctx, rect.x + 4, rect.y + 5, rect.w, rect.h, 12);
      ctx.fillStyle = COLORS.ink;
      ctx.fill();

      const shift = hovered ? 2 : 0;
      roundRectPath(ctx, rect.x + shift, rect.y + shift, rect.w, rect.h, 12);
      ctx.fillStyle = hovered ? "#FFE066" : bg;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS.ink;
      ctx.stroke();

      ctx.font = `900 20px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, rect.x + rect.w / 2 + shift, rect.y + rect.h / 2 + shift + 1);
      ctx.restore();
    }
  }

  window.GameRenderer = GameRenderer;
})();
