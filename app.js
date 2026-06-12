const GAME_TIME = 120; // in seconds
const EXECUTION_DELAY = 300; // in ms

// DOM Elements
const timerDisplay = document.getElementById('timerDisplay');
const scoreDisplay = document.getElementById('scoreDisplay');
const currentOrderVisual = document.getElementById('currentOrderVisual');
const currentOrderList = document.getElementById('currentOrderList');
const assemblyVisual = document.getElementById('assemblyVisual');
const statusMessage = document.getElementById('statusMessage');
const sequenceList = document.getElementById('sequenceList');
const startModal = document.getElementById('startModal');
const endModal = document.getElementById('endModal');
const finalScoreDisplay = document.getElementById('finalScoreDisplay');
const btnStart = document.getElementById('btnStart');
const btnRestart = document.getElementById('btnRestart');
const btnDelete = document.getElementById('btnDelete');
const btnExecute = document.getElementById('btnExecute');
const cmdButtons = document.querySelectorAll('.cmd-btn');

// Game State
let timer = GAME_TIME;
let score = 0;
let timerInterval = null;
let isPlaying = false;
let isExecuting = false;
let expectedSequence = [];
let currentSequence = [];

// Definitions
const DICTIONARY = {
    'PONER_CONO': { text: 'Cono', class: 'part part-cono' },
    'PONER_TARRINA': { text: 'Tarrina', class: 'part part-tarrina' },
    'SERVIR_FRESA': { text: 'Fresa', class: 'part part-sabor bg-fresa' },
    'SERVIR_VAINILLA': { text: 'Vainilla', class: 'part part-sabor bg-vainilla' },
    'SERVIR_CHOCOLATE': { text: 'Chocolate', class: 'part part-sabor bg-chocolate' },
    'SERVIR_MENTA': { text: 'Menta', class: 'part part-sabor bg-menta' },
    'AÑADIR_SIROPE': { text: 'Sirope', class: 'part part-sirope' },
    'AÑADIR_NATA': { text: 'Nata', class: 'part part-nata' }
};

const BASES = ['PONER_CONO', 'PONER_TARRINA'];
const FLAVORS = ['SERVIR_FRESA', 'SERVIR_VAINILLA', 'SERVIR_CHOCOLATE', 'SERVIR_MENTA'];
const EXTRAS = ['AÑADIR_SIROPE', 'AÑADIR_NATA'];

// Initialization
btnStart.addEventListener('click', startGame);
btnRestart.addEventListener('click', startGame);

btnDelete.addEventListener('click', () => {
    if (!isPlaying || isExecuting) return;
    currentSequence.pop();
    renderSequence();
});

btnExecute.addEventListener('click', () => {
    if (!isPlaying || isExecuting || currentSequence.length === 0) return;
    executeSequence();
});

cmdButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
        if (!isPlaying || isExecuting) return;
        const cmd = e.target.closest('button').dataset.cmd;
        currentSequence.push(cmd);
        renderSequence();
    });
});

function startGame() {
    startModal.classList.remove('active');
    endModal.classList.remove('active');
    
    timer = GAME_TIME;
    score = 0;
    isPlaying = true;
    isExecuting = false;
    currentSequence = [];
    
    updateScore();
    updateTimerDisplay();
    
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        timer--;
        updateTimerDisplay();
        if (timer <= 0) {
            endGame();
        }
    }, 1000);
    
    generateNewOrder();
    resetAssembly();
    renderSequence();
}

function endGame() {
    isPlaying = false;
    clearInterval(timerInterval);
    finalScoreDisplay.textContent = score;
    endModal.classList.add('active');
}

function updateTimerDisplay() {
    const m = Math.floor(timer / 60).toString().padStart(2, '0');
    const s = (timer % 60).toString().padStart(2, '0');
    timerDisplay.textContent = `${m}:${s}`;
    
    if (timer <= 10) {
        timerDisplay.style.color = '#ff7675';
        timerDisplay.style.borderColor = '#ff7675';
    } else {
        timerDisplay.style.color = '';
        timerDisplay.style.borderColor = '';
    }
}

function updateScore() {
    scoreDisplay.textContent = score;
}

function generateNewOrder() {
    expectedSequence = [];
    
    // 1. Pick Base
    expectedSequence.push(BASES[Math.floor(Math.random() * BASES.length)]);
    
    // 2. Pick Flavors (1 to 3)
    const numFlavors = Math.floor(Math.random() * 3) + 1;
    for (let i = 0; i < numFlavors; i++) {
        expectedSequence.push(FLAVORS[Math.floor(Math.random() * FLAVORS.length)]);
    }
    
    // 3. Pick Extras (0 to 2)
    const numExtras = Math.floor(Math.random() * 3);
    const shuffledExtras = [...EXTRAS].sort(() => 0.5 - Math.random());
    for (let i = 0; i < numExtras; i++) {
        expectedSequence.push(shuffledExtras[i]);
    }
    
    renderExpectedOrder();
}

function renderExpectedOrder() {
    currentOrderVisual.innerHTML = '';
    currentOrderList.innerHTML = '';
    
    expectedSequence.forEach(cmd => {
        // Visual
        const partDiv = document.createElement('div');
        partDiv.className = DICTIONARY[cmd].class;
        currentOrderVisual.appendChild(partDiv);
        
        // List
        const li = document.createElement('li');
        li.textContent = DICTIONARY[cmd].text;
        currentOrderList.appendChild(li);
    });
}

function renderSequence() {
    sequenceList.innerHTML = '';
    currentSequence.forEach(cmd => {
        const span = document.createElement('span');
        span.className = 'sequence-item';
        // Make names shorter for display if needed, or use full
        span.textContent = cmd.replace('_', ' ');
        sequenceList.appendChild(span);
    });
}

function resetAssembly() {
    assemblyVisual.innerHTML = '';
    statusMessage.textContent = '';
    statusMessage.className = 'status-message';
}

function showMessage(msg, isSuccess) {
    statusMessage.textContent = msg;
    statusMessage.className = `status-message ${isSuccess ? 'msg-success' : 'msg-error'}`;
}

function executeSequence() {
    isExecuting = true;
    resetAssembly();
    
    let step = 0;
    
    function processStep() {
        if (!isPlaying) return;
        
        if (step < currentSequence.length) {
            const cmd = currentSequence[step];
            
            if (cmd === 'ENTREGAR_PEDIDO') {
                validateOrder();
                return; // End execution loop
            } else {
                // Add part to assembly visually
                if (DICTIONARY[cmd]) {
                    const partDiv = document.createElement('div');
                    partDiv.className = DICTIONARY[cmd].class;
                    assemblyVisual.appendChild(partDiv);
                }
            }
            
            step++;
            setTimeout(processStep, EXECUTION_DELAY);
        } else {
            // Reached end without 'ENTREGAR_PEDIDO'
            showMessage('Falta ENTREGAR_PEDIDO', false);
            setTimeout(() => {
                if(isPlaying) {
                    currentSequence = [];
                    renderSequence();
                    resetAssembly();
                    isExecuting = false;
                }
            }, 1500);
        }
    }
    
    processStep();
}

function validateOrder() {
    // Remove ENTREGAR_PEDIDO from sequence for validation
    const sequenceWithoutDeliver = currentSequence.filter(c => c !== 'ENTREGAR_PEDIDO');
    
    let isCorrect = false;
    
    if (sequenceWithoutDeliver.length === expectedSequence.length) {
        isCorrect = sequenceWithoutDeliver.every((val, index) => val === expectedSequence[index]);
    }
    
    if (isCorrect) {
        showMessage('¡Pedido Correcto! +1', true);
        score++;
        updateScore();
        setTimeout(() => {
            if (isPlaying) {
                currentSequence = [];
                renderSequence();
                generateNewOrder();
                resetAssembly();
                isExecuting = false;
            }
        }, 1000);
    } else {
        showMessage('Error en el código', false);
        setTimeout(() => {
            if (isPlaying) {
                currentSequence = [];
                renderSequence();
                resetAssembly();
                isExecuting = false;
            }
        }, 1500);
    }
}
