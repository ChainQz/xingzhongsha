const state = {
  socket: null,
  room: null,
  heroes: [],
  cardDefs: {},
  selectedHeroId: null,
  selectedCardId: null
};

const els = {
  connection: document.querySelector("#connection"),
  roomCode: document.querySelector("#roomCode"),
  nameInput: document.querySelector("#nameInput"),
  codeInput: document.querySelector("#codeInput"),
  createBtn: document.querySelector("#createBtn"),
  joinBtn: document.querySelector("#joinBtn"),
  readyBtn: document.querySelector("#readyBtn"),
  heroesPanel: document.querySelector("#heroesPanel"),
  playersPanel: document.querySelector("#playersPanel"),
  statusLine: document.querySelector("#statusLine"),
  deckCount: document.querySelector("#deckCount"),
  discardCount: document.querySelector("#discardCount"),
  targetSelect: document.querySelector("#targetSelect"),
  passBtn: document.querySelector("#passBtn"),
  endTurnBtn: document.querySelector("#endTurnBtn"),
  cardDetail: document.querySelector("#cardDetail"),
  handPanel: document.querySelector("#handPanel"),
  logPanel: document.querySelector("#logPanel"),
  hintText: document.querySelector("#hintText")
};

connect();
bindEvents();

function connect() {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  state.socket = new WebSocket(`${protocol}://${location.host}`);

  state.socket.addEventListener("open", () => {
    els.connection.textContent = "已连接服务器";
  });

  state.socket.addEventListener("close", () => {
    els.connection.textContent = "连接已断开，请刷新页面";
  });

  state.socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.type === "welcome") {
      state.heroes = message.data.heroes;
      state.cardDefs = message.data.cardDefs;
      renderHeroes();
    } else if (message.type === "state") {
      state.room = message.data;
      state.heroes = message.data.heroes;
      state.cardDefs = message.data.cardDefs;
      render();
    } else if (message.type === "error") {
      alert(message.data.message);
    }
  });
}

function bindEvents() {
  els.createBtn.addEventListener("click", () => send("createRoom", { name: getName() }));
  els.joinBtn.addEventListener("click", () => send("joinRoom", { name: getName(), code: els.codeInput.value }));
  els.readyBtn.addEventListener("click", () => send("ready"));
  els.passBtn.addEventListener("click", () => send("pass"));
  els.endTurnBtn.addEventListener("click", () => send("endTurn"));
}

function render() {
  const room = state.room;
  const me = getMe();
  els.roomCode.textContent = room ? `房间 ${room.code}` : "未入房";
  els.deckCount.textContent = room?.deckCount ?? 0;
  els.discardCount.textContent = room?.discardCount ?? 0;
  els.readyBtn.disabled = !room || room.status !== "lobby" || !me?.heroId || me.ready;
  renderHeroes();
  renderTargets();
  renderPlayers();
  renderStatus();
  renderHand();
  renderLog();
}

function renderHeroes() {
  els.heroesPanel.innerHTML = "";
  const room = state.room;
  const me = getMe();
  for (const hero of state.heroes) {
    const card = document.createElement("article");
    card.className = "hero-card";
    if (me?.heroId === hero.id || state.selectedHeroId === hero.id) card.classList.add("selected");
    card.innerHTML = `
      <h3>${hero.name}</h3>
      <p>${hero.faction} · ${hero.gender} · 体力 ${hero.hp}</p>
      <div class="skill-list">${heroSkillText(hero)}</div>
    `;
    card.addEventListener("click", () => {
      state.selectedHeroId = hero.id;
      if (room && room.status === "lobby") send("chooseHero", { heroId: hero.id });
      renderHeroes();
    });
    els.heroesPanel.appendChild(card);
  }
}

function heroSkillText(hero) {
  if (!Array.isArray(hero.skills) || hero.skills.length === 0) {
    return `<p>${hero.text || "暂无技能"}</p>`;
  }
  return hero.skills.map((skill, index) => {
    if (typeof skill === "string") return `<p><strong>技能${index + 1}：${skill}</strong> ${hero.text || ""}</p>`;
    return `<p><strong>技能${index + 1}：${skill.name}</strong> ${skill.effect}</p>`;
  }).join("");
}

function renderTargets() {
  const previous = els.targetSelect.value;
  els.targetSelect.innerHTML = "";
  const room = state.room;
  if (!room) return;
  const me = getMe();
  for (const player of room.players) {
    if (!me || player.id === me.id || player.dead) continue;
    const option = document.createElement("option");
    option.value = player.id;
    option.textContent = `${player.seat}号 ${player.name}（${player.team}队）`;
    els.targetSelect.appendChild(option);
  }
  if ([...els.targetSelect.options].some((option) => option.value === previous)) {
    els.targetSelect.value = previous;
  }
}

function renderPlayers() {
  const room = state.room;
  els.playersPanel.innerHTML = "";
  if (!room) return;
  const orderedPlayers = [...room.players].sort((a, b) => {
    if (a.id === room.viewerId) return -1;
    if (b.id === room.viewerId) return 1;
    return a.seat - b.seat;
  });
  for (const player of orderedPlayers) {
    const card = document.createElement("article");
    card.className = `player-card team-${player.team.toLowerCase()}`;
    if (player.id === room.turnPlayerId) card.classList.add("active");
    if (player.id === room.viewerId) card.classList.add("me");
    if (player.dead) card.classList.add("dead");
    const hero = room.heroes.find((item) => item.id === player.heroId);
    const isMe = player.id === room.viewerId;
    card.innerHTML = `
      <div class="player-head">
        <div>
          <h3>${player.seat}号 ${player.name}${isMe ? "（你）" : ""}</h3>
          <div class="hero-title">${player.heroName || "未选角色"}</div>
        </div>
        <div class="team-mark">${player.team}队</div>
      </div>
      <div class="stat-strip">
        <span class="${player.hp <= 1 ? "warn" : ""}">体力 <strong>${player.hp || 0}/${player.maxHp || 0}</strong></span>
        ${player.shield ? `<span>护盾 <strong>${player.shield}</strong></span>` : ""}
        <span>手牌 <strong>${player.handCount}</strong></span>
        <span>${player.dead ? "阵亡" : player.ready ? "已准备" : "未准备"}</span>
        <span>${player.connected ? "在线" : "离线"}</span>
        ${player.id === room.turnPlayerId ? "<span>当前回合</span>" : ""}
        ${player.skipPlay ? '<span class="warn">跳过出牌</span>' : ""}
        ${player.ignoreDistance ? "<span>无视距离</span>" : ""}
      </div>
      <div class="player-skills">${hero ? compactSkillText(hero) : "<p>等待选择角色。</p>"}</div>
      ${isMe ? heroSkillButtons(player) : ""}
      <div class="compact-info">
        <div class="info-line"><b>装备</b><div class="equip-list">${equipmentText(player, isMe)}</div></div>
        <div class="info-line"><b>判定</b><div class="judge-list">${player.judges.length ? player.judges.map((item) => `<span class="judge">${item.name}</span>`).join("") : '<span class="empty">空</span>'}</div></div>
      </div>
    `;
    card.querySelectorAll("[data-unequip-slot]").forEach((button) => {
      button.addEventListener("click", () => send("unequip", { slot: button.dataset.unequipSlot }));
    });
    card.querySelectorAll("[data-equipment-skill]").forEach((button) => {
      button.addEventListener("click", () => send("useEquipmentSkill", {
        skill: button.dataset.equipmentSkill,
        targetId: els.targetSelect.value
      }));
    });
    card.querySelectorAll("[data-hero-skill]").forEach((button) => {
      button.addEventListener("click", () => send("useHeroSkill", {
        skill: button.dataset.heroSkill,
        targetId: els.targetSelect.value
      }));
    });
    els.playersPanel.appendChild(card);
  }
}

function heroSkillButtons(player) {
  const canAct = state.room?.status === "playing" && !state.room.pending && state.room.turnPlayerId === state.room.viewerId && !player.skipPlay;
  const buttons = [];
  if (player.heroId === "huizhang") buttons.push(["gaowanhui", "高玩会", canAct && !player.usedGaowanhui]);
  if (player.heroId === "wangliang") buttons.push(["beiliya", "贝利亚不死", canAct && !player.usedBeiliya && player.hp < player.maxHp]);
  if (player.heroId === "chouchou") buttons.push(["gongniu", "你看公牛吗", canAct && !player.usedGongniu]);
  if (!buttons.length) return "";
  return `<div class="hero-actions">${buttons.map(([skill, label, enabled]) => `<button type="button" data-hero-skill="${skill}" ${enabled ? "" : "disabled"}>${label}</button>`).join("")}</div>`;
}

function compactSkillText(hero) {
  if (!Array.isArray(hero.skills) || hero.skills.length === 0) return `<p>${hero.text || "暂无技能"}</p>`;
  return hero.skills.map((skill, index) => {
    if (typeof skill === "string") return `<p><strong>技能${index + 1}：${skill}</strong>${hero.text ? ` ${hero.text}` : ""}</p>`;
    return `<p><strong>技能${index + 1}：${skill.name}</strong> ${skill.effect}</p>`;
  }).join("");
}

function equipmentText(player, isMe) {
  const e = player.equipment;
  const canUnequip = isMe && state.room?.status === "playing" && !state.room.pending && state.room.turnPlayerId === state.room.viewerId;
  const rows = [
    ["weapon", "武器", e.weapon, e.weapon?.range ? `范围${e.weapon.range}` : ""],
    ["armor", "防具", e.armor, ""],
    ["plusMount", "+1马", e.plusMount, ""],
    ["minusMount", "-1马", e.minusMount, ""]
  ];
  return rows.map(([slot, label, card, extra]) => {
    if (!card) return `<div class="equip empty"><span>${label}</span><strong>空</strong></div>`;
    return `
      <div class="equip">
        <span>${label}</span>
        <strong>${card.name}${extra ? ` · ${extra}` : ""}</strong>
        ${isMe ? equipmentButtons(card, slot, canUnequip) : ""}
      </div>
    `;
  }).join("");
}

function equipmentButtons(card, slot, canUnequip) {
  const skillEnabled = canUseEquipmentSkill(card);
  const skillLabel = equipmentSkillLabel(card);
  const skillButton = skillLabel ? `<button type="button" data-equipment-skill="${card.kind}" ${skillEnabled ? "" : "disabled"}>${skillLabel}</button>` : "";
  return `
    <div class="equip-actions">
      ${skillButton}
      <button type="button" data-unequip-slot="${slot}" ${canUnequip ? "" : "disabled"}>卸下</button>
    </div>
  `;
}

function equipmentSkillLabel(card) {
  if (card.kind === "shedouluo") return "发动";
  if (card.kind === "wanggenmp3") return "发动";
  if (card.kind === "yaqian") return "发动";
  return "";
}

function canUseEquipmentSkill(card) {
  const room = state.room;
  if (!room || room.status !== "playing") return false;
  if (card.kind === "shedouluo") return !room.pending && room.turnPlayerId === room.viewerId;
  if (card.kind === "wanggenmp3") return room.pending?.type === "wanggenmp3" && room.pending.sourceId === room.viewerId;
  if (card.kind === "yaqian") return room.pending?.type === "yaqian" && room.pending.sourceId === room.viewerId;
  return false;
}

function renderStatus() {
  const room = state.room;
  const me = getMe();
  if (!room) {
    els.statusLine.textContent = "创建或加入房间后开始。";
    els.passBtn.disabled = true;
    els.endTurnBtn.disabled = true;
    return;
  }

  if (room.status === "lobby") {
    els.statusLine.textContent = `等待玩家入座并准备：${room.players.length}/4。座位 1&3 对 2&4。`;
  } else if (room.status === "finished") {
    els.statusLine.textContent = `${room.winnerTeam} 队获胜。`;
  } else if (room.pending) {
    els.statusLine.textContent = pendingText(room);
  } else {
    const current = room.players.find((player) => player.id === room.turnPlayerId);
    els.statusLine.textContent = `当前回合：${current?.seat}号 ${current?.name}`;
  }

  els.passBtn.disabled = !canPass(room, me);
  els.endTurnBtn.disabled = room.status !== "playing" || room.pending || room.turnPlayerId !== room.viewerId;
  els.hintText.textContent = hintText(room, me);
}

function pendingText(room) {
  const p = room.pending;
  if (p.type === "delayNullify") {
    const target = room.players.find((player) => player.id === p.targetId);
    return `${target?.name} 的南亭烧烤即将判定，任意角色可打出周大伏取消。`;
  }
  if (p.type === "wanggenmp3") {
    const source = room.players.find((player) => player.id === p.sourceId);
    return `${source?.name} 可发动王亮mp3，或放弃。`;
  }
  if (p.type === "yaqian") {
    const source = room.players.find((player) => player.id === p.sourceId);
    return `${source?.name} 可发动牙签，或放弃。`;
  }
  if (p.type === "dodge") {
    const target = room.players.find((player) => player.id === p.targetId);
    return `等待 ${target?.name} 打出黄荣（${p.paid}/${p.required}）。`;
  }
  if (p.type === "duel") {
    const target = room.players.find((player) => player.id === p.currentId);
    return `举杯邀明月：等待 ${target?.name} 打出欧阳锋。`;
  }
  if (p.type === "multi") {
    const target = room.players.find((player) => player.id === p.targets[p.index]);
    return `${p.reason}：等待 ${target?.name} 响应。`;
  }
  if (p.type === "dying") {
    const target = room.players.find((player) => player.id === p.targetId);
    return `${target?.name} 濒死，所有玩家可使用青救援。`;
  }
  return "等待响应。";
}

function canPass(room, me) {
  if (!room?.pending || !me || me.dead) return false;
  const p = room.pending;
  if (p.type === "delayNullify") return !p.passIds.includes(me.id);
  if (p.type === "wanggenmp3") return p.sourceId === me.id;
  if (p.type === "yaqian") return p.sourceId === me.id;
  if (p.type === "dying") return !p.passIds.includes(me.id);
  if (p.type === "dodge") return p.targetId === me.id;
  if (p.type === "duel") return p.currentId === me.id;
  if (p.type === "multi") return p.targets[p.index] === me.id;
  return false;
}

function hintText(room, me) {
  if (!room) return "先创建或加入房间。";
  if (room.status === "lobby") return "选择角色后点击准备，满 4 人自动开局。";
  if (room.pending?.type === "delayNullify") return "有周大伏时可点击手牌使用；否则点击放弃/不响应。";
  if (room.pending?.type === "wanggenmp3" || room.pending?.type === "yaqian") return "轮到你决定是否发动装备技能，可点装备区的发动按钮或放弃。";
  if (room.pending?.type === "dying") return "手里有青时点击青救援；否则点放弃。";
  if (room.pending) return "轮到你响应时，点击对应手牌；没有就点击放弃/不响应。";
  if (room.turnPlayerId === me?.id) return "先选择目标，再点击手牌使用。装备牌不需要目标。";
  return "等待其他玩家行动。";
}

function renderHand() {
  const me = getMe();
  els.handPanel.innerHTML = "";
  if (!me || me.hand.length === 0) {
    els.handPanel.textContent = "暂无手牌。";
    els.cardDetail.textContent = "暂无手牌。";
    return;
  }
  const selected = me.hand.find((card) => card.id === state.selectedCardId) || me.hand[0];
  state.selectedCardId = selected.id;
  renderCardDetail(selected);
  for (const card of me.hand) {
    const item = document.createElement("div");
    item.className = `card ${card.type}`;
    if (card.id === state.selectedCardId) item.classList.add("selected");
    item.innerHTML = `
      <button class="card-face" type="button">
        <strong>${card.name}</strong>
        <span>${card.suitSymbol}${card.rank}</span>
        <span>${cardLabel(card)}</span>
      </button>
      <div class="card-actions">
        <button type="button" data-action="play">使用</button>
        <button type="button" data-action="discard">弃置</button>
      </div>
    `;
    item.querySelector(".card-face").addEventListener("click", () => {
      state.selectedCardId = card.id;
      renderHand();
    });
    item.querySelector('[data-action="play"]').addEventListener("click", () => {
      state.selectedCardId = card.id;
      send("playCard", { cardId: card.id, targetId: els.targetSelect.value });
    });
    item.querySelector('[data-action="discard"]').addEventListener("click", () => {
      state.selectedCardId = card.id;
      send("discardCard", { cardId: card.id });
    });
    els.handPanel.appendChild(item);
  }
}

function renderCardDetail(card) {
  const def = state.cardDefs[card.kind] || {};
  els.cardDetail.innerHTML = `
    <strong>${card.name}</strong>
    <span>${card.suitSymbol}${card.rank} · ${cardLabel(card)}</span>
    <p>${def.effect || "暂无效果说明。"}</p>
  `;
}

function cardLabel(card) {
  if (card.type === "equipment") {
    if (card.slot === "weapon") return `武器 范围${card.range}`;
    if (card.slot === "armor") return "防具";
    if (card.slot === "plusMount") return "+1马";
    if (card.slot === "minusMount") return "-1马";
  }
  if (card.type === "trick") return "锦囊";
  return "基础";
}

function renderLog() {
  const room = state.room;
  els.logPanel.innerHTML = "";
  for (const item of room?.log || []) {
    const li = document.createElement("li");
    li.textContent = item;
    els.logPanel.appendChild(li);
  }
  els.logPanel.scrollTop = els.logPanel.scrollHeight;
}

function getMe() {
  return state.room?.players.find((player) => player.id === state.room.viewerId);
}

function getName() {
  return els.nameInput.value.trim() || "玩家";
}

function send(type, data = {}) {
  if (!state.socket || state.socket.readyState !== WebSocket.OPEN) {
    alert("服务器尚未连接。");
    return;
  }
  state.socket.send(JSON.stringify({ type, data }));
}
