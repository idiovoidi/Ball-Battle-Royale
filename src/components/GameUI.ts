import * as BABYLON from 'babylonjs';
import * as GUI from 'babylonjs-gui';

export interface HUDState {
    time?: number;
    score?: number;
    aliveCount?: number;
    health?: number;
}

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

        // Top Left: Alive Count & Health
        const topLeftPanel = new GUI.StackPanel();
        topLeftPanel.isVertical = false;
        topLeftPanel.horizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        hudPanel.addControl(topLeftPanel, 0, 0);

        const aliveText = new GUI.TextBlock();
        aliveText.text = "Alive: --";
        aliveText.color = "white";
        aliveText.fontSize = 24;
        aliveText.width = "150px";
        aliveText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        aliveText.paddingLeft = "20px";
        topLeftPanel.addControl(aliveText);
        this.hudElements['alive'] = aliveText;

        const healthText = new GUI.TextBlock();
        healthText.text = "HP: --";
        healthText.color = "green";
        healthText.fontSize = 24;
        healthText.width = "150px";
        healthText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        topLeftPanel.addControl(healthText);
        this.hudElements['health'] = healthText;

        // Top Right: Time & Score
        const topRightPanel = new GUI.StackPanel();
        topRightPanel.isVertical = false;
        topRightPanel.horizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_RIGHT;
        hudPanel.addControl(topRightPanel, 0, 1);

        const scoreText = new GUI.TextBlock();
        scoreText.text = "Score: 0";
        scoreText.color = "gold";
        scoreText.fontSize = 24;
        scoreText.width = "150px";
        scoreText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_RIGHT;
        topRightPanel.addControl(scoreText);
        this.hudElements['score'] = scoreText;

        const timeText = new GUI.TextBlock();
        timeText.text = "Time: 00:00";
        timeText.color = "white";
        timeText.fontSize = 24;
        timeText.width = "150px";
        timeText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_RIGHT;
        timeText.paddingRight = "20px";
        topRightPanel.addControl(timeText);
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

        const finalScoreText = new GUI.TextBlock();
        finalScoreText.text = "Score: 0";
        finalScoreText.color = "gold";
        finalScoreText.fontSize = 32;
        finalScoreText.height = "60px";
        panel.addControl(finalScoreText);
        this.hudElements['finalScore'] = finalScoreText;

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

    updateHUD(state: HUDState) {
        if (state.aliveCount !== undefined && this.hudElements['alive']) {
            this.hudElements['alive'].text = `Alive: ${state.aliveCount}`;
        }
        if (state.time !== undefined && this.hudElements['time']) {
            const minutes = Math.floor(state.time / 60);
            const seconds = state.time % 60;
            this.hudElements['time'].text = `Time: ${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }
        if (state.score !== undefined && this.hudElements['score']) {
            this.hudElements['score'].text = `Score: ${state.score}`;
        }
        if (state.health !== undefined && this.hudElements['health']) {
            this.hudElements['health'].text = `HP: ${Math.ceil(state.health)}`;
            this.hudElements['health'].color = state.health < 30 ? "red" : "green";
        }
    }

    showGameOver(isVictory: boolean, score: number) {
        this.hudElements['result'].text = isVictory ? "VICTORY!" : "DEFEAT!";
        this.hudElements['result'].color = isVictory ? "gold" : "red";

        if (this.hudElements['finalScore']) {
            this.hudElements['finalScore'].text = `Final Score: ${score}`;
        }

        this.showScreen('gameOver');
    }
}
