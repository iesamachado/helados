import { db, doc, setDoc, collection, addDoc, increment, getDoc } from "./firebase-config.js";
import { setupAuthListener, generateAvatar, anonymizeName } from "./auth.js";

// Eliminamos los niveles estáticos, usaremos generación puramente procedural
let currentUser = null;
let currentHighScore = 0;
let currentPlayed = 0;

let currentLevelIndex = 0;
let targetStack = [];
let playerStack = [];
let score = 0;
let timeLeft = 90;
let timerInterval = null;
let isPlaying = false;
let mistakes = 0;

const domTime = document.getElementById('time');
const domScore = document.getElementById('score');
const domCardValues = document.getElementById('card-values');
const domCardOps = document.getElementById('card-operations');
const domStack = document.getElementById('stack');
const domIcecreamBuilder = document.getElementById('icecream-builder');
const flavorBtns = document.querySelectorAll('.flavor-btn');
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const finalScore = document.getElementById('final-score');
const cardEl = document.getElementById('current-card');

// Nuevos controles
const verifyBtn = document.getElementById('verify-btn');
const clearBtn = document.getElementById('clear-btn');
const mistakesCounter = document.getElementById('mistakes-counter');
const solutionScreen = document.getElementById('solution-screen');
const solutionStack = document.getElementById('solution-stack');
const nextLevelBtn = document.getElementById('next-level-btn');

function startGame() {
    score = 0;
    timeLeft = 90;
    currentLevelIndex = 0;
    isPlaying = true;
    
    updateHUD();
    
    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    solutionScreen.classList.add('hidden');
    
    loadLevel(generateRandomLevel());
    
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        timeLeft--;
        updateHUD();
        
        if (timeLeft <= 10) {
            domTime.classList.add('danger');
        } else {
            domTime.classList.remove('danger');
        }
        
        if (timeLeft <= 0) {
            endGame();
        }
    }, 1000);
}

function endGame() {
    isPlaying = false;
    clearInterval(timerInterval);
    domTime.classList.remove('danger');
    finalScore.innerText = score;
    gameOverScreen.classList.remove('hidden');
    
    if (currentUser) {
        saveGameToFirebase(score);
    }
}

function updateHUD() {
    domScore.innerText = score;
    domTime.innerText = timeLeft;
    mistakesCounter.innerText = `Fallos: ${mistakes}/3`;
}

function generateRandomLevel() {
    // Calculamos la dificultad basada en el nivel actual (sube cada 3 niveles)
    const difficulty = Math.min(3, Math.floor(currentLevelIndex / 3));
    
    // Fórmulas seguras para generar secuencias dentro de los límites
    const getAscending = (minVal, maxVal, len) => {
        const maxStart = maxVal - len + 1;
        const start = Math.floor(Math.random() * (maxStart - minVal + 1)) + minVal;
        return Array.from({length: len}, (_, i) => start + i);
    };
    
    const getDescending = (minVal, maxVal, len) => {
        const minStart = minVal + len - 1;
        const start = Math.floor(Math.random() * (maxVal - minStart + 1)) + minStart;
        return Array.from({length: len}, (_, i) => start - i);
    };
    
    // Nivel Fácil: Bucle corto, 1 operación simple
    const templatesEasy = [
        () => ({
            values: getAscending(1, 6, Math.floor(Math.random() * 2) + 2), // 2 a 3
            ops: ['A']
        }),
        () => ({
            values: getDescending(1, 6, Math.floor(Math.random() * 2) + 2),
            ops: ['A']
        })
    ];

    // Nivel Medio: Operaciones matemáticas simples y dobles, bucles medios
    const templatesMed = [
        () => ({
            values: getAscending(1, 6, Math.floor(Math.random() * 2) + 3), // 3 a 4
            ops: ['A', 'A']
        }),
        () => ({
            values: getAscending(1, 5, Math.floor(Math.random() * 2) + 3), // max 5 para A+1
            ops: ['A+1']
        }),
        () => ({
            values: getDescending(2, 6, Math.floor(Math.random() * 2) + 3), // min 2 para A-1
            ops: ['A-1']
        })
    ];

    // Nivel Difícil: A+A, mezcla de operaciones
    const templatesHard = [
        () => ({
            values: getAscending(1, 3, Math.floor(Math.random() * 2) + 2), // max 3 para A+A
            ops: ['A', 'A+A']
        }),
        () => {
            const c = Math.floor(Math.random() * 6) + 1;
            return {
                values: getAscending(1, 6, Math.floor(Math.random() * 2) + 3),
                ops: ['A', c.toString()]
            };
        },
        () => ({
            values: getAscending(2, 5, Math.floor(Math.random() * 2) + 2), // min 2, max 5
            ops: ['A-1', 'A+1']
        })
    ];
    
    // Nivel Experto: Bucles largos, triple operación
    const templatesExpert = [
         () => ({
            values: getAscending(1, 3, Math.floor(Math.random() * 2) + 2), // max 3 para A+A
            ops: ['A', 'A+1', 'A+A']
        }),
        () => ({
            values: getDescending(2, 6, Math.floor(Math.random() * 3) + 3), // min 2, 3 a 5
            ops: ['A', 'A-1']
        })
    ];
    
    let pool = templatesEasy;
    if (difficulty === 1) pool = templatesMed;
    if (difficulty === 2) pool = templatesHard;
    if (difficulty >= 3) pool = templatesExpert;
    
    return pool[Math.floor(Math.random() * pool.length)]();
}

function loadLevel(level) {
    playerStack = [];
    domStack.innerHTML = '';
    mistakes = 0;
    updateHUD();
    
    cardEl.style.transform = 'translateY(100%) rotateZ(-10deg)';
    cardEl.style.opacity = '0';
    
    setTimeout(() => {
        domCardValues.innerHTML = '';
        level.values.forEach(v => {
            const div = document.createElement('div');
            div.className = `val val-${v}`;
            div.innerText = v;
            domCardValues.appendChild(div);
        });
        
        domCardOps.innerHTML = '';
        level.ops.forEach(op => {
            const div = document.createElement('div');
            div.className = `op-block ${op.includes('-') || op.includes('+') ? 'op-red' : ''}`;
            div.innerText = op;
            domCardOps.appendChild(div);
        });
        
        targetStack = calculateTargetStack(level);
        
        cardEl.style.transition = 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        cardEl.style.transform = 'translateY(0) rotateY(5deg)';
        cardEl.style.opacity = '1';
    }, 300);
}

function calculateTargetStack(level) {
    let stack = [];
    for (let i = 0; i < level.values.length; i++) {
        const A = level.values[i];
        for (let j = 0; j < level.ops.length; j++) {
            const op = level.ops[j];
            let flavor = parseOperation(op, A);
            if (flavor > 6) flavor = 6;
            if (flavor < 1) flavor = 1;
            stack.push(flavor);
        }
    }
    return stack;
}

function parseOperation(op, A) {
    if (op === 'A') return A;
    if (op === 'A+1') return A + 1;
    if (op === 'A-1') return A - 1;
    if (op === 'A+A') return A + A;
    if (!isNaN(parseInt(op))) return parseInt(op);
    return A;
}

flavorBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        if (!isPlaying) return;
        const flavor = parseInt(btn.getAttribute('data-flavor'));
        addScoop(flavor);
    });
});

function addScoop(flavor) {
    const currentIndex = playerStack.length;
    
    const scoopEl = document.createElement('div');
    scoopEl.className = `scoop flavor-${flavor}`;
    // Asignar z-index para que se apilen visualmente bien (los de abajo tienen mayor z-index)
    // Pero como estamos usando column-reverse y el DOM crece, los que están más abajo visualmente son los últimos en el DOM
    // Si usamos column-reverse, el flexbox lo maneja, no necesitamos hack de z-index.
    
    domStack.appendChild(scoopEl);
    playerStack.push(flavor);
}

// Limpiar helado
clearBtn.addEventListener('click', () => {
    if (!isPlaying) return;
    playerStack = [];
    domStack.innerHTML = '';
});

// Verificar resultado
verifyBtn.addEventListener('click', () => {
    if (!isPlaying) return;
    
    // Comparar stacks
    let isCorrect = true;
    if (playerStack.length !== targetStack.length) {
        isCorrect = false;
    } else {
        for (let i = 0; i < playerStack.length; i++) {
            if (playerStack[i] !== targetStack[i]) {
                isCorrect = false;
                break;
            }
        }
    }
    
    if (isCorrect) {
        levelComplete();
    } else {
        // Error
        domIcecreamBuilder.classList.add('shake');
        setTimeout(() => domIcecreamBuilder.classList.remove('shake'), 400);
        
        mistakes++;
        score = Math.max(0, score - 5); // Restar 5 puntos por fallo, sin bajar de 0
        timeLeft = Math.max(0, timeLeft - 3); // Restar 3 segundos
        updateHUD();
        
        if (mistakes >= 3) {
            showSolution();
        }
    }
});

function levelComplete() {
    score += targetStack.length * 10;
    timeLeft += 3; // Sumar 3 segundos por completar
    updateHUD();
    
    Array.from(domStack.children).forEach(child => {
        child.classList.add('poof');
    });
    
    setTimeout(() => {
        currentLevelIndex++;
        loadLevel(generateRandomLevel());
    }, 600);
}

function showSolution() {
    isPlaying = false; // Pausar entrada
    
    solutionStack.innerHTML = '';
    
    // Crear un cono base para la visualización (opcional)
    const coneEl = document.createElement('div');
    coneEl.className = 'cone';
    coneEl.style.width = '0';
    coneEl.style.height = '0';
    coneEl.style.borderLeft = '30px solid transparent';
    coneEl.style.borderRight = '30px solid transparent';
    coneEl.style.borderTop = '90px solid #e6a86a';
    coneEl.style.marginTop = '10px';
    solutionStack.appendChild(coneEl);

    // Recrear la pila objetivo
    // Usamos column-reverse en CSS, por lo que agregamos en el mismo orden (abajo->arriba)
    targetStack.forEach(flavor => {
        const scoopEl = document.createElement('div');
        scoopEl.className = `scoop flavor-${flavor}`;
        solutionStack.appendChild(scoopEl);
    });
    
    solutionScreen.classList.remove('hidden');
}

nextLevelBtn.addEventListener('click', () => {
    solutionScreen.classList.add('hidden');
    isPlaying = true;
    
    currentLevelIndex++;
    loadLevel(generateRandomLevel());
});

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

const menuBtn = document.getElementById('menu-btn');
if (menuBtn) {
    menuBtn.addEventListener('click', () => {
        window.location.href = "index.html";
    });
}

// ─────────────────────────────────────────────────────────
// AUTENTICACIÓN LOCAL PARA EL JUEGO
// ─────────────────────────────────────────────────────────
setupAuthListener((user, isTeacher) => {
  if (user) {
    currentUser = user;
    document.getElementById("user-avatar").src = generateAvatar(user.uid);
    if(document.getElementById("user-name")) document.getElementById("user-name").textContent = anonymizeName(user.displayName);
    fetchUserStats(user.uid);
  } else {
    // Si no está logueado, redirigir al menú
    window.location.href = "index.html";
  }
});

async function fetchUserStats(uid) {
  try {
    const docSnap = await getDoc(doc(db, "users", uid));
    if (docSnap.exists()) {
      const data = docSnap.data();
      currentPlayed = data.played || 0;
      currentHighScore = data.highScore || 0;
    }
  } catch (error) {
    console.error("Error recuperando estadísticas:", error);
  }
}

async function saveGameToFirebase(finalScore) {
  try {
    const userRef = doc(db, "users", currentUser.uid);
    const gamesRef = collection(userRef, "games");
    
    // Guardar la partida en el historial
    await addDoc(gamesRef, {
      score: finalScore,
      timestamp: new Date()
    });

    // Actualizar los agregados del usuario (récord, jugadas, totales)
    const updates = {
      played: increment(1)
    };
    if (finalScore > currentHighScore) {
      updates.highScore = finalScore;
      currentHighScore = finalScore; 
    }

    await setDoc(userRef, updates, { merge: true });

  } catch (error) {
    console.error("Error guardando partida en Firebase:", error);
  }
}
