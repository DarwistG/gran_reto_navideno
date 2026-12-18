
import { createClient } from '@supabase/supabase-js';
import './style.css';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
);

const $ = (selector) => document.querySelector(selector);

let participant = null;
let game = null;
let channel = null;
let currentQuestion = null;
let adminUser = null;

function shell(content) {
  $('#app').innerHTML = `
    <header>
      <div class="brand">🎄 EL GRAN RETO NAVIDEÑO</div>
      <div class="sub">RESPETO · EMPATÍA</div>
    </header>
    <main>${content}</main>
    <footer>Una actividad para escucharnos, comprendernos y trabajar mejor juntos ❤️</footer>
  `;
}

function notice(message, kind = 'info') {
  const element = $('#notice');
  if (element) {
    element.textContent = message;
    element.className = `notice ${kind}`;
  }
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function home() {
  shell(`
    <section class="hero">
      <div class="emoji">🎅🏻</div>
      <h1>El Gran Reto Navideño</h1>
      <p>¿Qué tan buenos somos poniéndonos en los zapatos de los demás?</p>
    </section>

    <section class="panel">
      <h2>Participa en el concurso</h2>

      <label>Tu nombre
        <input id="name" maxlength="35" placeholder="Escribe tu nombre">
      </label>

      <button id="join">Ingresar al reto</button>

      <p id="notice" class="notice"></p>

      <hr>
      <a href="#admin">Acceso administrador →</a>
    </section>
  `);

  $('#join').onclick = join;
}


async function join() {
  const name = $('#name').value.trim();

  // Código interno del concurso
  const code = 'NAVIDAD26';

  if (!name) {
    return notice('Por favor, escribe tu nombre.', 'error');
  }

  notice('Conectando con el concurso...');

  const { data: authData } = await supabase.auth.getSession();

  let user = authData.session?.user;

  if (!user) {
    const { data, error } = await supabase.auth.signInAnonymously();

    if (error) {
      return notice('No se pudo iniciar sesión: ' + error.message, 'error');
    }

    user = data.user;
  }

  const { data: foundGame, error: gameError } = await supabase
    .from('game')
    .select('id,title,join_code,is_open,active_question_id')
    .eq('join_code', code)
    .maybeSingle();

  if (gameError || !foundGame) {
    return notice('No encontramos el concurso.', 'error');
  }

  if (!foundGame.is_open) {
    return notice('El concurso está cerrado.', 'error');
  }

  const { data: existing } = await supabase
    .from('participants')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (existing) {
    if (existing.game_id !== foundGame.id) {
      return notice('Esta sesión ya está vinculada a otro concurso.', 'error');
    }

    participant = existing;
  } else {
    const { data, error } = await supabase
      .from('participants')
      .insert({
        id: user.id,
        game_id: foundGame.id,
        display_name: name
      })
      .select()
      .single();

    if (error) {
      return notice('Error registrando participante: ' + error.message, 'error');
    }

    participant = data;
  }

  game = foundGame;
  showParticipant();
}


function showParticipant() {
  shell(`
    <section class="hero">
      <h1>¡Hola, ${escapeHtml(participant.display_name)}! 👋</h1>
      <p>Ya estás dentro del reto.</p>
    </section>

    <section class="panel" id="play">
      <h2>Esperando al presentador...</h2>
      <p>La pregunta aparecerá aquí cuando el administrador la habilite.</p>
      <p id="notice" class="notice">Conectado al concurso.</p>
    </section>
  `);

  subscribeGame();
}

function subscribeGame() {
  if (channel) {
    supabase.removeChannel(channel);
    channel = null;
  }

  if (window.gamePolling) {
    clearInterval(window.gamePolling);
  }

  loadQuestion();

  window.gamePolling = setInterval(() => {
    loadQuestion();
  }, 2000);
}



async function loadQuestion() {
  const { data: updatedGame, error } = await supabase
    .from('game')
    .select('active_question_id,is_open,finished')
    .eq('id', game.id)
    .single();

  if (error) return;

  if (updatedGame.finished) {
    const { data: ranking, error: rankingError } = await supabase.rpc(
      'get_game_leaderboard',
      { p_game_id: game.id }
    );

    if (rankingError) {
      console.error('Error cargando podio:', rankingError);
      $('#play').innerHTML = `
        <h2>¡Concurso finalizado!</h2>
        <p>No se pudo cargar la clasificación. Intenta nuevamente.</p>
      `;
      return;
    }

    const rankingHTML = (ranking || []).map(person => {
      const medal = Number(person.ranking_position) === 1
        ? '🥇'
        : Number(person.ranking_position) === 2
          ? '🥈'
          : Number(person.ranking_position) === 3
            ? '🥉'
            : '🏅';

      return `
        <div class="panel">
          <h3>${medal} ${person.ranking_position}° lugar</h3>
          <h2>${escapeHtml(person.participant_name)}</h2>
          <p><strong>${person.total_points} puntos</strong></p>
        </div>
      `;
    }).join('');

    $('#play').innerHTML = `
      <div class="tag">CONCURSO FINALIZADO</div>
      <h2>🏆 ¡Tenemos ganadores!</h2>
      <p>El Gran Reto Navideño: Respeto & Empatía</p>

      <div class="ranking-final">
        ${rankingHTML || '<p>No hay participantes registrados.</p>'}
      </div>

      <h3>¡Gracias por participar! 🎄</h3>
    `;

    currentQuestion = null;
    return;
  }
  
  if (!updatedGame.is_open || !updatedGame.active_question_id) {
    $('#play').innerHTML = `
      <h2>Esperando al presentador...</h2>
      <p>La siguiente pregunta aparecerá aquí.</p>
      <p id="notice" class="notice"></p>
    `;
    currentQuestion = null;
    return;
  }

  const { data: question, error: questionError } = await supabase
    .from('public_questions')
    .select('*')
    .eq('id', updatedGame.active_question_id)
    .single();

  if (questionError || !question) return;

  currentQuestion = question;

  const { data: existing, error: answerError } = await supabase
    .from('answers')
    .select('id,selected_option,points_awarded')
    .eq('question_id', question.id)
    .eq('participant_id', participant.id)
    .maybeSingle();

  if (answerError) {
    console.error(answerError);
    return;
  }

  let correctOption = null;

  if (question.revealed) {
    const { data: revealed, error: revealError } = await supabase
      .from('revealed_answers')
      .select('correct_option')
      .eq('id', question.id)
      .maybeSingle();

    if (!revealError && revealed) {
      correctOption = revealed.correct_option;
    }
  }

  const hasAnswered = !!existing;
  const isRevealed = correctOption !== null;
  const isCorrect = hasAnswered &&
    isRevealed &&
    existing.selected_option === correctOption;

  $('#play').innerHTML = `
    <div class="tag">
      ${isRevealed ? 'RESULTADO DE LA PREGUNTA' : 'PREGUNTA ACTIVA'}
    </div>

    <h2>${escapeHtml(question.prompt)}</h2>

    <div class="choices">
      ${question.options.map((option, index) => {
        let extraClass = '';

        if (isRevealed && index === correctOption) {
          extraClass = ' correct';
        } else if (
          isRevealed &&
          hasAnswered &&
          index === existing.selected_option
        ) {
          extraClass = ' wrong';
        } else if (
          hasAnswered &&
          index === existing.selected_option
        ) {
          extraClass = ' selected';
        }

        return `
          <button
            class="choice${extraClass}"
            data-i="${index}"
            ${hasAnswered || isRevealed ? 'disabled' : ''}
          >
            <b>${'ABCD'[index]}</b>
            <span>${escapeHtml(option)}</span>
            ${isRevealed && index === correctOption ? '<strong> ✓ Correcta</strong>' : ''}
            ${isRevealed && hasAnswered && index === existing.selected_option && !isCorrect ? '<strong> ✗ Tu respuesta</strong>' : ''}
          </button>
        `;
      }).join('')}
    </div>

    <p id="notice" class="notice">
      ${
        isRevealed
          ? hasAnswered
            ? isCorrect
              ? `¡Excelente! Respuesta correcta. Ganaste ${existing.points_awarded ?? question.points} puntos.`
              : 'Respuesta incorrecta. ¡Vamos por la siguiente!'
            : 'No respondiste esta pregunta. Obtienes 0 puntos.'
          : hasAnswered
            ? '¡Respuesta registrada! Espera a que el presentador revele el resultado.'
            : 'Selecciona una respuesta.'
      }
    </p>
  `;

  document.querySelectorAll('.choice').forEach(button => {
    button.onclick = () => submitAnswer(Number(button.dataset.i));
  });
}

async function submitAnswer(selectedOption) {
  if (!currentQuestion) return;

  const buttons = document.querySelectorAll('.choice');
  buttons.forEach(button => button.disabled = true);

  const { error } = await supabase.rpc('submit_game_answer', {
    p_question_id: currentQuestion.id,
    p_selected_option: selectedOption
  });

  if (error) {
    buttons.forEach(button => button.disabled = false);
    return notice('No se pudo registrar: ' + error.message, 'error');
  }

  notice('¡Respuesta registrada! Espera al presentador.', 'success');
}

async function adminLogin() {
  shell(`
    <section class="panel">
      <h1>Panel del presentador 🔐</h1>
      <p>Ingresa con tu cuenta de administrador.</p>
      <label>Correo
        <input id="email" type="email">
      </label>
      <label>Contraseña
        <input id="password" type="password">
      </label>
      <button id="login">Entrar</button>
      <p id="notice" class="notice"></p>
      <a href="#">← Volver al concurso</a>
    </section>
  `);

  $('#login').onclick = async () => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: $('#email').value,
      password: $('#password').value
    });

    if (error) return notice(error.message, 'error');

    adminUser = data.user;

    const { data: authorized } = await supabase
      .from('game_admins')
      .select('user_id')
      .eq('user_id', adminUser.id)
      .maybeSingle();

    if (!authorized) {
      await supabase.auth.signOut();
      return notice('Esta cuenta no tiene permisos de administrador.', 'error');
    }

    adminPanel();
  };
}

async function adminPanel() {
  const { data: games, error } = await supabase
    .from('game')
    .select('*')
    .order('created_at');

  if (error) {
    shell(`<section class="panel"><h2>Error cargando concursos</h2><p>${escapeHtml(error.message)}</p></section>`);
    return;
  }

  shell(`
    <section class="panel">
      <div class="row">
        <h1>Centro de control</h1>
        <button class="secondary" id="logout">Salir</button>
      </div>
      <label>Selecciona el concurso
        <select id="game">
          ${(games || []).map(item => `
            <option value="${item.id}">${escapeHtml(item.title)}</option>
          `).join('')}
        </select>
      </label>
      <div id="adminContent"></div>
    </section>
  `);

  $('#logout').onclick = async () => {
    await supabase.auth.signOut();
    location.hash = '';
    home();
  };

  if (!games?.length) return;

  $('#game').onchange = () => renderAdmin($('#game').value);
  renderAdmin(games[0].id);
}


async function renderAdmin(id) {
  if (window.adminPolling) {
    clearInterval(window.adminPolling);
  }

  const [{ data: selectedGame }, { data: questions }, { data: participants }] =
    await Promise.all([
      supabase.from('game').select('*').eq('id', id).single(),
      supabase.from('questions').select('*').eq('game_id', id).order('sort_order'),
      supabase.from('participants').select('*').eq('game_id', id)
    ]);

  const questionIds = (questions || []).map(question => question.id);

  let answers = [];

  if (questionIds.length) {
    const { data, error } = await supabase
      .from('answers')
      .select('*,questions!inner(correct_option,points)')
      .in('question_id', questionIds);

    if (error) {
      console.error(error);
      return;
    }

    answers = data || [];
  }

  const scores = (participants || []).map(person => {
    const ownAnswers = answers.filter(
      answer => answer.participant_id === person.id
    );

    const score = ownAnswers.reduce((total, answer) => {
      return total + (
        answer.selected_option === answer.questions.correct_option
          ? answer.questions.points
          : 0
      );
    }, 0);

    return {
      name: person.display_name,
      score,
      answered: ownAnswers.length
    };
  }).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  const active = questions?.find(
    q => q.id === selectedGame.active_question_id
  );

  const { data: finalRanking, error: rankingError } = await supabase.rpc(
    'get_game_leaderboard',
    { p_game_id: id }
  );

  if (rankingError) {
    console.error('Error cargando podio:', rankingError);
  }

  let previousScore = null;
  let currentRank = 0;

  const rankedScores = scores.map((score, index) => {
    if (score.score !== previousScore) {
      currentRank = index + 1;
      previousScore = score.score;
    }

    return { ...score, rank: currentRank };
  });

  $('#adminContent').innerHTML = `
    <div class="stats">
      <div><b>${participants?.length || 0}</b><small>Participantes</small></div>
      <div><b>${answers.length}</b><small>Respuestas</small></div>
      <div><b>${scores[0]?.score || 0}</b><small>Puntaje líder</small></div>
    </div>

    <h3>Control de preguntas</h3>
    <p>Pregunta activa: ${active ? escapeHtml(active.prompt) : 'Ninguna'}</p>

    <div class="actions">
      <button id="open">Abrir siguiente pregunta</button>
      <button class="secondary" id="close">Cerrar pregunta</button>
      <button class="secondary" id="reveal">Revelar respuesta</button>
      <button id="finish" class="secondary"> 🏆 Finalizar concurso y mostrar podio</button>
    </div>

    <h3>Clasificación en vivo</h3>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Participante</th>
          <th>Puntos</th>
          <th>Respondidas</th>
        </tr>
      </thead>
      <tbody>
        ${rankedScores.map(score => `
          <tr>
            <td>${score.rank}</td>
            <td>${escapeHtml(score.name)}</td>
            <td>${score.score}</td>
            <td>${score.answered}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    
  ${selectedGame.finished ? `
    <div class="panel">
      <h2>🏆 ¡Podio de ganadores!</h2>

      <div class="ranking-final">
        ${(finalRanking || []).slice(0, 3).map(person => {
          const position = Number(person.ranking_position);

          const medal = position === 1
            ? '🥇'
            : position === 2
              ? '🥈'
              : '🥉';

          return `
            <div class="panel">
              <h2>${medal} ${position}° lugar</h2>
              <h3>${escapeHtml(person.participant_name)}</h3>
              <p><strong>${person.total_points} puntos</strong></p>
            </div>
          `;
        }).join('') || '<p>Aún no hay participantes.</p>'}
      </div>
    </div>
  ` : ''}


    <p id="notice" class="notice"></p>

  `;

  $('#open').onclick = async () => {
    const next = questions.find(question => !question.activated);

    if (!next) {
      return notice('Ya se activaron todas las preguntas.', 'error');
    }

    const { error } = await supabase
      .from('questions')
      .update({ activated: true, revealed: false })
      .eq('id', next.id);

    if (error) return notice(error.message, 'error');

    const { error: gameError } = await supabase
      .from('game')
      .update({ active_question_id: next.id })
      .eq('id', id);

    if (gameError) return notice(gameError.message, 'error');

    renderAdmin(id);
  };

  $('#close').onclick = async () => {
    const { error } = await supabase
      .from('game')
      .update({ active_question_id: null })
      .eq('id', id);

    if (error) return notice(error.message, 'error');

    renderAdmin(id);
  };

  $('#reveal').onclick = async () => {
    if (!active) {
      return notice('No hay pregunta activa.', 'error');
    }

    const { data: answer, error: readError } = await supabase
      .from('questions')
      .select('correct_option')
      .eq('id', active.id)
      .single();

    if (readError) return notice(readError.message, 'error');

    const { error: updateError } = await supabase
      .from('questions')
      .update({ revealed: true })
      .eq('id', active.id);

    if (updateError) return notice(updateError.message, 'error');

    notice(
      'Respuesta correcta: ' + 'ABCD'[answer.correct_option],
      'success'
    );
  };

  $('#finish').onclick = async () => {
    const confirmed = confirm(
      '¿Seguro que deseas finalizar el concurso y mostrar los ganadores?'
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('game')
      .update({
        finished: true,
        is_open: false,
        active_question_id: null
      })
      .eq('id', id);

    if (error) return notice(error.message, 'error');

    if (window.adminPolling) {
      clearInterval(window.adminPolling);
    }

    await renderAdmin(id);
  };

  // Actualizar clasificación automáticamente cada 5 segundos.
  window.adminPolling = setInterval(() => {
    renderAdmin(id);
  }, 5000);
}


async function start() {
  if (location.hash === '#admin') {
    adminLogin();
  } else {
    home();
  }
}

window.addEventListener('hashchange', start);

start();
