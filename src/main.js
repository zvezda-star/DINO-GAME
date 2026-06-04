const { Game, Scene } = MojEngine;

const SPRITES = {
  dino: [
    "0000000001111110",
    "0000000011111111",
    "0000000011111111",
    "0000000011101111",
    "0000000011111111",
    "0000000011111000",
    "1000000111111110",
    "1000001111110000",
    "1100011111110000",
    "1111111111110000",
    "0111111111100000",
    "0011111111100000",
    "0001111111000000",
  ],
  legL: ["0000111110000000", "0000110000000000"],
  legR: ["0000111110000000", "0000000110000000"],
  cactus: [
    "001100",
    "001100",
    "011110",
    "111111",
    "111111",
    "111111",
    "001100",
    "001100",
    "001100",
  ],
  birdU: ["00001100", "01111110", "11111111", "11111110", "01111000"],
  birdD: [
    "00001100",
    "01111110",
    "11111111",
    "11111110",
    "11110000",
    "11000000",
  ],
  cloud: ["0001110000", "0011111000", "0111111110", "1111111111"],
};

// ЗВУК
const AudioGame = {
  ctx: null,
  init() {
    if (!this.ctx)
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
  },
  play(freq, type, duration) {
    this.init();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      this.ctx.currentTime + duration,
    );
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  },
  jump() {
    this.play(300, "square", 0.1);
  },
  die() {
    this.play(100, "sawtooth", 0.3);
  },
  point() {
    this.play(800, "sine", 0.1);
  },
};

class GameScene extends Scene {
  init() {
    this.scoreDisp = document.getElementById("score-display");
    this.hiDisp = document.getElementById("hi-display");
    this.overlay = document.getElementById("overlay");

    this.active = false;
    this.score = 0;
    this.hi = parseInt(localStorage.getItem("dino_hi_pro") || "0", 10);
    this.speed = 6;
    this.frames = 0;
    this.lastObs = 0;
    this.obstacles = [];
    this.clouds = [];

    // Динозавр
    this.DINO = {
      x: 50,
      y: 0,
      w: 40,
      h: 44,
      dy: 0,
      jump: 12,
      grav: 0.6,
      grounded: true,
      step: 0,
    };

    this.hiDisp.innerText = "HI " + String(this.hi).padStart(5, "0");
    this.scoreDisp.innerText = "00000";
    this.overlay.style.display = "block";

    this._resize();
    window.addEventListener("resize", () => this._resize());

    this._onKeyDown = (e) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        this._handleInput();
      }
    };
    this._onTouch = (e) => {
      e.preventDefault();
      this._handleInput();
    };
    this._onMouse = (e) => {
      if (e.button === 0) {
        e.preventDefault();
        this._handleInput();
      }
    };

    window.addEventListener("keydown", this._onKeyDown);
    this.game.canvas.addEventListener("touchstart", this._onTouch, {
      passive: false,
    });
    this.game.canvas.addEventListener("mousedown", this._onMouse);
  }

  _resize() {
    const container = this.game.canvas.parentElement;
    this.game.setSize(container.clientWidth, container.clientHeight);
  }

  destroyScene() {
    window.removeEventListener("keydown", this._onKeyDown);
    this.game.canvas.removeEventListener("touchstart", this._onTouch);
    this.game.canvas.removeEventListener("mousedown", this._onMouse);
    window.removeEventListener("resize", () => this._resize());
  }

  // Обработчик нажатия
  _handleInput() {
    if (!this.active) {
      this._startGame();
    } else if (this.DINO.grounded) {
      AudioGame.jump();
      this.DINO.dy = -this.DINO.jump;
      this.DINO.grounded = false;
    }
  }

  _startGame() {
    this.active = true;
    this.score = 0;
    this.speed = 6;
    this.frames = 0;
    this.lastObs = 0;
    this.obstacles = [];
    this.DINO.y = 0;
    this.DINO.dy = 0;
    this.DINO.grounded = true;
    this.overlay.style.display = "none";
  }

  update(dt) {
    if (!this.active) return;

    this.frames++;

    this.score += 0.15;
    this.speed = Math.min(15, 6 + this.score / 500);

    if (
      Math.floor(this.score) > 0 &&
      Math.floor(this.score) % 100 === 0 &&
      this.frames % 10 === 0
    ) {
      AudioGame.point();
    }

    // Физика динозавра
    if (!this.DINO.grounded) {
      this.DINO.dy += this.DINO.grav;
      this.DINO.y -= this.DINO.dy;
    }
    if (this.DINO.y < 0) {
      this.DINO.y = 0;
      this.DINO.dy = 0;
      this.DINO.grounded = true;
    }
    // Анимация ног
    if (this.frames % 8 === 0) {
      this.DINO.step = 1 - this.DINO.step;
    }

    // Генерация препятствий
    if (this.frames - this.lastObs > Math.max(60, 120 - this.speed * 4)) {
      const obs = {
        x: this.game.width + 100,
        type: this.score > 100 && Math.random() > 0.8 ? "bird" : "cactus", // <-- ИСПРАВЛЕНО: птеродактили после 100 очков
        size: 3,
      };
      if (obs.type === "cactus") {
        obs.w = 18;
        obs.h = 27;
        obs.y = this.game.height - obs.h - 2;
      } else {
        obs.w = 24;
        obs.h = 15;
        const lvls = [30, 70, 100];
        obs.y = this.game.height - lvls[Math.floor(Math.random() * 3)];
      }
      this.obstacles.push(obs);
      this.lastObs = this.frames;
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.x -= this.speed;

      const dY = this.game.height - 46 - this.DINO.y;
      if (
        this.DINO.x + 10 < o.x + o.w &&
        this.DINO.x + this.DINO.w - 10 > o.x &&
        dY + 10 < o.y + o.h &&
        dY + this.DINO.h - 5 > o.y
      ) {
        this._gameOver();
        return;
      }

      if (o.x < -50) this.obstacles.splice(i, 1);
    }

    this.scoreDisp.innerText = Math.floor(this.score)
      .toString()
      .padStart(5, "0");
  }

  draw(ctx) {
    ctx.clearRect(0, 0, this.game.width, this.game.height);

    // Земля
    ctx.fillStyle = "#535353";
    ctx.fillRect(0, this.game.height - 2, this.game.width, 2);

    if (!this.active) return; // если игра не начата, рисуем только землю

    // Динозавр
    const dY = this.game.height - 46 - this.DINO.y;
    this._drawMatrix(SPRITES.dino, this.DINO.x, dY, 2.8, "#535353");
    this._drawMatrix(
      this.DINO.step === 0 ? SPRITES.legL : SPRITES.legR,
      this.DINO.x,
      dY + 36,
      2.8,
      "#535353",
    );

    // Препятствия
    for (let o of this.obstacles) {
      const matrix =
        o.type === "cactus"
          ? SPRITES.cactus
          : this.frames % 20 < 10
            ? SPRITES.birdU
            : SPRITES.birdD;
      this._drawMatrix(matrix, o.x, o.y, o.size, "#535353");
    }
  }

  _drawMatrix(matrix, x, y, size, color) {
    const ctx = this.game.ctx;
    ctx.fillStyle = color;
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] === "1") {
          ctx.fillRect(x + c * size, y + r * size, size, size);
        }
      }
    }
  }

  _gameOver() {
    this.active = false;
    AudioGame.die();
    this.overlay.innerHTML =
      "ИГРА ОКОНЧЕНА<br><span style='font-size:12px'>Нажми чтобы повторить</span>";
    this.overlay.style.display = "block";
    if (this.score > this.hi) {
      this.hi = Math.floor(this.score);
      localStorage.setItem("dino_hi_pro", this.hi);
      this.hiDisp.innerText = "HI " + String(this.hi).padStart(5, "0");
    }
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const container = document.getElementById("game-container");
  const game = new Game(
    "canvas",
    container.clientWidth,
    container.clientHeight,
  );
  const scene = new GameScene("main");
  game.addScene(scene);
  game.setScene("main");
  game.start();

  document.getElementById("overlay").addEventListener("click", () => {
    if (!scene.active) {
      scene._startGame();
    }
  });
});
