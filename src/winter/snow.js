import { confirmCupEntry } from './cupAccess.js'
// Tekrar gönderim reddedilse bile ilk istek sunucuda tamamlanmış olabilir.
export function cupSaveError(code, retrying) {
  if (code === 'SET_KAPALI' || code === 'OYUN_YOK') {
    const why = code === 'SET_KAPALI' ? 'Süre doldu.' : 'Yarışma değişti.';
    return why + (retrying ? ' İlk puan kaydını doğrulayamadık. Güncel sıralamayı ana sayfada görebilirsin.'
      : ' Bu tur sıralamaya kaydedilmedi.');
  }
  if (code === 'OTURUM_YOK') return 'Oturumun sona erdi. Yeniden giriş yap.';
  if (code === 'TESLIM_YOK') return 'Yarışma için ödevini teslim etmelisin.';
  return '';
}

// Puan isteği sonuçlanana kadar aynı altı yanıtı koru. Zaman aşımında
// uygulama aynı yanıtları yeniden göndermeyi veya dönmeyi sunar.
export function showCupSave(root, saved, error) {
  const status = root.querySelector('[data-role="save-status"]');
  if (!status) return;
  status.textContent = saved ? 'Puanın kaydedildi. Sınıf sıralaman aşağıda.' :
    error || 'Puanın kaydediliyor…';
  root.querySelectorAll('[data-action="exit"]').forEach(exit => { exit.disabled = !saved && !error; });
  const again = root.querySelector('[data-action="start-cup"]');
  if (again) again.hidden = !saved;
}

const boardWidth = 600;
const boardHeight = 330;
const start = { x: 300, y: 274 };
const gates = [100, 300, 500];
const gateHeight = 111;
const gateOpening = 85;
const positions = [6, 18, 30, 42, 54, 66, 78];

const players = [
  { name: 'Çam Pati', animal: 'Tilki', color: '#b85031', score: 7, note: 'Çam ağaçlarının arasında kızak sürmeyi seviyor.' },
  { name: 'Pofuduk', animal: 'Tavşan', color: '#734e95', score: 6, note: 'En sevdiği posta, arkadaşlarına gelen kartlar.' },
  { name: 'Kutup', animal: 'Ayı', color: '#297a7d', score: 5, note: 'Yola çıkmadan önce atkısını sıkıca sarıyor.' }
];
const rivals = [
  { name: 'Kar Pati', animal: 'Tilki', color: '#b85031', marks: [1, 2, 3, 4, 5] },
  { name: 'Zıp Zıp', animal: 'Tavşan', color: '#734e95', marks: [1, 3, 4, 6] },
  { name: 'Kutup Burun', animal: 'Ayı', color: '#297a7d', marks: [2, 3, 5, 6] },
  { name: 'Minik Fındık', animal: 'Sincap', color: '#48671f', marks: [1, 4, 5] }
];

const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

const sledArt = `<svg viewBox="0 0 80 80" aria-hidden="true" focusable="false">
  <ellipse cx="40" cy="63" rx="29" ry="8" fill="#23414d" opacity=".2"/>
  <path d="M12 56h49q9 0 11-9M12 65h47q11 0 14-10" fill="none" stroke="#254557" stroke-width="5" stroke-linecap="round"/>
  <path d="M22 50l-3 12m38-12-3 12" fill="none" stroke="#513b36" stroke-width="5"/>
  <path d="M17 50l10-12h35l-7 15H18z" fill="#c86638" stroke="#6b392d" stroke-width="3" stroke-linejoin="round"/>
  <rect x="22" y="18" width="36" height="26" rx="4" fill="#fbe2a4" stroke="#693d38" stroke-width="3" transform="rotate(-8 40 31)"/>
  <path d="M23 22l18 12 15-17" fill="none" stroke="#54393b" stroke-width="2.6" stroke-linejoin="round"/>
  <circle cx="41" cy="33" r="4" fill="#b83c53"/>
  <path d="M9 44h6M6 35h10" stroke="#5396a2" stroke-width="2.5" stroke-linecap="round"/>
</svg>`;

function animalArt(animal, color) {
  const ears = {
    'Tilki': '<path d="M11 25 9 8l17 10m12 0L55 8l-2 17" fill="currentColor" stroke="#24374b" stroke-width="3" stroke-linejoin="round"/>',
    'Tavşan': '<ellipse cx="21" cy="17" rx="7" ry="15" fill="currentColor" transform="rotate(-13 21 17)"/><ellipse cx="43" cy="17" rx="7" ry="15" fill="currentColor" transform="rotate(13 43 17)"/>',
    'Ayı': '<circle cx="13" cy="22" r="10" fill="currentColor"/><circle cx="51" cy="22" r="10" fill="currentColor"/>',
    'Sincap': '<path d="m13 26 3-17 11 12m10 0 11-12 3 17" fill="currentColor" stroke="#24374b" stroke-width="3" stroke-linejoin="round"/>',
    'Postacı': '<path d="M12 29V19a5 5 0 0 1 5-5h30a5 5 0 0 1 5 5v10" fill="currentColor"/><path d="M8 30h48" fill="none" stroke="#24374b" stroke-linecap="round" stroke-width="5"/>'
  };
  return `<svg class="snow-animal" viewBox="0 0 64 64" aria-hidden="true" focusable="false" style="color:${color}">
    <circle cx="32" cy="34" r="29" fill="#eaf4f4"/>
    ${ears[animal]}
    <path d="M8 38c0-14 11-22 24-22s24 8 24 22c0 11-11 20-24 20S8 49 8 38Z" fill="currentColor" stroke="#24374b" stroke-width="2.5"/>
    <path d="M12 39c8-5 16-2 20 4 4-6 12-9 20-4-2 9-9 15-20 15S14 48 12 39Z" fill="#fff1db"/>
    <path d="M22 32v2m20-2v2m-12 7h4" stroke="#24374b" stroke-width="3.5" stroke-linecap="round"/>
  </svg>`;
}

function boardArt(options) {
  const pine = (x, y, size) => `<g transform="translate(${x} ${y}) scale(${size})">
    <path d="M0 3v38" stroke="#4a5052" stroke-width="5" stroke-linecap="round"/>
    <path d="M-13 14 0-13l13 27H6l12 15H8l14 11h-44l14-11h-10L-6 14z" fill="#327479"/>
    <path d="M-10 9 0-13l9 19-8-2-4 5zM-15 27l8-10 5 3 7-3 9 10-13-3-4 4z" fill="#edfafa"/>
  </g>`;
  const trees = [[20, 98, 0.8], [28, 210, 1.0], [15, 274, 0.7], [579, 115, 0.7], [580, 206, 1.0], [586, 266, 0.7]];
  return `<svg data-role="board-art" viewBox="0 0 600 330" aria-hidden="true" focusable="false">
    <path d="M0 0h600v330H0z" fill="#cbe8f1"/>
    <path d="M0 75 65 31l60 51 58-40 55 28 67-43 67 38 64-24 61 39 50-38 53 31v56H0z" fill="#a9cfdf"/>
    <path d="M0 97q130-37 310-19 135 18 290-6v258H0z" fill="#eaf7f7"/>
    <path d="M0 233q75-27 182 0m245 0q101-29 173 0M0 298q102-19 177 3m229-2q101-25 194-3" fill="none" stroke="#b4d8e0" stroke-width="2"/>
    ${trees.map(tree => pine(...tree)).join('')}
    <path d="M300 270Q228 266 244 162Q208 137 100 114M300 270V114M300 270Q495 267 500 114" fill="none" stroke="#91c1ce" stroke-opacity=".67" stroke-width="3" stroke-dasharray="6 10"/>
    <ellipse cx="300" cy="276" rx="42" ry="29" fill="#d0edf0" stroke="#659aa9" stroke-width="2" stroke-dasharray="5 6"/>
    <g data-role="gates">${gates.map((x, index) => `<g data-gate="${index}" transform="translate(${x} 0)">
      <path d="M-85 49h170v62H-85z" fill="#f7ffff" opacity=".76"/>
      <path d="M-88 109V45Q-88 35-77 35H77Q88 35 88 45v64" fill="none" stroke="#28556b" stroke-width="10" stroke-linecap="round"/>
      <path d="M-88 102v-6m0-14v-6m0-14v-6m176 46v-6m0-14v-6m0-14v-6" fill="none" stroke="#f5ffff" stroke-width="5" stroke-linecap="round"/>
      <path d="M-55 103h110" stroke="#50929e" stroke-width="2" stroke-dasharray="5 5"/>
      <rect x="-84" y="52" width="168" height="35" rx="8" fill="#fffdf2" stroke="#28556b" stroke-width="2"/>
      <text x="0" y="70" text-anchor="middle" dominant-baseline="central" fill="#19384f" font-size="26" font-weight="800">${escape(options[index])}</text>
    </g>`).join('')}</g>
    <g data-role="obstacle">
      <ellipse cy="13" rx="22" ry="6" fill="#27475c" opacity=".2"/>
      <path d="M-21 10q0-9 9-10 1-13 11-13 8 0 11 8 12 1 12 15-16 6-43 0z" fill="#fff" stroke="#648b9c" stroke-width="2"/>
      <path d="M-15 7q5 1 9-2m15 1 5-1" fill="none" stroke="#afd1d9" stroke-width="2" stroke-linecap="round"/>
    </g>
  </svg>`;
}

function ranked(entrants) {
  const sorted = [...entrants].sort((a, b) => b.score - a.score);
  return sorted.map((player, index) => ({
    ...player,
    rank: sorted.findIndex(candidate => candidate.score === sorted[index].score) + 1,
    tied: sorted.filter(candidate => candidate.score === player.score).length > 1
  }));
}

function podium(entrants, action) {
  return `<ol class="snow-ranks">${ranked(entrants).map(player => {
    const info = `<span class="snow-place">${player.rank}.</span>
      ${animalArt(player.animal, player.color)}
      <span class="snow-rank-name"><strong>${escape(player.name)}</strong><small>${player.tied ? 'Eşit sıra' : escape(player.animal)}</small></span>
      <span class="snow-points">${player.score} puan</span>`;
    return `<li ${player.self ? 'class="snow-is-self"' : ''}>${action
      ? `<button type="button" data-action="${action}" data-profile="${player.profile}" aria-label="${escape(player.name)}, ${player.rank}. sıra${player.tied ? ' (eşit)' : ''}, ${player.score} puan. ${player.self ? 'Profilini aç' : 'Profili aç'}">${info}</button>`
      : info}</li>`;
  }).join('')}</ol>`;
}

export function mountSnow(app, veri, exit, report, live, fromHome = false, checkCup) {
  const backLabel = fromHome ? 'Ana sayfaya dön' : 'Sonuçlara dön';
  const game = veri.game;
  const cup = veri.cup;
  const gameGroups = Math.floor((game.length - 1) / 4);
  const self = { name: 'Sen', animal: 'Postacı', color: '#32607d', self: true, profile: 3 };
  const visiblePlayers = players.map((player, index) => ({ ...player, profile: index }));
  const root = document.createElement('section');
  root.className = 'snow';
  app.replaceChildren(root);

  let animation = 0;
  let activeDragCleanup = () => {};
  let group = 0;
  let round = 0;
  let gameScore = 0;
  let wrongGate = false;
  let practiceDone = false;
  let usePad = false;
  let cupIndex = 0;
  let cupScore = 0;
  let cupMisses = [];
  let picks = [];

  const go = (title, content, footer = '', meta = '') => {
    activeDragCleanup();
    activeDragCleanup = () => {};
    cancelAnimationFrame(animation);
    root.innerHTML = `<div class="snow-shell">
      <header class="snow-top"><span class="snow-route"><span aria-hidden="true">✳</span> Kış Rotası · ${veri.grade}. sınıf</span>
        <button type="button" class="snow-exit" data-action="exit">${backLabel}</button></header>
      <div class="snow-panel"><header class="snow-heading">${meta ? `<p class="snow-meta">${meta}</p>` : ''}
      <h2 tabindex="-1">${title}</h2></header>${content}</div>
      ${footer ? `<div class="snow-actions">${footer}</div>` : ''}
    </div>`;
    window.scrollTo(0, 0);
    root.querySelector('h2').focus({ preventScroll: true });
  };

  const button = (action, label, emphasis = false, hidden = false) => `<button type="button"${hidden ? ' hidden' : ''} class="snow-button${emphasis ? ' snow-primary' : ''}" data-action="${action}">${label}</button>`;
  const say = (container, message) => {
    if (container.textContent !== message) container.textContent = message;
  };

  function drawGame(practice) {
    const question = practice ? game[0] : game[1 + group * 4 + round];
    wrongGate = false;
    go('Kızak Postası', `${question.text.includes('\n') ? '<p class="snow-stem">'+escape(question.text.split('\n')[0])+'</p>' : ''}<p class="snow-question">${escape(question.text.split('\n').at(-1))}</p>
      <p class="snow-instructions" id="snow-drag-help">Kızağı tut ve doğru cevabın kapısına sürükle. Kardan tümseğin çevresinden dolaş.</p>
      <div class="snow-board">${boardArt(question.options)}
        <button type="button" class="snow-sled" data-role="sled" aria-label="Posta kızağı" aria-describedby="snow-key-help snow-gate-help">${sledArt}</button>
      </div>
      <p class="snow-instructions snow-key-help" id="snow-key-help">Klavye ile kızağı seç. Oklarla kapıya git, Enter’a bas.</p>
      <p class="snow-reader" id="snow-gate-help">Kapılar soldan sağa ${question.options.map(escape).join(', ')}.</p>
      <details class="snow-pad" ${usePad ? 'open' : ''}>
        <summary>Ekrandaki oklarla oyna</summary>
        <p class="snow-instructions">Soldan sağa kapılar: ${question.options.map(escape).join(' · ')}</p>
        <div role="group" aria-label="Kızak yönleri" class="snow-pad-row">
          ${[['ArrowLeft','Sola','←'],['ArrowUp','Yukarı','↑'],['ArrowDown','Aşağı','↓'],['ArrowRight','Sağa','→']].map(([key,label,icon])=>`<button type="button" data-key="${key}" aria-label="${label}" class="snow-button">${icon}</button>`).join('')}
          <button type="button" data-key="Enter" class="snow-button">Teslim et</button>
        </div>
      </details>
      <p class="snow-feedback" data-role="feedback" role="status"></p>
      <p class="snow-key-status" data-role="key-status" role="status" hidden></p>
      <div class="snow-actions snow-game-controls" data-role="game-controls" hidden></div>`,
    '', practice ? 'Puansız ısınma' : `Tur ${round + 1} / 4 · ${gameScore} puan`);

    const board = root.querySelector('.snow-board');
    const svg = root.querySelector('[data-role="board-art"]');
    const sled = root.querySelector('[data-role="sled"]');
    const obstacle = root.querySelector('[data-role="obstacle"]');
    const feedback = root.querySelector('[data-role="feedback"]');
    const controls = root.querySelector('[data-role="game-controls"]');
    const pad = root.querySelector('.snow-pad');
    pad.addEventListener('toggle', () => { if (pad.isConnected) usePad = pad.open; });
    const keyStatus = root.querySelector('[data-role="key-status"]');
    // Sürüklemeden sonraki ilk dokunuşta tarayıcı click üretmeyebilir.
    let tapStart = null;
    controls.addEventListener('touchstart', event => {
      const button = event.target.closest('button');
      const finger = event.touches[0];
      tapStart = button && event.touches.length === 1
        ? {button, id: finger.identifier, x: finger.clientX, y: finger.clientY} : null;
    }, {passive: true});
    controls.addEventListener('touchmove', event => {
      const finger = event.touches[0];
      if (!tapStart || event.touches.length !== 1 || Math.hypot(finger.clientX - tapStart.x, finger.clientY - tapStart.y) > 10) tapStart = null;
    }, {passive: true});
    controls.addEventListener('touchcancel', () => { tapStart = null; });
    controls.addEventListener('touchend', event => {
      const tap = tapStart;
      tapStart = null;
      const finger = event.changedTouches[0];
      if (!tap || !event.cancelable || event.touches.length || finger.identifier !== tap.id) return;
      if (!tap.button.contains(document.elementFromPoint(finger.clientX, finger.clientY))) return;
      event.preventDefault();
      tap.button.click();
    }, {passive: false});
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let position = { ...start };
    let mound = { x: 151, y: 190 };
    let direction = '';
    let input = '';
    let pointer = null;
    let grabbed = null;
    let touchGate = null;
    let finished = false;
    const startedAt = performance.now();

    function placeSled() {
      sled.style.left = `${position.x * 100 / boardWidth}%`;
      sled.style.top = `${position.y * 100 / boardHeight}%`;
    }

    function placeMound() {
      obstacle.setAttribute('transform', `translate(${mound.x} ${mound.y})`);
    }

    function animate(now) {
      if (!root.isConnected || finished) return;
      if (!reducedMotion.matches && input !== 'keyboard') {
        mound = { x: 154 + 39 * Math.sin((now - startedAt) / 1350), y: 190 };
        placeMound();
        if (pointer !== null && touchesMound(position)) {
          retry('Kar tümseğine değdin. Çevresinden dolaşarak tekrar dene.');
        }
      }
      animation = requestAnimationFrame(animate);
    }

    function releasePointer() {
      const previous = pointer;
      pointer = null;
      grabbed = null;
      touchGate = null;
      if (previous !== null && sled.hasPointerCapture(previous)) sled.releasePointerCapture(previous);
      sled.classList.remove('snow-grabbed');
    }

    function retry(message) {
      releasePointer();
      position = { ...start };
      direction = '';
      keyStatus.hidden = true;
      keyStatus.textContent = '';
      placeSled();
      say(feedback, message);
    }

    function selectedGate(point) {
      return gates.findIndex(x => Math.abs(point.x - x) <= gateOpening - 5);
    }

    function touchesMound(point) {
      return Math.hypot((point.x - mound.x) / 30, (point.y - mound.y) / 25) < 1;
    }

    function deliver(index) {
      if (finished) return;
      if (index !== question.answer) {
        wrongGate = true;
        retry(`Bu kapı doğru değil. ${question.why} Kızağı yeniden sür.`);
        return;
      }
      finished = true;
      releasePointer();
      cancelAnimationFrame(animation);
      sled.disabled = true;
      pad.hidden = true;
      keyStatus.hidden = true;
      keyStatus.textContent = '';
      position = { x: gates[index], y: 132 };
      placeSled();
      board.classList.add('snow-delivered');
      root.querySelector(`[data-gate="${index}"]`).classList.add('snow-gate-correct');
      if (practice) {
        practiceDone = true;
        say(feedback, `Posta ulaştı! ${question.why} Oyunda ilk doğru teslim 2, düzeltince 1 puan.`);
      } else {
        gameScore += wrongGate ? 1 : 2;
        root.querySelector('.snow-meta').textContent = `Tur ${round + 1} / 4 · ${gameScore} puan`;
        say(feedback, `Posta ulaştı! ${question.why} ${wrongGate ? '1 puan' : '2 puan'} kazandın.`);
      }
      controls.hidden = false;
      controls.innerHTML = practice ? button('start-game', 'Hazırım', true)
        : button('next-game', round === 3 ? 'Oyun sıramı gör' : 'Sonraki tur', true);
      if (input === 'keyboard') controls.querySelector('button').focus();
    }

    function move(target, useGate) {
      const from = position;
      const end = {
        x: Math.max(18, Math.min(boardWidth - 18, target.x)),
        y: Math.max(useGate ? 77 : 113, Math.min(boardHeight - 23, target.y))
      };
      const steps = Math.max(1, Math.ceil(Math.hypot(end.x - from.x, end.y - from.y) / 6));
      for (let step = 1; step <= steps; step++) {
        const point = { x: from.x + (end.x - from.x) * step / steps, y: from.y + (end.y - from.y) * step / steps };
        if (touchesMound(point)) {
          retry('Kar tümseğine değdin. Çevresinden dolaşarak tekrar dene.');
          return false;
        }
        if (useGate && point.y <= gateHeight) {
          const index = selectedGate(point);
          if (index >= 0 && input === 'touch') {
            // Sürüklemenin son olayını da aynı kızak alsın.
            touchGate = index;
            position = {x: gates[index], y: 109};
            placeSled();
          } else if (index >= 0) deliver(index);
          else retry('Bir kapıdan geçmedin. Kızağı kapının ortasına sür.');
          return false;
        }
      }
      position = end;
      placeSled();
      return true;
    }

    function pointFromPointer(event) {
      const box = svg.getBoundingClientRect();
      return { x: (event.clientX - box.left) * boardWidth / box.width, y: (event.clientY - box.top) * boardHeight / box.height };
    }

    sled.addEventListener('pointerdown', event => {
      if (pointer !== null || finished || !event.isPrimary || event.button !== 0) return;
      input = event.pointerType === 'touch' ? 'touch' : 'pointer';
      keyStatus.hidden = true;
      keyStatus.textContent = '';
      direction = '';
      const point = pointFromPointer(event);
      grabbed = { x: point.x - position.x, y: point.y - position.y };
      pointer = event.pointerId;
      sled.setPointerCapture(pointer);
      sled.classList.add('snow-grabbed');
    });

    sled.addEventListener('pointermove', event => {
      if (pointer !== event.pointerId || touchGate !== null) return;
      const point = pointFromPointer(event);
      move({ x: point.x - grabbed.x, y: point.y - grabbed.y }, true);
    });
    sled.addEventListener('pointerup', event => {
      if (pointer !== event.pointerId) return;
      if (touchGate !== null) deliver(touchGate);
      else retry('Posta henüz ulaşmadı. Kızağı kapıya kadar sür.');
    });
    sled.addEventListener('pointercancel', event => {
      if (pointer === event.pointerId) retry('Kızak başlangıçta. Yeniden deneyebilirsin.');
    });
    sled.addEventListener('lostpointercapture', event => {
      if (pointer === event.pointerId) retry('Kızak başlangıçta. Yeniden deneyebilirsin.');
    });
    activeDragCleanup = releasePointer;

    function steer(key, onScreen = false) {
      const arrows = { ArrowUp: [0, -22], ArrowDown: [0, 22], ArrowLeft: [-22, 0], ArrowRight: [22, 0] };
      if (finished || (key !== 'Enter' && !arrows[key])) return;
      const submit = onScreen ? 'Teslim et düğmesine bas.' : 'Enter’a bas.';
      if (pointer !== null) return;
      if (input !== 'keyboard') {
        input = 'keyboard';
        mound = { x: 151, y: 190 };
        placeMound();
      }
      keyStatus.hidden = false;
      const index = selectedGate(position);
      if (key === 'Enter') {
        if (position.y <= 119 && index >= 0) deliver(index);
        else say(keyStatus, `Oklarla bir kapının önüne git. Sonra ${submit}`);
        return;
      }
      const [horizontal, vertical] = arrows[key];
      if (!move({ x: position.x + horizontal, y: position.y + vertical }, false)) return;
      const gate = selectedGate(position);
      let message = '';
      if (position.y <= 119 && gate >= 0) message = `${question.options[gate]} kapısındasın. ${submit}`;
      else if (position.y <= 119) message = 'Kapıların arasındasın. Sağa veya sola git.';
      else if (Math.abs(position.x - mound.x) < 52 && position.y > mound.y && position.y < mound.y + 66) {
        message = 'Kar tümseği önde. Sağa veya sola git.';
      } else {
        const lane = position.x < 200 ? 'Sol' : position.x > 400 ? 'Sağ' : 'Orta';
        const depth = position.y < 158 ? 'kapılara yakın' : position.y < 231 ? 'yolun ortasında' : 'başlangıca yakın';
        message = `${lane} yol, ${depth}.`;
      }
      if (message !== direction) {
        direction = message;
        say(keyStatus, message);
      }
    }
    sled.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Enter'].includes(event.key)) return;
      event.preventDefault();
      steer(event.key);
    });
    pad.addEventListener('click', event => {
      const control = event.target.closest('[data-key]');
      if (control) steer(control.dataset.key, true);
    });

    placeSled();
    placeMound();
    animation = requestAnimationFrame(animate);
  }

  function gameResults() {
    go('Posta sırası', `<p class="snow-intro">Kızak Postası'nda ${gameScore} / 8 puan aldın. Arkadaş profillerini açabilirsin.</p>
      <p class="snow-note">Çam Pati, Pofuduk ve Kutup örnek oyunculardır.</p>
      ${podium([...visiblePlayers, { ...self, score: gameScore }], 'profile')}
      <div data-role="profile" hidden></div>`,
    button('repeat-game', 'Kızak Postası’nı tekrar oyna') + button('cup-intro', 'Bilgi Kupası’na geç', true));
  }

  function drawProfile(index) {
    const profile = index === 3 ? {
      ...self, score: gameScore, note: 'Dört posta turunu tamamladın.'
    } : visiblePlayers[index];
    if (!profile) return;
    const area = root.querySelector('[data-role="profile"]');
    area.className = 'snow-profile';
    area.hidden = false;
    area.innerHTML = `${animalArt(profile.animal, profile.color)}
      <div><h3 tabindex="-1">${escape(profile.name)}</h3><p>${escape(profile.note)} ${profile.score} oyun puanı.</p></div>
      ${button('close-profile', 'Kapat')}`;
    area.querySelector('h3').focus();
  }

  function drawCupIntro() {
    go('Bilgi Kupası', `<p class="snow-intro">Oyun puanın burada sayılmaz. Altı soruyu kendi hızında cevapla. Her doğru cevapta pistte bir adım ilerlersin.</p>
      <p class="snow-note">Pistte dört örnek oyuncu var. ${live ? 'Yarıştan sonra sınıfındaki en iyi puanlarınızı göreceksin.' : 'Bu denemede puanın kaydedilmez.'}</p>
      <div class="snow-rival-lineup">${rivals.map(rival => `<div>${animalArt(rival.animal, rival.color)}<strong>${escape(rival.name)}</strong></div>`).join('')}</div>`,
    button('start-cup', 'Yarışa başla', true));
  }

  function cupEntrants(answered) {
    return [{ ...self, score: cupScore }, ...rivals.map(rival => ({
      ...rival, score: rival.marks.filter(mark => mark <= answered).length
    }))];
  }

  function tracks(entrants) {
    return `<div class="snow-tracks" data-role="tracks" aria-label="Yarış pisti">${entrants.map((rival, index) => `
      <div class="snow-lane${rival.self ? ' snow-is-self' : ''}">
        <span class="snow-racer"><strong>${escape(rival.name)}</strong><small data-role="distance">${rival.score} / 6 adım</small></span>
        <div class="snow-track" aria-hidden="true">
          ${positions.map(position => `<i style="left:${position}%"></i>`).join('')}
          <span class="snow-finish"></span>
          <span class="snow-marker" data-racer="${index}" style="left:${positions[rival.score]}%">${animalArt(rival.animal, rival.color)}</span>
        </div>
      </div>`).join('')}</div>`;
  }

  function drawCupQuestion() {
    const question = cup[cupIndex];
    go('Bilgi Kupası', `${tracks(cupEntrants(cupIndex))}
      <div class="snow-cup-question">
        <p class="snow-question">${escape(question.text)}</p>
        ${question.data ? `<p class="snow-data">${escape(question.data)}</p>` : ''}
        <div class="snow-choices" role="group" aria-label="Cevap seçenekleri">${question.options.map((option, index) => `<button type="button" data-action="answer-cup" data-choice="${index}">${escape(option)}</button>`).join('')}</div>
        <p class="snow-feedback" data-role="cup-feedback" role="status"></p>
        <div class="snow-actions" data-role="cup-controls" hidden></div>
      </div>`, '', `Soru ${cupIndex + 1} / 6 · ${cupScore} puan`);
  }

  function cupAnswer(index) {
    const controls = root.querySelector('[data-role="cup-controls"]');
    if (!controls.hidden) return;
    const question = cup[cupIndex];
    picks.push(index);
    const correct = index === question.answer;
    if (correct) cupScore++;
    else cupMisses.push({ question, index });
    root.querySelectorAll('[data-choice]').forEach(choice => {
      choice.setAttribute('aria-disabled', 'true');
      if (+choice.dataset.choice === index) choice.classList.add(correct ? 'snow-cup-right' : 'snow-cup-wrong');
    });
    root.querySelector('.snow-meta').textContent = `Soru ${cupIndex + 1} / 6 · ${cupScore} puan`;
    const updatedRace = cupEntrants(cupIndex + 1);
    root.querySelectorAll('.snow-lane').forEach((lane, index) => {
      const entrant = updatedRace[index];
      lane.querySelector('[data-role="distance"]').textContent = `${entrant.score} / 6 adım`;
      lane.querySelector('.snow-marker').style.left = `${positions[entrant.score]}%`;
    });
    say(root.querySelector('[data-role="cup-feedback"]'), correct ? 'Doğru! Pistte bir adım ilerledin.' : 'Bu cevap doğru değil. Yarışın sonunda nedenini görebilirsin.');
    controls.hidden = false;
    controls.innerHTML = button('next-cup', cupIndex === 5 ? 'Yarış sonucunu gör' : 'Sonraki soru', true);
  }

  function cupResults() {
    go(live ? 'Kupa sonucun' : 'Kupa sırası', `<p class="snow-intro">Bu turda 6 sorudan ${cupScore} tanesini doğru cevapladın.</p>
      ${live ? '<p class="snow-note" data-role="save-status" role="status">Puanın kaydediliyor…</p>' : podium(cupEntrants(6))}
      ${cupMisses.length ? `<details class="snow-review" data-role="wrong-answers">
        <summary>Yanlış cevaplarımı incele (${cupMisses.length})</summary>
        <ol>${cupMisses.map(({ question, index }) => `<li><strong>${escape(question.text)}</strong>
          ${question.data ? `<p class="snow-data">${escape(question.data)}</p>` : ''}
          <p>Senin cevabın: ${escape(question.options[index])}<br>Doğru cevap: ${escape(question.options[question.answer])}</p>
          <p>${escape(question.why)}</p></li>`).join('')}</ol>
      </details>` : '<p class="snow-note">Altı soruyu da doğru cevapladın!</p>'}`,
    button('exit', backLabel) + button('start-cup', 'Yarışı tekrar oyna', true, live));
    if (live) showCupSave(root, false);
    report([...picks]);
  }

  root.addEventListener('click', async event => {
    const target = event.target.closest('[data-action]');
    if (!target || target.disabled || target.hidden || !root.contains(target) || target.getAttribute('aria-disabled') === 'true') return;
    if (live && ['cup-intro', 'start-cup'].includes(target.dataset.action)) {
      if (!checkCup || !await confirmCupEntry(target, checkCup) || !root.contains(target)) return;
    }
    switch (target.dataset.action) {
      case 'exit':
        activeDragCleanup();
        cancelAnimationFrame(animation);
        exit();
        break;
      case 'start-game':
        if (practiceDone) drawGame(false);
        break;
      case 'next-game':
        round++;
        if (round < 4) drawGame(false);
        else gameResults();
        break;
      case 'repeat-game':
        group = (group + 1) % gameGroups;
        round = 0;
        gameScore = 0;
        drawGame(false);
        break;
      case 'profile':
        drawProfile(+target.dataset.profile);
        break;
      case 'close-profile': {
        const area = root.querySelector('[data-role="profile"]');
        const opened = area.querySelector('h3').textContent;
        area.hidden = true;
        [...root.querySelectorAll('[data-action="profile"]')].find(entry => entry.querySelector('strong').textContent === opened)?.focus();
        break;
      }
      case 'cup-intro':
        drawCupIntro();
        break;
      case 'start-cup':
        picks = [];
        report(null);
        cupIndex = 0;
        cupScore = 0;
        cupMisses = [];
        drawCupQuestion();
        break;
      case 'answer-cup':
        cupAnswer(+target.dataset.choice);
        break;
      case 'next-cup':
        cupIndex++;
        if (cupIndex < 6) drawCupQuestion();
        else cupResults();
        break;
    }
  });

  drawGame(true);
  return () => {
    activeDragCleanup();
    cancelAnimationFrame(animation);
    root.remove();
  };
}
