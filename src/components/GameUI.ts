import * as BABYLON from 'babylonjs';
import * as GUI from 'babylonjs-gui';

export class GameUI {
    scene: BABYLON.Scene;
    advancedTexture: GUI.AdvancedDynamicTexture;
    screens: { [key: string]: GUI.Container };
    hudElements: { [key: string]: GUI.TextBlock };
    onStartGame?: () => void;
    onRestartGame?: () => void;

    constructor(scene: BABYLON.Scene) {
        this.scene = scene;
        this.advancedTexture = GUI.AdvancedDynamicTexture.CreateFullscreenUI("UI");
        this.screens = {};
        this.hudElements = {};

        this.createMainMenu();
        this.createHUD();
        this.createGameOverScreen();

        // Start with main menu
        this.showScreen('mainMenu');
    }

    createMainMenu() {
        const panel = new GUI.StackPanel();
        panel.width = "400px";
        panel.isVertical = true;
        panel.horizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_CENTER;
        panel.verticalAlignment = GUI.Control.VERTICAL_ALIGNMENT_CENTER;

        const title = new GUI.TextBlock();
        title.text = "BALL BATTLE ROYALE";
        title.color = "white";
        title.fontSize = 48;
        title.height = "100px";
        panel.addControl(title);

        const startBtn = GUI.Button.CreateSimpleButton("startBtn", "START GAME");
        startBtn.width = "200px";
        startBtn.height = "60px";
        startBtn.color = "white";
        startBtn.cornerRadius = 20;
        startBtn.background = "green";
        startBtn.onPointerUpObservable.add(() => {
            if (this.onStartGame) this.onStartGame();
        });
        panel.addControl(startBtn);

        this.screens['mainMenu'] = panel;
        this.advancedTexture.addControl(panel);
        panel.isVisible = false;
    }

    createHUD() {
        const hudPanel = new GUI.Grid();
        hudPanel.width = "100%";
        hudPanel.height = "100%";
        hudPanel.addColumnDefinition(0.5);
        hudPanel.addColumnDefinition(0.5);
        hudPanel.addRowDefinition(0.1);
        hudPanel.addRowDefinition(0.9);

        const aliveText = new GUI.TextBlock();
        aliveText.text = "Alive: --";
        aliveText.color = "white";
        aliveText.fontSize = 24;
        aliveText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        aliveText.paddingLeft = "20px";
        hudPanel.addControl(aliveText, 0, 0);
        this.hudElements['alive'] = aliveText;

        const timeText = new GUI.TextBlock();
        timeText.text = "Time: 00:00";
        timeText.color = "white";
        timeText.fontSize = 24;
        timeText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_RIGHT;
        timeText.paddingRight = "20px";
        hudPanel.addControl(timeText, 0, 1);
        this.hudElements['time'] = timeText;

        this.screens['hud'] = hudPanel;
        this.advancedTexture.addControl(hudPanel);
        hudPanel.isVisible = false;
    }

    createGameOverScreen() {
        const panel = new GUI.StackPanel();
        panel.width = "400px";
        panel.isVertical = true;
        panel.horizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_CENTER;
        panel.verticalAlignment = GUI.Control.VERTICAL_ALIGNMENT_CENTER;

        const resultText = new GUI.TextBlock();
        resultText.text = "GAME OVER";
        resultText.color = "white";
        resultText.fontSize = 48;
        resultText.height = "100px";
        panel.addControl(resultText);
        this.hudElements['result'] = resultText;

        const restartBtn = GUI.Button.CreateSimpleButton("restartBtn", "PLAY AGAIN");
        restartBtn.width = "200px";
        restartBtn.height = "60px";
        restartBtn.color = "white";
        restartBtn.cornerRadius = 20;
        restartBtn.background = "orange";
        restartBtn.onPointerUpObservable.add(() => {
            if (this.onRestartGame) this.onRestartGame();
        });
        panel.addControl(restartBtn);

        this.screens['gameOver'] = panel;
        this.advancedTexture.addControl(panel);
        panel.isVisible = false;
    }

    showScreen(screenName: string) {
        Object.values(this.screens).forEach(s => s.isVisible = false);
        if (this.screens[screenName]) {
            this.screens[screenName].isVisible = true;
        }
    }

    updateHUD(aliveCount: number, timeElapsed: number) {
        if (this.hudElements['alive']) {
            this.hudElements['alive'].text = `Alive: ${aliveCount}`;
        }
        if (this.hudElements['time']) {
            const minutes = Math.floor(timeElapsed / 60000);
            const seconds = Math.floor((timeElapsed % 60000) / 1000);
            this.hudElements['time'].text = `Time: ${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }
    }

    showGameOver(isVictory: boolean) {
        this.hudElements['result'].text = isVictory ? "VICTORY!" : "DEFEAT!";
        this.hudElements['result'].color = isVictory ? "gold" : "red";
        this.showScreen('gameOver');
    }
}
