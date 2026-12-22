import "./styles/game.css";
import "./styles/phone.css";
import { Game } from "./app/Game";
import { GameConfig, validateConfig } from "./config/GameConfig";
import { FatalError } from "./errors/GameErrors";

function boot(): void {
  validateConfig(GameConfig);
  const canvas = document.getElementById("renderCanvas");
  if (!(canvas instanceof HTMLCanvasElement))
    throw new FatalError("Missing #renderCanvas element");
  new Game(canvas);
}

try {
  boot();
} catch (error) {
  console.error(error);
  const message = document.createElement("div");
  message.className = "boot-error";
  message.textContent = `Failed to start: ${error instanceof Error ? error.message : String(error)}`;
  document.body.appendChild(message);
}
