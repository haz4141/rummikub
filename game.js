// ===== Rummikub AI Game =====
// Configuration
const MODEL_NAME = "meta-llama/llama-3.2-3b-instruct:free";
const API_URL = "https://openrouter.ai/api/v1/chat/completions";

// Game State
class RummikubGame {
    constructor() {
        this.apiKey = localStorage.getItem('rummikub_api_key') || '';
        this.difficulty = localStorage.getItem('rummikub_difficulty') || 'medium';
        this.settings = {
            sound: localStorage.getItem('rummikub_sound') !== 'false',
            animations: localStorage.getItem('rummikub_animations') !== 'false'
        };
        this.stats = JSON.parse(localStorage.getItem('rummikub_stats') || '{"played":0,"won":0,"bestScore":0}');

        this.pool = [];
        this.playerRack = [];
        this.aiRack = [];
        this.board = [];
        this.stagingTiles = [];
        this.turnHistory = [];
        this.currentTurn = 1;
        this.isPlayerTurn = true;
        this.hasInitialMeld = false;
        this.aiHasInitialMeld = false;
        this.gameTimer = 0;
        this.timerInterval = null;
        this.selectedTile = null;
        this.gameActive = false;

        this.initializeDOM();
        this.setupEventListeners();
        this.checkApiKey();
    }

    // ===== DOM References =====
    initializeDOM() {
        // Modals
        this.apiModal = document.getElementById('apiModal');
        this.newGameModal = document.getElementById('newGameModal');
        this.rulesModal = document.getElementById('rulesModal');
        this.settingsModal = document.getElementById('settingsModal');
        this.gameOverModal = document.getElementById('gameOverModal');

        // API Modal
        this.apiKeyInput = document.getElementById('apiKeyInput');
        this.saveApiKeyBtn = document.getElementById('saveApiKey');
        this.apiError = document.getElementById('apiError');
        this.toggleApiVisibility = document.getElementById('toggleApiVisibility');

        // Game Container
        this.gameContainer = document.getElementById('gameContainer');

        // Header
        this.currentTurnEl = document.getElementById('currentTurn');
        this.gameTimerEl = document.getElementById('gameTimer');
        this.poolCountEl = document.getElementById('poolCount');

        // Opponent
        this.difficultyBadge = document.getElementById('difficultyBadge');
        this.opponentTileCount = document.getElementById('opponentTileCount');
        this.opponentRack = document.getElementById('opponentRack');
        this.aiThinking = document.getElementById('aiThinking');

        // Board
        this.gameBoard = document.getElementById('gameBoard');
        this.boardEmpty = document.getElementById('boardEmpty');
        this.validateBtn = document.getElementById('validateBtn');
        this.undoBtn = document.getElementById('undoBtn');
        this.drawBtn = document.getElementById('drawBtn');

        // Player
        this.playerTileCount = document.getElementById('playerTileCount');
        this.playerScore = document.getElementById('playerScore');
        this.playerRackEl = document.getElementById('playerRack');
        this.scrollLeft = document.getElementById('scrollLeft');
        this.scrollRight = document.getElementById('scrollRight');

        // Staging
        this.stagingArea = document.getElementById('stagingArea');
        this.stagingTilesEl = document.getElementById('stagingTiles');
        this.clearStagingBtn = document.getElementById('clearStaging');
        this.addSetBtn = document.getElementById('addSetBtn');

        // Toast
        this.toastContainer = document.getElementById('toastContainer');
    }

    // ===== Event Listeners =====
    setupEventListeners() {
        // API Modal
        this.saveApiKeyBtn.addEventListener('click', () => this.saveApiKey());
        this.apiKeyInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.saveApiKey();
        });
        this.toggleApiVisibility.addEventListener('click', () => {
            const type = this.apiKeyInput.type === 'password' ? 'text' : 'password';
            this.apiKeyInput.type = type;
        });

        // Header buttons
        document.getElementById('newGameBtn').addEventListener('click', () => this.showModal('newGameModal'));
        document.getElementById('helpBtn').addEventListener('click', () => this.showModal('rulesModal'));
        document.getElementById('settingsBtn').addEventListener('click', () => this.openSettings());

        // Close modals
        document.querySelectorAll('.close-modal').forEach(btn => {
            btn.addEventListener('click', () => this.hideModal(btn.dataset.modal));
        });

        // Difficulty selection
        document.querySelectorAll('.diff-card').forEach(card => {
            card.addEventListener('click', () => {
                document.querySelectorAll('.diff-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                this.difficulty = card.dataset.difficulty;
            });
        });

        // Start new game
        document.getElementById('startNewGame').addEventListener('click', () => this.startNewGame());

        // Board actions
        this.validateBtn.addEventListener('click', () => this.validateAndEndTurn());
        this.undoBtn.addEventListener('click', () => this.undoMove());
        this.drawBtn.addEventListener('click', () => this.drawTile());

        // Player rack scroll
        this.scrollLeft.addEventListener('click', () => {
            this.playerRackEl.scrollBy({ left: -200, behavior: 'smooth' });
        });
        this.scrollRight.addEventListener('click', () => {
            this.playerRackEl.scrollBy({ left: 200, behavior: 'smooth' });
        });

        // Sort buttons
        document.getElementById('sortColorBtn').addEventListener('click', () => this.sortRack('color'));
        document.getElementById('sortNumberBtn').addEventListener('click', () => this.sortRack('number'));
        document.getElementById('hintBtn').addEventListener('click', () => this.showHint());

        // Staging area
        this.clearStagingBtn.addEventListener('click', () => this.clearStaging());
        this.addSetBtn.addEventListener('click', () => this.addSetToBoard());

        // Settings
        document.getElementById('soundToggle').addEventListener('change', (e) => {
            this.settings.sound = e.target.checked;
            localStorage.setItem('rummikub_sound', e.target.checked);
        });
        document.getElementById('animToggle').addEventListener('change', (e) => {
            this.settings.animations = e.target.checked;
            localStorage.setItem('rummikub_animations', e.target.checked);
        });
        document.getElementById('changeApiKey').addEventListener('click', () => {
            this.hideModal('settingsModal');
            this.showModal('apiModal');
        });

        // Game over
        document.getElementById('playAgainBtn').addEventListener('click', () => {
            this.hideModal('gameOverModal');
            this.startNewGame();
        });
        document.getElementById('changeDiffBtn').addEventListener('click', () => {
            this.hideModal('gameOverModal');
            this.showModal('newGameModal');
        });

        // Staging area drop zone
        this.stagingTilesEl.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.stagingTilesEl.classList.add('drag-over');
        });
        this.stagingTilesEl.addEventListener('dragleave', () => {
            this.stagingTilesEl.classList.remove('drag-over');
        });
        this.stagingTilesEl.addEventListener('drop', (e) => {
            e.preventDefault();
            this.stagingTilesEl.classList.remove('drag-over');
            this.handleStagingDrop(e);
        });

        // Board drop zone
        this.gameBoard.addEventListener('dragover', (e) => {
            e.preventDefault();
        });
        this.gameBoard.addEventListener('drop', (e) => {
            e.preventDefault();
            this.handleBoardDrop(e);
        });
    }

    // ===== API Key Management =====
    checkApiKey() {
        if (this.apiKey) {
            this.apiKeyInput.value = this.apiKey;
            document.getElementById('currentApiKey').value = '••••••••' + this.apiKey.slice(-8);
            this.hideModal('apiModal');
            this.gameContainer.classList.remove('hidden');
            this.showModal('newGameModal');
        }
    }

    async saveApiKey() {
        const key = this.apiKeyInput.value.trim();
        if (!key) {
            this.apiError.textContent = 'Please enter an API key';
            return;
        }

        // Test the API key
        this.saveApiKeyBtn.disabled = true;
        this.saveApiKeyBtn.innerHTML = '<span class="btn-text">Validating...</span>';

        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${key}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': window.location.origin,
                    'X-Title': 'Rummikub AI Game'
                },
                body: JSON.stringify({
                    model: MODEL_NAME,
                    messages: [{ role: 'user', content: 'Hi' }],
                    max_tokens: 5
                })
            });

            if (response.ok) {
                this.apiKey = key;
                localStorage.setItem('rummikub_api_key', key);
                document.getElementById('currentApiKey').value = '••••••••' + key.slice(-8);
                this.hideModal('apiModal');
                this.gameContainer.classList.remove('hidden');
                this.showModal('newGameModal');
                this.showToast('API key saved successfully!', 'success');
            } else {
                const data = await response.json();
                throw new Error(data.error?.message || 'Invalid API key');
            }
        } catch (error) {
            this.apiError.textContent = error.message || 'Failed to validate API key';
        }

        this.saveApiKeyBtn.disabled = false;
        this.saveApiKeyBtn.innerHTML = '<span class="btn-text">Start Playing</span> →';
    }

    // ===== Modal Management =====
    showModal(modalId) {
        document.getElementById(modalId).classList.add('active');
    }

    hideModal(modalId) {
        document.getElementById(modalId).classList.remove('active');
    }

    // ===== Game Initialization =====
    startNewGame() {
        this.hideModal('newGameModal');
        localStorage.setItem('rummikub_difficulty', this.difficulty);

        // Reset game state
        this.pool = this.createTilePool();
        this.shufflePool();
        this.playerRack = [];
        this.aiRack = [];
        this.board = [];
        this.stagingTiles = [];
        this.turnHistory = [];
        this.currentTurn = 1;
        this.isPlayerTurn = true;
        this.hasInitialMeld = false;
        this.aiHasInitialMeld = false;
        this.gameTimer = 0;
        this.selectedTile = null;
        this.gameActive = true;

        // Deal tiles
        for (let i = 0; i < 14; i++) {
            this.playerRack.push(this.drawFromPool());
            this.aiRack.push(this.drawFromPool());
        }

        // Update UI
        this.updateDifficultyDisplay();
        this.renderPlayerRack();
        this.renderOpponentRack();
        this.renderBoard();
        this.updatePoolCount();
        this.updateTileCounts();
        this.updateScore();
        this.clearStaging();

        // Start timer
        if (this.timerInterval) clearInterval(this.timerInterval);
        this.timerInterval = setInterval(() => {
            this.gameTimer++;
            this.gameTimerEl.textContent = this.formatTime(this.gameTimer);
        }, 1000);

        this.showToast('Game started! Form sets of at least 30 points to begin.', 'info');
    }

    createTilePool() {
        const tiles = [];
        const colors = ['red', 'blue', 'orange', 'black'];
        let id = 0;

        // 2 sets of each color, numbers 1-13
        for (let set = 0; set < 2; set++) {
            for (const color of colors) {
                for (let num = 1; num <= 13; num++) {
                    tiles.push({ id: id++, number: num, color, isJoker: false });
                }
            }
        }

        // 2 jokers
        tiles.push({ id: id++, number: 0, color: 'joker', isJoker: true });
        tiles.push({ id: id++, number: 0, color: 'joker', isJoker: true });

        return tiles;
    }

    shufflePool() {
        for (let i = this.pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.pool[i], this.pool[j]] = [this.pool[j], this.pool[i]];
        }
    }

    drawFromPool() {
        return this.pool.pop();
    }

    // ===== Rendering =====
    renderPlayerRack() {
        this.playerRackEl.innerHTML = '';
        this.playerRack.forEach((tile, index) => {
            const tileEl = this.createTileElement(tile, 'player', index);
            this.playerRackEl.appendChild(tileEl);
        });
    }

    renderOpponentRack() {
        this.opponentRack.innerHTML = '';
        for (let i = 0; i < this.aiRack.length; i++) {
            const backEl = document.createElement('div');
            backEl.className = 'tile-back';
            this.opponentRack.appendChild(backEl);
        }
    }

    createTileElement(tile, source, index) {
        const el = document.createElement('div');
        el.className = `tile ${tile.color}`;
        el.draggable = true;
        el.dataset.id = tile.id;
        el.dataset.source = source;
        el.dataset.index = index;

        if (tile.isJoker) {
            el.innerHTML = '🃏';
        } else {
            el.textContent = tile.number;
        }

        // Drag events
        el.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', JSON.stringify({
                id: tile.id,
                source,
                index
            }));
            el.classList.add('dragging');
        });

        el.addEventListener('dragend', () => {
            el.classList.remove('dragging');
        });

        // Click to select
        el.addEventListener('click', () => {
            if (this.selectedTile && this.selectedTile.id === tile.id) {
                el.classList.remove('selected');
                this.selectedTile = null;
            } else {
                document.querySelectorAll('.tile.selected').forEach(t => t.classList.remove('selected'));
                el.classList.add('selected');
                this.selectedTile = { ...tile, source, index };
            }
        });

        return el;
    }

    renderBoard() {
        // Clear board except empty state
        const children = Array.from(this.gameBoard.children);
        children.forEach(child => {
            if (child.id !== 'boardEmpty') {
                this.gameBoard.removeChild(child);
            }
        });

        if (this.board.length === 0) {
            this.boardEmpty.classList.remove('hidden');
        } else {
            this.boardEmpty.classList.add('hidden');

            this.board.forEach((set, setIndex) => {
                const setEl = document.createElement('div');
                setEl.className = 'board-set';
                setEl.dataset.setIndex = setIndex;

                const isValid = this.isValidSet(set);
                setEl.classList.add(isValid ? 'valid' : 'invalid');

                set.forEach((tile, tileIndex) => {
                    const tileEl = this.createTileElement(tile, 'board', tileIndex);
                    tileEl.dataset.setIndex = setIndex;
                    setEl.appendChild(tileEl);
                });

                this.gameBoard.appendChild(setEl);
            });
        }

        this.updateValidateButton();
    }

    renderStagingArea() {
        this.stagingTilesEl.innerHTML = '';

        if (this.stagingTiles.length === 0) {
            this.stagingTilesEl.innerHTML = '<div class="placeholder">Drag tiles here to form a set</div>';
            this.stagingArea.classList.remove('active');
            this.addSetBtn.disabled = true;
        } else {
            this.stagingArea.classList.add('active');
            this.stagingTiles.forEach((tile, index) => {
                const tileEl = this.createTileElement(tile, 'staging', index);
                this.stagingTilesEl.appendChild(tileEl);
            });

            const isValid = this.isValidSet(this.stagingTiles);
            this.addSetBtn.disabled = !isValid;
        }
    }

    // ===== Drag and Drop Handlers =====
    handleStagingDrop(e) {
        const data = JSON.parse(e.dataTransfer.getData('text/plain'));

        if (data.source === 'player') {
            const tile = this.playerRack.splice(data.index, 1)[0];
            this.stagingTiles.push(tile);
            this.saveTurnState();
            this.renderPlayerRack();
            this.renderStagingArea();
            this.updateTileCounts();
        } else if (data.source === 'board') {
            // Remove from board set
            const set = this.board[data.setIndex];
            const tile = set.splice(data.index, 1)[0];
            if (set.length === 0) {
                this.board.splice(data.setIndex, 1);
            }
            this.stagingTiles.push(tile);
            this.saveTurnState();
            this.renderBoard();
            this.renderStagingArea();
        }
    }

    handleBoardDrop(e) {
        const data = JSON.parse(e.dataTransfer.getData('text/plain'));

        if (this.stagingTiles.length > 0 && this.isValidSet(this.stagingTiles)) {
            // Add staging tiles as new set
            this.board.push([...this.stagingTiles]);
            this.stagingTiles = [];
            this.saveTurnState();
            this.renderBoard();
            this.renderStagingArea();
        }
    }

    // ===== Staging Area Actions =====
    clearStaging() {
        // Return tiles to player rack
        this.playerRack.push(...this.stagingTiles);
        this.stagingTiles = [];
        this.renderPlayerRack();
        this.renderStagingArea();
        this.updateTileCounts();
    }

    addSetToBoard() {
        if (!this.isValidSet(this.stagingTiles)) {
            this.showToast('Invalid set! Check your tiles.', 'error');
            return;
        }

        // Check initial meld requirement
        if (!this.hasInitialMeld) {
            const setPoints = this.calculateSetPoints(this.stagingTiles);
            const totalPoints = this.board.reduce((sum, set) => sum + this.calculateSetPoints(set), 0) + setPoints;

            if (totalPoints < 30) {
                this.showToast(`Need 30 points for initial meld. Current: ${totalPoints}`, 'warning');
            }
        }

        this.board.push([...this.stagingTiles]);
        this.stagingTiles = [];
        this.saveTurnState();
        this.renderBoard();
        this.renderStagingArea();
        this.playSound('place');
    }

    // ===== Set Validation =====
    isValidSet(tiles) {
        if (tiles.length < 3) return false;

        // Check for group (same number, different colors)
        if (this.isValidGroup(tiles)) return true;

        // Check for run (consecutive numbers, same color)
        if (this.isValidRun(tiles)) return true;

        return false;
    }

    isValidGroup(tiles) {
        const nonJokers = tiles.filter(t => !t.isJoker);
        if (nonJokers.length === 0) return tiles.length >= 3 && tiles.length <= 4;

        const number = nonJokers[0].number;
        const colors = new Set();

        for (const tile of nonJokers) {
            if (tile.number !== number) return false;
            if (colors.has(tile.color)) return false;
            colors.add(tile.color);
        }

        const totalTiles = nonJokers.length + tiles.filter(t => t.isJoker).length;
        return totalTiles >= 3 && totalTiles <= 4;
    }

    isValidRun(tiles) {
        const nonJokers = tiles.filter(t => !t.isJoker);
        if (nonJokers.length === 0) return tiles.length >= 3;

        const color = nonJokers[0].color;
        for (const tile of nonJokers) {
            if (tile.color !== color) return false;
        }

        // Sort by number
        const sorted = [...tiles].sort((a, b) => {
            if (a.isJoker) return 1;
            if (b.isJoker) return -1;
            return a.number - b.number;
        });

        // Check consecutive
        const jokerCount = tiles.filter(t => t.isJoker).length;
        let jokersUsed = 0;
        let expectedNum = nonJokers[0].number;

        for (const tile of sorted) {
            if (tile.isJoker) continue;

            const gap = tile.number - expectedNum;
            if (gap === 0) {
                expectedNum++;
            } else if (gap <= jokerCount - jokersUsed + 1) {
                jokersUsed += gap - 1;
                expectedNum = tile.number + 1;
            } else {
                return false;
            }
        }

        return true;
    }

    calculateSetPoints(tiles) {
        return tiles.reduce((sum, tile) => {
            if (tile.isJoker) {
                // Joker value depends on context - simplified to 0 for initial meld
                return sum;
            }
            return sum + tile.number;
        }, 0);
    }

    // ===== Turn Management =====
    saveTurnState() {
        this.turnHistory.push({
            playerRack: [...this.playerRack.map(t => ({ ...t }))],
            board: this.board.map(set => set.map(t => ({ ...t }))),
            stagingTiles: [...this.stagingTiles.map(t => ({ ...t }))]
        });
        this.undoBtn.disabled = false;
    }

    undoMove() {
        if (this.turnHistory.length === 0) return;

        const state = this.turnHistory.pop();
        this.playerRack = state.playerRack;
        this.board = state.board;
        this.stagingTiles = state.stagingTiles;

        this.renderPlayerRack();
        this.renderBoard();
        this.renderStagingArea();
        this.updateTileCounts();

        if (this.turnHistory.length === 0) {
            this.undoBtn.disabled = true;
        }

        this.playSound('undo');
    }

    drawTile() {
        if (this.pool.length === 0) {
            this.showToast('No more tiles in the pool!', 'warning');
            return;
        }

        // Return any staged tiles first
        if (this.stagingTiles.length > 0) {
            this.clearStaging();
        }

        // Undo any board changes this turn
        if (this.turnHistory.length > 0) {
            const firstState = this.turnHistory[0];
            this.playerRack = firstState.playerRack;
            this.board = firstState.board;
            this.turnHistory = [];
        }

        const tile = this.drawFromPool();
        this.playerRack.push(tile);
        this.renderPlayerRack();
        this.updatePoolCount();
        this.updateTileCounts();
        this.playSound('draw');

        this.showToast('Drew a tile. AI\'s turn!', 'info');
        this.endPlayerTurn();
    }

    validateAndEndTurn() {
        // Check all sets on board are valid
        for (const set of this.board) {
            if (!this.isValidSet(set)) {
                this.showToast('Invalid sets on board! Fix before ending turn.', 'error');
                return;
            }
        }

        // Check initial meld
        if (!this.hasInitialMeld) {
            const totalPoints = this.board.reduce((sum, set) => sum + this.calculateSetPoints(set), 0);
            if (totalPoints < 30) {
                this.showToast(`Initial meld requires 30 points. You have ${totalPoints}.`, 'error');
                return;
            }
            this.hasInitialMeld = true;
            this.showToast('Initial meld complete! You can now manipulate the board.', 'success');
        }

        this.turnHistory = [];
        this.undoBtn.disabled = true;
        this.playSound('validate');

        // Check for win
        if (this.playerRack.length === 0) {
            this.gameWon(true);
            return;
        }

        this.showToast('Turn validated! AI is thinking...', 'info');
        this.endPlayerTurn();
    }

    endPlayerTurn() {
        this.isPlayerTurn = false;
        this.currentTurn++;
        this.currentTurnEl.textContent = this.currentTurn;
        this.setPlayerInteraction(false);

        setTimeout(() => {
            this.aiTurn();
        }, 1000);
    }

    setPlayerInteraction(enabled) {
        this.validateBtn.disabled = !enabled;
        this.drawBtn.disabled = !enabled;
        document.querySelectorAll('.player-rack .tile').forEach(tile => {
            tile.draggable = enabled;
        });
    }

    updateValidateButton() {
        const hasChanges = this.turnHistory.length > 0;
        const allValid = this.board.every(set => this.isValidSet(set));
        this.validateBtn.disabled = !this.isPlayerTurn || !hasChanges || !allValid;
    }

    // ===== AI Turn =====
    async aiTurn() {
        this.aiThinking.classList.add('active');

        try {
            // AI strategy based on difficulty
            const move = await this.calculateAiMove();

            if (move.type === 'play') {
                // AI plays tiles
                for (const set of move.sets) {
                    this.board.push(set);
                    // Remove played tiles from AI rack
                    for (const tile of set) {
                        const index = this.aiRack.findIndex(t => t.id === tile.id);
                        if (index !== -1) this.aiRack.splice(index, 1);
                    }
                }

                if (!this.aiHasInitialMeld) {
                    const points = move.sets.reduce((sum, set) => sum + this.calculateSetPoints(set), 0);
                    if (points >= 30) {
                        this.aiHasInitialMeld = true;
                    }
                }

                this.renderBoard();
                this.renderOpponentRack();
                this.updateTileCounts();
                this.showToast(`AI played ${move.sets.length} set(s)!`, 'info');
                this.playSound('place');
            } else {
                // AI draws a tile
                if (this.pool.length > 0) {
                    this.aiRack.push(this.drawFromPool());
                    this.renderOpponentRack();
                    this.updatePoolCount();
                    this.updateTileCounts();
                    this.showToast('AI drew a tile.', 'info');
                    this.playSound('draw');
                }
            }

            // Check if AI won
            if (this.aiRack.length === 0) {
                this.gameWon(false);
                return;
            }

        } catch (error) {
            console.error('AI error:', error);
            // Fallback: AI draws a tile
            if (this.pool.length > 0) {
                this.aiRack.push(this.drawFromPool());
                this.renderOpponentRack();
                this.updatePoolCount();
                this.updateTileCounts();
            }
        }

        this.aiThinking.classList.remove('active');
        this.isPlayerTurn = true;
        this.setPlayerInteraction(true);
        this.showToast('Your turn!', 'success');
    }

    async calculateAiMove() {
        // Find possible sets from AI's rack
        const possibleSets = this.findPossibleSets(this.aiRack);

        if (possibleSets.length === 0) {
            return { type: 'draw' };
        }

        // Check initial meld requirement
        if (!this.aiHasInitialMeld) {
            const validInitialSets = this.findInitialMeldSets(possibleSets);
            if (validInitialSets.length === 0) {
                return { type: 'draw' };
            }

            // Choose based on difficulty
            const setsToPlay = this.selectSetsBasedOnDifficulty(validInitialSets);
            return { type: 'play', sets: setsToPlay };
        }

        // Already has initial meld - play strategically
        const setsToPlay = this.selectSetsBasedOnDifficulty(possibleSets);

        // Use AI API for harder difficulties to decide strategy
        if (this.difficulty === 'hard' && setsToPlay.length > 0) {
            try {
                const aiDecision = await this.consultAI(setsToPlay);
                if (aiDecision && aiDecision.shouldPlay) {
                    return { type: 'play', sets: aiDecision.sets || setsToPlay };
                }
            } catch (e) {
                // Fallback to basic strategy
            }
        }

        if (setsToPlay.length > 0) {
            return { type: 'play', sets: setsToPlay };
        }

        return { type: 'draw' };
    }

    findPossibleSets(rack) {
        const sets = [];
        const n = rack.length;

        // Try all combinations of 3+ tiles
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                for (let k = j + 1; k < n; k++) {
                    const combo = [rack[i], rack[j], rack[k]];
                    if (this.isValidSet(combo)) {
                        sets.push(combo);
                    }

                    // Try 4-tile combos
                    for (let l = k + 1; l < n; l++) {
                        const combo4 = [rack[i], rack[j], rack[k], rack[l]];
                        if (this.isValidSet(combo4)) {
                            sets.push(combo4);
                        }
                    }
                }
            }
        }

        return sets;
    }

    findInitialMeldSets(possibleSets) {
        // Find combinations that sum to 30+
        const validCombos = [];

        for (const set of possibleSets) {
            const points = this.calculateSetPoints(set);
            if (points >= 30) {
                validCombos.push([set]);
            }
        }

        // Try combining sets
        for (let i = 0; i < possibleSets.length; i++) {
            for (let j = i + 1; j < possibleSets.length; j++) {
                const set1 = possibleSets[i];
                const set2 = possibleSets[j];

                // Check no overlap
                const ids1 = new Set(set1.map(t => t.id));
                const hasOverlap = set2.some(t => ids1.has(t.id));

                if (!hasOverlap) {
                    const totalPoints = this.calculateSetPoints(set1) + this.calculateSetPoints(set2);
                    if (totalPoints >= 30) {
                        validCombos.push([set1, set2]);
                    }
                }
            }
        }

        return validCombos;
    }

    selectSetsBasedOnDifficulty(possibleSets) {
        if (possibleSets.length === 0) return [];

        switch (this.difficulty) {
            case 'easy':
                // Random choice, might miss optimal plays
                if (Math.random() < 0.3) return []; // 30% chance to miss
                return Array.isArray(possibleSets[0][0]) ? possibleSets[0] : [possibleSets[0]];

            case 'medium':
                // Play first valid set found
                return Array.isArray(possibleSets[0][0]) ? possibleSets[0] : [possibleSets[0]];

            case 'hard':
                // Try to play maximum tiles
                let best = possibleSets[0];
                let bestCount = Array.isArray(best[0]) ?
                    best.reduce((sum, set) => sum + set.length, 0) : best.length;

                for (const option of possibleSets) {
                    const count = Array.isArray(option[0]) ?
                        option.reduce((sum, set) => sum + set.length, 0) : option.length;
                    if (count > bestCount) {
                        best = option;
                        bestCount = count;
                    }
                }

                return Array.isArray(best[0]) ? best : [best];

            default:
                return Array.isArray(possibleSets[0][0]) ? possibleSets[0] : [possibleSets[0]];
        }
    }

    async consultAI(possibleSets) {
        const prompt = `You are an expert Rummikub player. Current situation:
- AI has ${this.aiRack.length} tiles
- Pool has ${this.pool.length} tiles
- Player has ${this.playerRack.length} tiles
- Difficulty: ${this.difficulty}

AI has these possible sets to play: ${possibleSets.length} options.
Should AI play now or draw to get better tiles?
Respond with JSON: {"shouldPlay": true/false, "reason": "brief reason"}`;

        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': window.location.origin,
                    'X-Title': 'Rummikub AI Game'
                },
                body: JSON.stringify({
                    model: MODEL_NAME,
                    messages: [{ role: 'user', content: prompt }],
                    max_tokens: 100
                })
            });

            if (response.ok) {
                const data = await response.json();
                const content = data.choices[0].message.content;
                const match = content.match(/\{[\s\S]*\}/);
                if (match) {
                    return JSON.parse(match[0]);
                }
            }
        } catch (e) {
            console.error('AI consultation failed:', e);
        }

        return { shouldPlay: true };
    }

    // ===== Hint System =====
    showHint() {
        const possibleSets = this.findPossibleSets(this.playerRack);

        if (possibleSets.length === 0) {
            this.showToast('No valid sets found. Try rearranging or draw a tile.', 'info');
            return;
        }

        // Highlight tiles that can form a set
        const hintSet = possibleSets[0];
        const hintIds = new Set(hintSet.map(t => t.id));

        document.querySelectorAll('.player-rack .tile').forEach(tile => {
            if (hintIds.has(parseInt(tile.dataset.id))) {
                tile.classList.add('selected');
                setTimeout(() => tile.classList.remove('selected'), 2000);
            }
        });

        const setType = this.isValidGroup(hintSet) ? 'group' : 'run';
        this.showToast(`Hint: You can form a ${setType}! Highlighted tiles.`, 'info');
        this.playSound('hint');
    }

    // ===== Sorting =====
    sortRack(by) {
        if (by === 'color') {
            const colorOrder = { red: 0, blue: 1, orange: 2, black: 3, joker: 4 };
            this.playerRack.sort((a, b) => {
                if (a.color !== b.color) return colorOrder[a.color] - colorOrder[b.color];
                return a.number - b.number;
            });
        } else {
            this.playerRack.sort((a, b) => {
                if (a.isJoker) return 1;
                if (b.isJoker) return -1;
                if (a.number !== b.number) return a.number - b.number;
                const colorOrder = { red: 0, blue: 1, orange: 2, black: 3 };
                return colorOrder[a.color] - colorOrder[b.color];
            });
        }

        this.renderPlayerRack();
        this.playSound('sort');
    }

    // ===== Game Over =====
    gameWon(playerWon) {
        this.gameActive = false;
        clearInterval(this.timerInterval);

        // Calculate scores (tiles left in opponent's hand)
        const playerPenalty = this.playerRack.reduce((sum, t) => sum + (t.isJoker ? 30 : t.number), 0);
        const aiPenalty = this.aiRack.reduce((sum, t) => sum + (t.isJoker ? 30 : t.number), 0);

        const playerFinalScore = playerWon ? aiPenalty : -playerPenalty;
        const aiFinalScore = playerWon ? -aiPenalty : playerPenalty;

        // Update stats
        this.stats.played++;
        if (playerWon) this.stats.won++;
        if (playerFinalScore > this.stats.bestScore) this.stats.bestScore = playerFinalScore;
        localStorage.setItem('rummikub_stats', JSON.stringify(this.stats));

        // Update game over modal
        document.getElementById('gameOverIcon').textContent = playerWon ? '🏆' : '😔';
        document.getElementById('gameOverTitle').textContent = playerWon ? 'Victory!' : 'Defeat';
        document.getElementById('gameOverMessage').textContent = playerWon ?
            'Congratulations! You beat the AI!' : 'The AI won this time. Try again!';
        document.getElementById('finalPlayerScore').textContent = playerFinalScore;
        document.getElementById('finalAiScore').textContent = aiFinalScore;
        document.getElementById('finalTime').textContent = this.formatTime(this.gameTimer);

        if (playerWon) {
            this.createConfetti();
        }

        this.showModal('gameOverModal');
        this.playSound(playerWon ? 'win' : 'lose');
    }

    createConfetti() {
        const container = document.getElementById('confetti');
        container.innerHTML = '';
        const colors = ['#ef4444', '#3b82f6', '#f97316', '#10b981', '#8b5cf6', '#ec4899'];

        for (let i = 0; i < 50; i++) {
            const piece = document.createElement('div');
            piece.className = 'confetti-piece';
            piece.style.left = Math.random() * 100 + '%';
            piece.style.background = colors[Math.floor(Math.random() * colors.length)];
            piece.style.animationDelay = Math.random() * 2 + 's';
            piece.style.transform = `rotate(${Math.random() * 360}deg)`;
            container.appendChild(piece);
        }
    }

    // ===== Utility Functions =====
    updatePoolCount() {
        this.poolCountEl.textContent = this.pool.length;
    }

    updateTileCounts() {
        this.playerTileCount.textContent = `${this.playerRack.length} tiles`;
        this.opponentTileCount.textContent = `${this.aiRack.length} tiles`;
    }

    updateScore() {
        // Score is tiles played - could be enhanced
        const tilesOnBoard = this.board.reduce((sum, set) => sum + set.length, 0);
        this.playerScore.textContent = tilesOnBoard * 5;
    }

    updateDifficultyDisplay() {
        const names = { easy: '😊 EASY', medium: '🤔 MEDIUM', hard: '🧠 HARD' };
        this.difficultyBadge.textContent = this.difficulty.toUpperCase();
        document.getElementById('opponentName').textContent = `AI (${this.difficulty.charAt(0).toUpperCase() + this.difficulty.slice(1)})`;
    }

    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    openSettings() {
        document.getElementById('soundToggle').checked = this.settings.sound;
        document.getElementById('animToggle').checked = this.settings.animations;
        document.getElementById('gamesPlayed').textContent = this.stats.played;
        document.getElementById('gamesWon').textContent = this.stats.won;
        document.getElementById('winRate').textContent = this.stats.played > 0 ?
            Math.round(this.stats.won / this.stats.played * 100) + '%' : '0%';
        this.showModal('settingsModal');
    }

    showToast(message, type = 'info') {
        const icons = { success: '✓', error: '✗', warning: '⚠', info: 'ℹ' };

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <span class="toast-icon">${icons[type]}</span>
            <span class="toast-message">${message}</span>
        `;

        this.toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.animation = 'slideIn 0.3s ease-out reverse';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    playSound(type) {
        if (!this.settings.sound) return;

        // Create audio context for sounds
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.connect(gain);
            gain.connect(ctx.destination);

            const sounds = {
                place: { freq: 440, duration: 0.1 },
                draw: { freq: 330, duration: 0.15 },
                validate: { freq: 523, duration: 0.2 },
                hint: { freq: 392, duration: 0.15 },
                sort: { freq: 294, duration: 0.1 },
                undo: { freq: 262, duration: 0.1 },
                win: { freq: 659, duration: 0.3 },
                lose: { freq: 196, duration: 0.3 }
            };

            const sound = sounds[type] || sounds.place;
            osc.frequency.value = sound.freq;
            gain.gain.value = 0.1;

            osc.start();
            osc.stop(ctx.currentTime + sound.duration);
        } catch (e) {
            // Audio not supported
        }
    }
}

// Initialize game
const game = new RummikubGame();
