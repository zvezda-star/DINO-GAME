(function (global) {
  "use strict";

  // ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  class EventBus {
    constructor() {
      this._listeners = {};
    }

    on(event, callback, context = null) {
      if (!this._listeners[event]) {
        this._listeners[event] = [];
      }
      this._listeners[event].push({ callback, context });
    }

    off(event, callback) {
      if (!this._listeners[event]) return;
      this._listeners[event] = this._listeners[event].filter(
        (l) => l.callback !== callback,
      );
    }

    emit(event, ...args) {
      if (!this._listeners[event]) return;
      for (let l of this._listeners[event]) {
        l.callback.apply(l.context, args);
      }
    }
  }
  class Input {
    constructor(canvas) {
      this.keys = {}; // текущее состояние (зажата)
      this.keysPressed = {}; // нажата в этом кадре
      this.mouseX = 0;
      this.mouseY = 0;
      this.mousePressed = false;
      this.mouseJustPressed = false;

      this._canvas = canvas;
      this._onKeyDown = this._onKeyDown.bind(this);
      this._onKeyUp = this._onKeyUp.bind(this);
      this._onMouseMove = this._onMouseMove.bind(this);
      this._onMouseDown = this._onMouseDown.bind(this);
      this._onMouseUp = this._onMouseUp.bind(this);

      window.addEventListener("keydown", this._onKeyDown);
      window.addEventListener("keyup", this._onKeyUp);
      canvas.addEventListener("mousemove", this._onMouseMove);
      canvas.addEventListener("mousedown", this._onMouseDown);
      window.addEventListener("mouseup", this._onMouseUp);
    }

    _onKeyDown(e) {
      if (!this.keys[e.code]) {
        this.keysPressed[e.code] = true;
      }
      this.keys[e.code] = true;
      e.preventDefault();
    }

    _onKeyUp(e) {
      this.keys[e.code] = false;
      this.keysPressed[e.code] = false;
      e.preventDefault();
    }

    _onMouseMove(e) {
      const rect = this._canvas.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
    }

    _onMouseDown(e) {
      this.mousePressed = true;
      this.mouseJustPressed = true;
    }

    _onMouseUp(e) {
      this.mousePressed = false;
    }

    isDown(keyCode) {
      return !!this.keys[keyCode];
    }

    isPressed(keyCode) {
      return !!this.keysPressed[keyCode];
    }

    update() {
      this.keysPressed = {};
      this.mouseJustPressed = false;
    }

    destroy() {
      window.removeEventListener("keydown", this._onKeyDown);
      window.removeEventListener("keyup", this._onKeyUp);
      this._canvas.removeEventListener("mousemove", this._onMouseMove);
      this._canvas.removeEventListener("mousedown", this._onMouseDown);
      window.removeEventListener("mouseup", this._onMouseUp);
    }
  }

  class AssetLoader {
    constructor() {
      this.images = {};
      this.spriteSheets = {};
    }

    async loadImage(name, src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          this.images[name] = img;
          resolve(img);
        };
        img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
        img.src = src;
      });
    }

    /**
     * Загружает спрайтшит и нарезает его на кадры
     * @param {string} name - ключ
     * @param {string} src - путь к файлу
     * @param {number} frameWidth - ширина одного кадра
     * @param {number} frameHeight - высота кадра
     * @param {number} framesX - кол-во кадров по горизонтали (опционально)
     * @param {number} framesY - кол-во кадров по вертикали (опционально)
     */
    async loadSpriteSheet(
      name,
      src,
      frameWidth,
      frameHeight,
      framesX = null,
      framesY = null,
    ) {
      return this.loadImage(name, src).then((img) => {
        const sheetWidth = framesX !== null ? framesX * frameWidth : img.width;
        const sheetHeight =
          framesY !== null ? framesY * frameHeight : img.height;
        const cols = Math.floor(sheetWidth / frameWidth);
        const rows = Math.floor(sheetHeight / frameHeight);
        const frames = [];
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            frames.push({
              x: x * frameWidth,
              y: y * frameHeight,
              width: frameWidth,
              height: frameHeight,
            });
          }
        }
        this.spriteSheets[name] = {
          image: img,
          frameWidth,
          frameHeight,
          frames,
        };
        return this.spriteSheets[name];
      });
    }

    getImage(name) {
      return this.images[name] || null;
    }

    getSpriteSheet(name) {
      return this.spriteSheets[name] || null;
    }
  }
  class GameObject {
    constructor(x = 0, y = 0, width = 32, height = 32) {
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
      this.active = true;
      this.visible = true;
      this.z = 0; // слой (больше — ближе)
      this.scene = null; // будет присвоена при добавлении на сцену
      this._components = [];
    }

    // Вызывается каждый кадр логики
    update(dt) {
      // переопределяется в наследниках
    }

    // Вызывается каждый кадр отрисовки
    draw(ctx, camera) {
      // переопределяется в наследниках
    }

    collidesWith(other) {
      if (!other || !other.active) return false;
      return (
        this.x < other.x + other.width &&
        this.x + this.width > other.x &&
        this.y < other.y + other.height &&
        this.y + this.height > other.y
      );
    }

    // Расстояние до другого объекта (центры)
    distanceTo(other) {
      const cx1 = this.x + this.width / 2;
      const cy1 = this.y + this.height / 2;
      const cx2 = other.x + other.width / 2;
      const cy2 = other.y + other.height / 2;
      return Math.sqrt((cx2 - cx1) ** 2 + (cy2 - cy1) ** 2);
    }

    destroy() {
      this.active = false;
      if (this.scene) {
        this.scene.removeObject(this);
      }
    }
  }
  class Camera {
    constructor(width, height) {
      this.x = 0;
      this.y = 0;
      this.width = width;
      this.height = height;
      this.target = null; // объект, за которым следим
      this.lerpFactor = 0.1; // плавность следования (0 — мгновенно, 1 — не двигается)
      this.bounds = null; // { x, y, width, height } — границы камеры
    }

    update(dt) {
      if (this.target) {
        const targetX = this.target.x + this.target.width / 2 - this.width / 2;
        const targetY =
          this.target.y + this.target.height / 2 - this.height / 2;

        this.x += (targetX - this.x) * this.lerpFactor;
        this.y += (targetY - this.y) * this.lerpFactor;

        if (this.bounds) {
          this.x = clamp(
            this.x,
            this.bounds.x,
            this.bounds.x + this.bounds.width - this.width,
          );
          this.y = clamp(
            this.y,
            this.bounds.y,
            this.bounds.y + this.bounds.height - this.height,
          );
        }
      }
    }

    worldToScreen(worldX, worldY) {
      return {
        x: worldX - this.x,
        y: worldY - this.y,
      };
    }

    // Проверяет, виден ли прямоугольник (AABB) в камере
    isVisible(obj) {
      const left = obj.x;
      const right = obj.x + obj.width;
      const top = obj.y;
      const bottom = obj.y + obj.height;

      return (
        right > this.x &&
        left < this.x + this.width &&
        bottom > this.y &&
        top < this.y + this.height
      );
    }
  }
  class Scene {
    constructor(name) {
      this.name = name;
      this.objects = [];
      this.camera = new Camera(800, 600); // размеры будут переопределены в Game
      this.game = null;
    }

    // Добавляет объект на сцену
    addObject(obj) {
      obj.scene = this;
      this.objects.push(obj);
      // сортируем по z (убывание, чтобы дальние рисовались первыми)
      this.objects.sort((a, b) => a.z - b.z);
    }

    // Удаляет объект по ссылке
    removeObject(obj) {
      const index = this.objects.indexOf(obj);
      if (index !== -1) {
        this.objects.splice(index, 1);
      }
    }

    // Удаляет все объекты
    clear() {
      this.objects.length = 0;
    }

    init() {}

    // Обновление логики всех объектов (вызывается игровым циклом)
    update(dt) {
      // обновляем камеру, если она есть
      if (this.camera) {
        this.camera.update(dt);
      }

      // обновляем все активные объекты
      for (let i = this.objects.length - 1; i >= 0; i--) {
        const obj = this.objects[i];
        if (!obj.active) {
          this.objects.splice(i, 1);
          continue;
        }
        obj.update(dt);
      }
    }

    // Отрисовка сцены
    draw(ctx) {
      const cam = this.camera;
      if (!ctx || !cam) return;

      ctx.clearRect(0, 0, cam.width, cam.height);
      ctx.save();

      // рисуем только видимые объекты (оптимизация)
      for (let obj of this.objects) {
        if (!obj.visible) continue;
        if (cam.isVisible(obj)) {
          ctx.save();
          // смещаем систему координат на камеру
          ctx.translate(-cam.x, -cam.y);
          obj.draw(ctx, cam);
          ctx.restore();
        }
      }

      ctx.restore();
    }
  }

  class Game {
    constructor(canvasId, width = 800, height = 600) {
      this.canvas = document.getElementById(canvasId);
      if (!this.canvas) {
        throw new Error(`Canvas with id "${canvasId}" not found.`);
      }
      this.canvas.width = width;
      this.canvas.height = height;
      this.ctx = this.canvas.getContext("2d");
      this.ctx.imageSmoothingEnabled = false; // пиксельный стиль

      this.width = width;
      this.height = height;
      this.scenes = {};
      this.currentScene = null;

      this.input = new Input(this.canvas);
      this.assets = new AssetLoader();
      this.events = new EventBus();

      // Тайминг
      this._fixedDeltaTime = 1 / 60; // 60 обновлений в секунду
      this._accumulator = 0;
      this._lastTime = 0;
      this._running = false;
      this._rafId = null;

      // Ограничение FPS (0 = без ограничений, рисуем каждый кадр)
      this._targetFPS = 60;
      this._frameInterval = this._targetFPS > 0 ? 1000 / this._targetFPS : 0;
      this._lastFrameTime = 0;

      // Счетчики для отладки
      this.fps = 0;
      this._fpsFrames = 0;
      this._fpsTime = 0;
    }

    // Добавляет сцену
    addScene(scene) {
      scene.game = this;
      // Синхронизация размера камеры с холстом
      scene.camera.width = this.width;
      scene.camera.height = this.height;
      this.scenes[scene.name] = scene;
    }

    // Переключение на другую сцену
    setScene(name) {
      if (!this.scenes[name]) {
        throw new Error(`Scene "${name}" not found.`);
      }
      this.currentScene = this.scenes[name];
      this.currentScene.init();
    }

    // Запускает игровой цикл
    start() {
      if (this._running) return;
      this._running = true;
      this._lastTime = performance.now();
      this._lastFrameTime = this._lastTime;
      this._accumulator = 0;
      this._fpsTime = this._lastTime;
      this._fpsFrames = 0;
      this._loop(this._lastTime);
    }

    // Останавливает игру
    stop() {
      this._running = false;
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    _loop(now) {
      if (!this._running) return;

      this._rafId = requestAnimationFrame((t) => this._loop(t));

      // Считаем дельту реального времени
      let deltaTime = (now - this._lastTime) / 1000;
      this._lastTime = now;

      // Предотвращение больших скачков (например, если вкладка была неактивна)
      if (deltaTime > 0.25) deltaTime = 0.25;

      // Накапление времени для фиксированных шагов логики
      this._accumulator += deltaTime;

      // Обновление логики с фиксированным шагом
      while (this._accumulator >= this._fixedDeltaTime) {
        if (this.currentScene) {
          this.currentScene.update(this._fixedDeltaTime);
        }
        this.events.emit("fixedUpdate", this._fixedDeltaTime);
        this._accumulator -= this._fixedDeltaTime;
      }

      this.input.update();

      // Ограничение FPS для рендера
      if (this._targetFPS > 0) {
        const elapsedSinceLastFrame = now - this._lastFrameTime;
        if (elapsedSinceLastFrame < this._frameInterval) {
          return; // пропускаем рендер, ждём следующий кадр
        }
        this._lastFrameTime =
          now - (elapsedSinceLastFrame % this._frameInterval);
      }

      // Рендер
      if (this.currentScene) {
        this.currentScene.draw(this.ctx);
      }

      // Подсчёт FPS
      this._fpsFrames++;
      if (now - this._fpsTime >= 1000) {
        this.fps = this._fpsFrames;
        this._fpsFrames = 0;
        this._fpsTime = now;
      }
    }

    // Целевой FPS (0 — без ограничений)
    setTargetFPS(fps) {
      this._targetFPS = fps;
      this._frameInterval = fps > 0 ? 1000 / fps : 0;
    }

    // Размер холста и камер
    setSize(width, height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.width = width;
      this.height = height;
      for (let name in this.scenes) {
        this.scenes[name].camera.width = width;
        this.scenes[name].camera.height = height;
      }
    }

    // Уничтожает игру, очищает ресурсы
    destroy() {
      this.stop();
      this.input.destroy();
      this.scenes = {};
      this.currentScene = null;
    }
  }
  class SpriteRenderer {
    /**
     * Удобная обёртка для отрисовки спрайтов с анимацией
     * @param {GameObject} owner - объект, которому принадлежит рендерер
     * @param {Image} image - загруженное изображение
     * @param {number} frameWidth - ширина кадра
     * @param {number} frameHeight - высота кадра
     * @param {number} framesCount - общее количество кадров
     * @param {number} fps - кадров в секунду анимации
     */
    constructor(
      owner,
      image,
      frameWidth,
      frameHeight,
      framesCount = 1,
      fps = 10,
    ) {
      this.owner = owner;
      this.image = image;
      this.frameWidth = frameWidth;
      this.frameHeight = frameHeight;
      this.framesCount = framesCount;
      this.fps = fps;
      this.currentFrame = 0;
      this.elapsed = 0;
      this.loop = true;
      this.playing = true;
      this.scaleX = 1;
      this.scaleY = 1;
      this.flipX = false;
      this.offsetX = 0;
      this.offsetY = 0;
    }

    update(dt) {
      if (!this.playing || this.framesCount <= 1) return;
      this.elapsed += dt;
      const frameDuration = 1 / this.fps;
      if (this.elapsed >= frameDuration) {
        this.elapsed -= frameDuration;
        this.currentFrame++;
        if (this.currentFrame >= this.framesCount) {
          if (this.loop) {
            this.currentFrame = 0;
          } else {
            this.currentFrame = this.framesCount - 1;
            this.playing = false;
          }
        }
      }
    }

    draw(ctx, camera) {
      if (!this.image) return;
      const cols = Math.floor(this.image.width / this.frameWidth);
      const row = Math.floor(this.currentFrame / cols);
      const col = this.currentFrame % cols;
      const sx = col * this.frameWidth;
      const sy = row * this.frameHeight;

      const screen = camera
        ? camera.worldToScreen(this.owner.x, this.owner.y)
        : { x: this.owner.x, y: this.owner.y };

      ctx.save();
      if (this.flipX) {
        ctx.translate(screen.x + this.owner.width, screen.y);
        ctx.scale(-1, 1);
        ctx.drawImage(
          this.image,
          sx,
          sy,
          this.frameWidth,
          this.frameHeight,
          this.offsetX,
          this.offsetY,
          this.owner.width * this.scaleX,
          this.owner.height * this.scaleY,
        );
      } else {
        ctx.drawImage(
          this.image,
          sx,
          sy,
          this.frameWidth,
          this.frameHeight,
          screen.x + this.offsetX,
          screen.y + this.offsetY,
          this.owner.width * this.scaleX,
          this.owner.height * this.scaleY,
        );
      }
      ctx.restore();
    }

    play() {
      this.playing = true;
      this.currentFrame = 0;
      this.elapsed = 0;
    }
    stop() {
      this.playing = false;
    }
    reset() {
      this.currentFrame = 0;
      this.elapsed = 0;
      this.playing = true;
    }
  }
  const MojEngine = {
    Game,
    Scene,
    GameObject,
    Camera,
    Input,
    AssetLoader,
    EventBus,
    SpriteRenderer,
    version: "1.0.0",
  };

  // Экспорт для модульных систем (если используется сборщик)
  if (typeof module !== "undefined" && module.exports) {
    module.exports = MojEngine;
  } else {
    global.MojEngine = MojEngine;
  }
})(this);
