// js/classes.js
import { currentUser, setupAuthListener } from "./auth.js";
import { db, collection, addDoc, query, where, getDocs, updateDoc, doc, getDoc, arrayUnion, serverTimestamp } from "./firebase-config.js";
import { fetchClassroomCourses, importClassroomStudents, loginTeacher, getTeacherToken, createClassroomAssignment, syncClassroomGrades } from "./classroom.js";

const $ = id => document.getElementById(id);

let isUserTeacher = false;
let currentDetailClassId = null;
let currentDetailClassData = null;

setupAuthListener((user, isTeacher) => {
  if (user) {
    isUserTeacher = isTeacher;
    if (isTeacher) {
      $("classes-actions-teacher").style.display = "flex";
      $("classes-actions-student").style.display = "none";
      loadTeacherClasses();
    } else {
      $("classes-actions-teacher").style.display = "none";
      $("classes-actions-student").style.display = "flex";
      loadStudentClasses();
    }
  }
});

window.openStudentHistory = async (uid, name) => {
  if (!isUserTeacher) return;
  const historyList = document.getElementById("student-history-list");
  document.getElementById("student-history-name").textContent = `Historial de ${name}`;
  historyList.innerHTML = `<p style="text-align:center; color:var(--text-dim);">Cargando...</p>`;
  document.getElementById("student-history-overlay").style.display = "flex";
  
  try {
    const gamesSnap = await getDocs(query(collection(db, "users", uid, "games")));
    const games = [];
    gamesSnap.forEach(doc => {
      games.push(doc.data());
    });
    
    // Sort by timestamp descending
    games.sort((a, b) => {
      const ta = a.timestamp ? a.timestamp.toMillis() : 0;
      const tb = b.timestamp ? b.timestamp.toMillis() : 0;
      return tb - ta;
    });
    
    if (games.length === 0) {
      historyList.innerHTML = `<p style="text-align:center; color:var(--text-dim);">No hay partidas registradas.</p>`;
    } else {
      let h = "";
      games.forEach(g => {
        const date = g.timestamp ? new Date(g.timestamp.toMillis()).toLocaleString() : "Fecha desconocida";
        h += `
          <div style="display:flex; justify-content:space-between; padding: 12px; border-bottom: 1px solid #eee;">
            <span style="color:var(--text-dim);">${date}</span>
            <span style="font-weight:bold; color:var(--accent-cyan); font-size: 1.1rem;">${g.score} pts</span>
          </div>
        `;
      });
      historyList.innerHTML = h;
    }
  } catch (error) {
    historyList.innerHTML = `<p style="text-align:center; color:red;">Error al cargar el historial.</p>`;
    console.error(error);
  }
};

// ════════════════════════════════════════════
// POPUPS PERSONALIZADOS
// ════════════════════════════════════════════
function customModal(title, text, type = 'alert', defaultPrompt = '') {
  return new Promise((resolve) => {
    $("custom-modal-title").textContent = title;
    $("custom-modal-text").textContent = text;
    
    $("custom-modal-input").style.display = type === 'prompt' ? 'block' : 'none';
    $("custom-modal-input").value = defaultPrompt;
    
    $("custom-modal-cancel").style.display = (type === 'prompt' || type === 'confirm') ? 'inline-block' : 'none';
    
    $("custom-modal-overlay").style.display = "flex";
    
    if (type === 'prompt') $("custom-modal-input").focus();
    
    const cleanup = () => {
      $("custom-modal-overlay").style.display = "none";
      $("custom-modal-ok").onclick = null;
      $("custom-modal-cancel").onclick = null;
    };
    
    $("custom-modal-ok").onclick = () => {
      cleanup();
      if (type === 'prompt') resolve($("custom-modal-input").value);
      else resolve(true);
    };
    
    $("custom-modal-cancel").onclick = () => {
      cleanup();
      if (type === 'prompt') resolve(null);
      else resolve(false);
    };
  });
}

const uiAlert = (msg) => customModal("Aviso", msg, "alert");
const uiPrompt = (msg, def) => customModal("Introducir dato", msg, "prompt", def || "");
const uiConfirm = (msg) => customModal("Confirmación", msg, "confirm");

// Expose to window for inline onclick handlers
window.uiAlert = uiAlert;

window.triggerSyncNotes = async (targetPoints, courseWorkId) => {
  if (!currentDetailClassData || !currentDetailClassData.classroomCourseId) return;

  const confirmSync = await uiConfirm("¿Seguro que quieres volcar las notas a Google Classroom? Se actualizarán las puntuaciones de todos los alumnos registrados.");
  if (!confirmSync) return;

  if (!getTeacherToken()) {
    await uiAlert("Se abrirá Google para renovar tu acceso a Classroom.");
    await loginTeacher();
    if (!getTeacherToken()) return;
  }

  // Obtenemos el botón visualmente para mostrar que está cargando (hack: usamos el evento si existe o no)
  // Como lo pasamos por inline, no tenemos acceso al evento fácilmente, mostraremos una alerta
  
  try {
    const taskData = { targetPoints, classroomCourseWorkId: courseWorkId };
    const synced = await syncClassroomGrades(currentDetailClassData.classroomCourseId, currentDetailClassId, taskData);
    await uiAlert(`¡Proceso completado! Se han sincronizado las notas de ${synced} alumnos en Google Classroom.`);
  } catch (err) {
    if (err.message === "401_UNAUTHORIZED") {
      await uiAlert("Tu sesión de Google ha caducado. Vamos a renovarla y luego inténtalo de nuevo.");
      await loginTeacher();
    } else {
      console.error("Error volcando notas:", err);
      await uiAlert("Hubo un error al intentar volcar las notas.");
    }
  }
};

// ════════════════════════════════════════════
// LÓGICA DE PROFESORES
// ════════════════════════════════════════════
$("btn-create-class").addEventListener("click", async () => {
  if (!isUserTeacher || !currentUser) return;
  
  const className = await uiPrompt("Introduce el nombre de la nueva clase (ej. 1º DAM):");
  if (!className || className.trim() === "") return;

  const code = Math.random().toString(36).substring(2, 8).toUpperCase(); // 6 chars alphanumeric
  
  try {
    const classData = {
      name: className.trim(),
      code: code,
      teacherId: currentUser.uid,
      students: [],
      createdAt: serverTimestamp()
    };
    
    await addDoc(collection(db, "classes"), classData);
    await uiAlert(`Clase "${classData.name}" creada con éxito.\nCódigo para alumnos: ${code}`);
    loadTeacherClasses();
  } catch (error) {
    console.error("Error al crear clase:", error);
    await uiAlert("Hubo un error al crear la clase.");
  }
});

$("btn-import-class").addEventListener("click", async () => {
  if (!isUserTeacher || !currentUser) return;
  
  try {
    const btn = $("btn-import-class");
    btn.disabled = true;
    btn.textContent = "Cargando...";

    // If token is missing (e.g. after page reload), request it again
    if (!getTeacherToken()) {
      await uiAlert("Para importar de Classroom necesitamos acceso a tus clases. Por favor, selecciona tu cuenta de Google en la ventana que se abrirá.");
      const success = await loginTeacher();
      if (!success) {
        btn.disabled = false;
        btn.textContent = "📥 Importar de Classroom";
        return;
      }
    }

    const courses = await fetchClassroomCourses();
    if (courses.length === 0) {
      await uiAlert("No se encontraron cursos activos en tu Google Classroom.");
      btn.disabled = false;
      btn.textContent = "📥 Importar de Classroom";
      return;
    }

    let courseListStr = courses.map((c, i) => `${i + 1}: ${c.name}`).join("\n");
    const choiceStr = await uiPrompt(`Selecciona el número del curso a importar:\n\n${courseListStr}`);
    
    if (!choiceStr) {
      btn.disabled = false;
      btn.textContent = "📥 Importar de Classroom";
      return;
    }

    const choiceIdx = parseInt(choiceStr.trim()) - 1;
    if (isNaN(choiceIdx) || choiceIdx < 0 || choiceIdx >= courses.length) {
      await uiAlert("Selección inválida.");
      btn.disabled = false;
      btn.textContent = "📥 Importar de Classroom";
      return;
    }

    const selectedCourse = courses[choiceIdx];
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    
    // Create class document first
    const classData = {
      name: selectedCourse.name + " (Classroom)",
      code: code,
      teacherId: currentUser.uid,
      classroomCourseId: selectedCourse.id,
      students: [],
      createdAt: serverTimestamp()
    };
    
    const docRef = await addDoc(collection(db, "classes"), classData);
    
    // Import students from classroom
    btn.textContent = "Importando alumnos...";
    const matched = await importClassroomStudents(selectedCourse.id, docRef.id);
    
    await uiAlert(`Clase importada con éxito.\nAlumnos vinculados automáticamente: ${matched}\nEl resto queda como "pendiente" hasta que inicien sesión con su email de Google.`);
    
    btn.disabled = false;
    btn.textContent = "📥 Importar de Classroom";
    loadTeacherClasses();
  } catch (err) {
    console.error("Error importando de Classroom:", err);
    await uiAlert("Hubo un error importando desde Classroom. Asegúrate de haber iniciado sesión como docente y de haber dado los permisos requeridos.");
    $("btn-import-class").disabled = false;
    $("btn-import-class").textContent = "📥 Importar de Classroom";
  }
});

async function loadTeacherClasses() {
  if (!currentUser) return;
  const container = $("classes-list");
  container.innerHTML = "<p style='color: var(--text-dim);'>Cargando clases...</p>";

  try {
    const q = query(collection(db, "classes"), where("teacherId", "==", currentUser.uid));
    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      container.innerHTML = "<p style='color: var(--text-dim);'>Aún no has creado ninguna clase.</p>";
      return;
    }
    
    container.innerHTML = "";
    querySnapshot.forEach((classDoc) => {
      const data = classDoc.data();
      const manualStudents = data.students || [];
      const classroomMembers = data.members || [];
      
      const pendingStudents = classroomMembers.filter(m => m.pending).map(m => m.name || m.email);
      // Evitar contar doble si por algún casual estuviera en ambos lados (normalmente no pasa)
      const registeredCount = manualStudents.length + classroomMembers.filter(m => !m.pending).length;
      
      const pendingHtml = pendingStudents.length > 0 
        ? `<div style="margin-top: 12px; font-size: 0.85rem; color: var(--accent-amber); background: rgba(255,193,7,0.1); padding: 8px; border-radius: 6px;">
             ⏳ <strong>Pendientes (${pendingStudents.length})</strong><br>
             <span style="color: var(--text-dim);">${pendingStudents.join(", ")}</span>
           </div>` 
        : "";

      const card = document.createElement("div");
      card.className = "class-card";
      card.innerHTML = `
        <div class="class-card-header">
          <h3 class="class-name">${data.name}</h3>
          <span class="class-code-badge">${data.code}</span>
        </div>
        <div class="class-card-body">
          <p>Alumnos registrados: <strong>${registeredCount}</strong></p>
          ${pendingHtml}
        </div>
      `;
      card.addEventListener("click", () => openClassDetail(classDoc.id, data));
      container.appendChild(card);
    });
  } catch (error) {
    console.error("Error cargando clases del profesor:", error);
    container.innerHTML = "<p style='color: var(--accent-red);'>Error al cargar las clases.</p>";
  }
}

// ════════════════════════════════════════════
// LÓGICA DE ALUMNOS
// ════════════════════════════════════════════
$("btn-join-class").addEventListener("click", async () => {
  if (isUserTeacher || !currentUser) return;
  
  const input = $("input-join-code");
  const code = input.value.trim().toUpperCase();
  if (code === "") {
    await uiAlert("Por favor, introduce un código de clase.");
    return;
  }

  try {
    // 1. Buscar la clase por el código
    const q = query(collection(db, "classes"), where("code", "==", code));
    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      await uiAlert("No se ha encontrado ninguna clase con ese código.");
      return;
    }

    const classDoc = querySnapshot.docs[0];
    const classData = classDoc.data();
    
    if (classData.students && classData.students.includes(currentUser.uid)) {
      await uiAlert("Ya perteneces a esta clase.");
      return;
    }

    // 2. Añadir el UID del alumno al array de students
    await updateDoc(doc(db, "classes", classDoc.id), {
      students: arrayUnion(currentUser.uid)
    });

    input.value = "";
    await uiAlert(`¡Te has unido con éxito a la clase "${classData.name}"!`);
    loadStudentClasses();
  } catch (error) {
    console.error("Error al unirse a la clase:", error);
    await uiAlert("Hubo un error al intentar unirse a la clase.");
  }
});

async function loadStudentClasses() {
  if (!currentUser) return;
  const container = $("classes-list");
  container.innerHTML = "<p style='color: var(--text-dim);'>Cargando clases...</p>";

  try {
    const q = query(collection(db, "classes"), where("students", "array-contains", currentUser.uid));
    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      container.innerHTML = "<p style='color: var(--text-dim);'>Aún no te has unido a ninguna clase.</p>";
      return;
    }

    container.innerHTML = "";
    querySnapshot.forEach((classDoc) => {
      const data = classDoc.data();
      
      const card = document.createElement("div");
      card.className = "class-card";
      card.innerHTML = `
        <div class="class-card-header">
          <h3 class="class-name">${data.name}</h3>
        </div>
        <div class="class-card-body">
          <p>Haz clic para ver las tareas y el ranking.</p>
        </div>
      `;
      card.addEventListener("click", () => openClassDetail(classDoc.id, data));
      container.appendChild(card);
    });
  } catch (error) {
    console.error("Error cargando clases del alumno:", error);
    container.innerHTML = "<p style='color: var(--accent-red);'>Error al cargar las clases.</p>";
  }
}

// ════════════════════════════════════════════
// VISTA DETALLE DE CLASE (MAESTRO-DETALLE)
// ════════════════════════════════════════════

$("btn-back-classes").addEventListener("click", () => {
  $("class-detail").style.display = "none";
  $("classes-list").style.display = "grid";
  if (isUserTeacher) {
    $("classes-actions-teacher").style.display = "flex";
  } else {
    $("classes-actions-student").style.display = "flex";
  }
});

function openClassDetail(classId, classData) {
  currentDetailClassId = classId;
  currentDetailClassData = classData;

  $("classes-list").style.display = "none";
  $("classes-actions-teacher").style.display = "none";
  $("classes-actions-student").style.display = "none";
  $("class-detail").style.display = "block";

  $("detail-class-name").textContent = classData.name;

  if (isUserTeacher && classData.classroomCourseId) {
    $("btn-refresh-students").style.display = "block";
  } else {
    $("btn-refresh-students").style.display = "none";
  }

  if (isUserTeacher) {
    $("students-column-title").textContent = "👥 Progreso de Alumnos";
    $("btn-create-task").style.display = "inline-block";
    loadClassStudents(classId, classData);
    loadClassTasks(classId, classData);
  } else {
    $("students-column-title").textContent = "🏆 Podium Top 3";
    $("btn-create-task").style.display = "none";
    loadClassStudents(classId, classData);
    loadClassTasks(classId, classData);
  }
}

async function loadClassStudents(classId, classData) {
  const container = $("detail-students-list");
  container.innerHTML = "<p style='color:var(--text-dim);'>Calculando puntuaciones en tiempo real...</p>";

  const manualStudents = classData.students || [];
  const classroomMembers = classData.members || [];
  
  const pendingStudents = classroomMembers.filter(m => m.pending);
  
  // Extraemos UIDs limpios para no tener duplicados
  const registeredSet = new Set();
  manualStudents.forEach(uid => registeredSet.add(uid));
  classroomMembers.filter(m => !m.pending).forEach(m => {
    // Depending on how we saved it in classroom.js (if members is an array of strings or objects)
    const uid = typeof m === "string" ? m : (m.uid || m.id);
    if(uid) registeredSet.add(uid);
  });

  const registeredUIDs = Array.from(registeredSet);

  let studentsData = [];
  // Fetch highScores
  for (const uid of registeredUIDs) {
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (snap.exists()) {
        const udata = snap.data();
        studentsData.push({
          uid: uid,
          name: udata.displayNameAnonymized || udata.email || "Alumno Anónimo",
          score: udata.highScore || 0,
          played: udata.played || 0
        });
      }
    } catch(e) { console.error("Error fetch student:", e); }
  }

  // Ordenar por puntuación de mayor a menor
  studentsData.sort((a, b) => b.score - a.score);

  let html = "";
  
  // GENERAR PODIO VISUAL (Top 3)
  const top3 = studentsData.slice(0, 3);
  if (top3.length > 0) {
    html += `<div class="visual-podium">`;
    
    // 2º Puesto
    if (top3.length > 1) {
      html += `
        <div class="podium-step step-2" style="cursor: ${isUserTeacher ? 'pointer' : 'default'};" ${isUserTeacher ? `onclick="openStudentHistory('${top3[1].uid}', '${top3[1].name}')"` : ''}>
          <div class="podium-medal">🥈</div>
          <div class="podium-name" title="${top3[1].name}">${top3[1].name}</div>
          <div class="podium-score">Máx: ${top3[1].score} pts</div>
          <div class="podium-bar bar-silver">2</div>
        </div>
      `;
    } else {
      html += `<div class="podium-step podium-empty"></div>`;
    }

    // 1º Puesto
    html += `
      <div class="podium-step step-1" style="cursor: ${isUserTeacher ? 'pointer' : 'default'};" ${isUserTeacher ? `onclick="openStudentHistory('${top3[0].uid}', '${top3[0].name}')"` : ''}>
        <div class="podium-medal">🥇</div>
        <div class="podium-name" title="${top3[0].name}">${top3[0].name}</div>
        <div class="podium-score">Máx: ${top3[0].score} pts</div>
        <div class="podium-bar bar-gold">1</div>
      </div>
    `;

    // 3º Puesto
    if (top3.length > 2) {
      html += `
        <div class="podium-step step-3" style="cursor: ${isUserTeacher ? 'pointer' : 'default'};" ${isUserTeacher ? `onclick="openStudentHistory('${top3[2].uid}', '${top3[2].name}')"` : ''}>
          <div class="podium-medal">🥉</div>
          <div class="podium-name" title="${top3[2].name}">${top3[2].name}</div>
          <div class="podium-score">Máx: ${top3[2].score} pts</div>
          <div class="podium-bar bar-bronze">3</div>
        </div>
      `;
    } else {
      html += `<div class="podium-step podium-empty"></div>`;
    }
    
    html += `</div>`; // fin podium
  }

  // RESTO DE LA LISTA
  if (isUserTeacher) {
    // PROFESOR: Mostrar listado de todos (para que pueda ver los stats) + pendientes
    const restOfStudents = studentsData.slice(3);
    for (let i = 0; i < restOfStudents.length; i++) {
      const st = restOfStudents[i];
      html += `
        <div class="student-row" style="cursor: pointer;" onclick="openStudentHistory('${st.uid}', '${st.name}')">
          <div>
            <span class="student-name" style="display:block;">#${i + 4} ${st.name}</span>
            <span style="font-size: 0.8rem; color: var(--text-dim);">${st.played} partidas jugadas</span>
          </div>
          <span class="student-score">Máx: ${st.score} pts</span>
        </div>
      `;
    }
    for (const p of pendingStudents) {
      html += `
        <div class="student-row">
          <span class="student-name" style="opacity:0.5;">${p.name || p.email}</span>
          <span class="student-pending">Aún no ha entrado al juego</span>
        </div>
      `;
    }
    if (studentsData.length === 0 && pendingStudents.length === 0) {
      html = "<p style='color:var(--text-dim);'>No hay alumnos en esta clase.</p>";
    }
  } else {
    // ALUMNO: Si no está en el Top 3, mostrar su posición abajo del podio
    if (studentsData.length === 0) {
      html = "<p style='color:var(--text-dim);'>Aún no hay puntuaciones en esta clase.</p>";
    } else {
      const myRank = studentsData.findIndex(s => s.uid === currentUser.uid);
      if (myRank > 2) {
        html += `
          <div style="text-align:center; margin: 15px 0; color: var(--text-dim); font-size: 1.2rem;">...</div>
          <div class="student-row" style="border: 2px dashed var(--accent-cyan); background: rgba(0,229,255,0.05);">
            <span class="student-name">#${myRank + 1} Tú</span>
            <span class="student-score">${studentsData[myRank].score} pts</span>
          </div>
        `;
      }
    }
  }

  container.innerHTML = html;
}

$("btn-refresh-students").addEventListener("click", async () => {
  if (!isUserTeacher || !currentDetailClassId || !currentDetailClassData.classroomCourseId) return;
  
  const btn = $("btn-refresh-students");
  btn.disabled = true;
  btn.textContent = "🔄 ...";

  try {
    if (!getTeacherToken()) {
      await uiAlert("Renovando conexión con Google Classroom...");
      await loginTeacher();
    }
    if (getTeacherToken()) {
      const matched = await importClassroomStudents(currentDetailClassData.classroomCourseId, currentDetailClassId);
      
      // Volvemos a leer el documento de la clase actualizado
      const classSnap = await getDoc(doc(db, "classes", currentDetailClassId));
      if (classSnap.exists()) {
        currentDetailClassData = classSnap.data();
        await loadClassStudents(currentDetailClassId, currentDetailClassData);
        // Toast o alert de confirmación
        await uiAlert(`Sincronización completada.\nAlumnos registrados: ${matched}`);
      }
    }
  } catch(e) {
    console.error("Error sincronizando alumnos:", e);
    await uiAlert("Hubo un error al actualizar los alumnos.");
  }
  
  btn.disabled = false;
  btn.textContent = "🔄 Actualizar";
});

$("btn-create-task").addEventListener("click", async () => {
  if (!isUserTeacher || !currentDetailClassId) return;

  const title = await uiPrompt("Título de la Tarea (ej: Servir 50 Helados):");
  if (!title) return;

  const pointsStr = await uiPrompt("¿Cuántos puntos en una sola partida deben conseguir para tener el 10/10 en esta tarea?", "1000");
  if (!pointsStr) return;
  const targetPoints = parseInt(pointsStr, 10) || 1000;

  try {
    const btn = $("btn-create-task");
    btn.disabled = true;
    btn.textContent = "Creando...";

    let classroomCourseWorkId = null;

    if (currentDetailClassData.classroomCourseId) {
      const confirmGoogle = await uiConfirm("¿Quieres publicar esta tarea directamente en el Tablón de tu Google Classroom para que les llegue un aviso a los alumnos?");
      if (confirmGoogle) {
        if (!getTeacherToken()) {
          await uiAlert("Se abrirá Google para renovar tu acceso a Classroom.");
          await loginTeacher();
        }
        if (getTeacherToken()) {
          const cw = await createClassroomAssignment(currentDetailClassData.classroomCourseId, currentDetailClassId, title, targetPoints);
          classroomCourseWorkId = cw.id;
          await uiAlert("¡Tarea publicada con éxito en Google Classroom!");
        }
      }
    }

    if (!classroomCourseWorkId) {
      // Si no va a Classroom, la guardamos manual
      await addDoc(collection(db, "classes", currentDetailClassId, "assignments"), {
        title: title,
        targetPoints: targetPoints,
        createdAt: serverTimestamp()
      });
      await uiAlert("Tarea guardada en MOON.");
    }

    btn.disabled = false;
    btn.textContent = "➕ Nueva Tarea";
    loadClassTasks(currentDetailClassId, currentDetailClassData);
  } catch(e) {
    console.error("Error creating task:", e);
    await uiAlert("Hubo un error al crear la tarea. Revisa la consola o los permisos.");
    $("btn-create-task").disabled = false;
    $("btn-create-task").textContent = "➕ Nueva Tarea";
  }
});

async function loadClassTasks(classId, classData) {
  const container = $("detail-tasks-list");
  container.innerHTML = "<p style='color:var(--text-dim);'>Cargando tareas...</p>";

  try {
    const q = query(collection(db, "classes", classId, "assignments"));
    const snap = await getDocs(q);

    if (snap.empty) {
      container.innerHTML = "<p style='color:var(--text-dim);'>No has creado ninguna tarea aún.</p>";
      return;
    }

    let html = "";
    snap.forEach(docSnap => {
      const t = docSnap.data();
      const cwBadge = t.classroomCourseWorkId ? `<span style="font-size:0.7rem; background:var(--accent-purple); padding:3px 6px; border-radius:4px; margin-left:10px; color:var(--text-primary);">Classroom Sync</span>` : "";
      
      const syncBtn = isUserTeacher && t.classroomCourseWorkId 
         ? `<button class="btn btn-outline" style="padding:6px 12px; font-size:0.85rem; width:100%; border-color:var(--accent-cyan); color:var(--accent-cyan);" onclick="window.triggerSyncNotes(${t.targetPoints}, '${t.classroomCourseWorkId}')">📊 Volcar Notas a Classroom</button>`
         : ``;

      html += `
        <div class="task-row" style="flex-direction:column; align-items:flex-start; gap:12px; background:rgba(0,229,255,0.02);">
          <div style="margin-bottom: 10px;">
            <strong style="color:var(--text-primary); font-size:1.1rem;">${t.title} ${cwBadge}</strong>
            <p style="margin:4px 0 0; font-size:0.9rem;">Objetivo: <span style="color:var(--accent-cyan); font-weight:bold;">${t.targetPoints} pts</span></p>
          </div>
          ${syncBtn}
        </div>
      `;
    });
    container.innerHTML = html;
  } catch(e) {
    console.error(e);
    container.innerHTML = "<p style='color:var(--accent-red);'>Error cargando tareas.</p>";
  }
}
