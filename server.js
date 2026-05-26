const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3200);
const PUBLIC_DIR = path.join(__dirname, "public");

const rooms = new Map();
const sockets = new Map();

const HEROES = [
  {
    id: "tengchao",
    name: "滕超",
    faction: "学生",
    gender: "女",
    hp: 4,
    skills: [
      { name: "雌雄同体", effect: "欧阳锋可以当黄荣，黄荣可以当欧阳锋。" }
    ],
    text: "欧阳锋可以当黄荣，黄荣可以当欧阳锋。"
  },
  {
    id: "leidianfawang",
    name: "雷电法王",
    faction: "老师",
    gender: "男",
    hp: 3,
    skills: [
      { name: "杨永信", effect: "自己回合开始，可以进行一次判定，如果牌堆上第一张牌为黑桃，则可获得一张杨永军。" }
    ],
    text: "回合开始判定，若为黑桃，获得一张杨永军。"
  },
  {
    id: "qiaodan",
    name: "乔丹",
    faction: "学生",
    gender: "男",
    hp: 4,
    skills: [
      { name: "肘击", effect: "出牌阶段可以出无限张欧阳锋。" }
    ],
    text: "出牌阶段可以使用无限张欧阳锋。"
  },
  {
    id: "zhouming",
    name: "周明",
    faction: "学生",
    gender: "男",
    hp: 4,
    skills: [
      { name: "甲亢", effect: "每回合开始前，可以进行一次花色判定，如果牌堆上第一张牌是红桃，则该回合无视距离限制；若连续成功两回合，则可额外恢复一格体力。" }
    ],
    text: "回合开始判定红桃成功则本回合无视距离，连续两次成功回复 1 点体力。"
  },
  {
    id: "huizhang",
    name: "会长",
    faction: "学生",
    gender: "男",
    hp: 3,
    skills: [
      { name: "黑丝", effect: "每回合可以多摸 2 张牌。" },
      { name: "高玩会", effect: "出牌阶段限一次，判定为黑色牌时，随机获得一名角色的一张手牌。" }
    ],
    text: "摸牌阶段额外摸 2 张；出牌阶段可发动高玩会。"
  },
  {
    id: "chengkaihua",
    name: "成开华",
    faction: "老师",
    gender: "男",
    hp: 2,
    skills: [
      { name: "师娘", effect: "成开华持有手牌数不受限。" },
      { name: "金牌教练", effect: "对学生阵营的玩家使用欧阳锋，不受距离和防御牌效果限制，且学生要出两张黄荣才可成功抵御。" }
    ],
    text: "手牌无上限；对学生使用欧阳锋无视距离和防具，且需两张黄荣抵消。"
  },
  {
    id: "wangliang",
    name: "王亮",
    faction: "学生",
    gender: "男",
    hp: 3,
    skills: [
      { name: "黑人血统", effect: "任意黑桃牌可以当欧阳锋，任意黑色牌可以当黄荣。" },
      { name: "贝利亚不死", effect: "出牌阶段限一次，弃置两张黑色手牌，回复 1 点体力。" },
      { name: "还我mp3", effect: "不能装备防具，武器只能装备王亮mp3。" }
    ],
    text: "黑桃当欧阳锋，黑色当黄荣；可弃两张黑色手牌回血；装备受限。"
  },
  {
    id: "furen",
    name: "夫人",
    faction: "学生",
    gender: "女",
    hp: 3,
    skills: [
      { name: "将军夫人", effect: "友方周明在夫人存活时无视距离；夫人阵亡后友方周明无限使用欧阳锋。若周明为敌方，夫人免疫周明造成的伤害。" },
      { name: "M女士", effect: "夫人可以对友方使用青，夫人与目标各回复 1 点体力，并给目标 1 点护盾，护盾到夫人下次摸牌时解除。" }
    ],
    text: "联动周明；可用青支援友方并给护盾。"
  },
  {
    id: "chouchou",
    name: "chouchou",
    faction: "学生",
    gender: "男",
    hp: 3,
    skills: [
      { name: "小学生", effect: "受到锦囊牌负面效果时判定，若为红桃，免疫此次效果。" },
      { name: "你看公牛吗", effect: "出牌阶段限一次，判定为黑桃时，随机获得一名女性角色的一张手牌。" }
    ],
    text: "红桃判定免疫锦囊负面效果；可发动你看公牛吗。"
  }
];

const CARD_DEFS = {
  ouyangfeng: { name: "欧阳锋", type: "basic", basic: "attack" },
  huangrong: { name: "黄荣", type: "basic", basic: "dodge" },
  liqing: { name: "青", type: "basic", basic: "heal" },
  fengziquqian: { name: "冯子取钱", type: "trick", trick: "draw2" },
  chunikunba: { name: "除你坤巴", type: "trick", trick: "discard" },
  rangwokankan: { name: "让我看看", type: "trick", trick: "gain" },
  jubeiyaomingyue: { name: "举杯邀明月", type: "trick", trick: "duel" },
  zhuxun: { name: "诸巡", type: "trick", trick: "aoeAttack" },
  zhangxiaohui: { name: "章校徽", type: "trick", trick: "aoeDodge" },
  tangguochaotian: { name: "糖果超甜", type: "trick", trick: "healAll" },
  jinitamei: { name: "鸡你太美", type: "trick", trick: "shareDraw" },
  xiangnvsheng: { name: "想女生", type: "trick", trick: "stealWeapon" },
  zhoudafu: { name: "周大伏", type: "trick", trick: "nullify" },
  nantingshaokao: { name: "南亭烧烤", type: "trick", trick: "delaySkip" },
  yangyongjun: { name: "杨永军", type: "trick", trick: "delayLightning" },
  zhuxunzuipao: { name: "诸巡嘴炮", type: "equipment", slot: "weapon", range: 1 },
  tengchaoWeapon: { name: "滕超", type: "equipment", slot: "weapon", range: 2 },
  xiaogeshenli: { name: "骁哥神力", type: "equipment", slot: "weapon", range: 2 },
  yaqian: { name: "牙签", type: "equipment", slot: "weapon", range: 2 },
  tiaojiani: { name: "条件逆天", type: "equipment", slot: "weapon", range: 3 },
  shedouluo: { name: "舌斗罗", type: "equipment", slot: "weapon", range: 3 },
  wanggenmp3: { name: "王亮mp3", type: "equipment", slot: "weapon", range: 3 },
  chain: { name: "Chain", type: "equipment", slot: "weapon", range: 5 },
  cba: { name: "CBA", type: "equipment", slot: "armor" },
  fuzhaoyan: { name: "伏昭延", type: "equipment", slot: "armor" },
  gexin: { name: "腾冲", type: "equipment", slot: "plusMount" },
  zhoumingMount: { name: "周明", type: "equipment", slot: "minusMount" }
};

const CARD_EFFECTS = {
  ouyangfeng: "出牌阶段对攻击范围内的一名其他角色造成 1 点伤害，目标可打出黄荣抵消。每回合默认限用 1 张。",
  huangrong: "当你受到欧阳锋攻击时，可以打出此牌抵消。",
  liqing: "出牌阶段对自己使用，回复 1 点体力；夫人可对友方使用并添加护盾；濒死时可救援任意濒死角色。",
  fengziquqian: "出牌阶段对自己使用，从牌堆摸 2 张牌。",
  chunikunba: "出牌阶段对一名其他角色使用，随机弃置其一张手牌或装备。",
  rangwokankan: "出牌阶段对一名其他角色使用，随机获得其一张手牌或装备。",
  jubeiyaomingyue: "对一名其他角色使用，由目标开始双方轮流打出欧阳锋，先不能打出者受到 1 点伤害。",
  zhuxun: "对所有其他存活角色使用，每名目标需打出欧阳锋，否则受到 1 点伤害。",
  zhangxiaohui: "对所有其他存活角色使用，每名目标需打出黄荣，否则受到 1 点伤害。",
  tangguochaotian: "所有存活角色各回复 1 点体力。",
  jinitamei: "亮出等同于存活角色数的牌，当前版本按行动顺序自动各获得 1 张。",
  xiangnvsheng: "对装备有武器的一名其他角色使用，当前版本简化为直接获得其武器。",
  zhoudafu: "在响应窗口打出，抵消当前待处理效果。v2.0 暂按当前效果抵消处理。",
  nantingshaokao: "置入目标判定区；目标回合判定，若不为红桃，则跳过出牌阶段。",
  yangyongjun: "置入自己的判定区；判定为黑桃 2-9 时受到 3 点雷电伤害，否则移动给下一名存活角色。",
  zhuxunzuipao: "武器，攻击范围 1。出牌阶段可使用的欧阳锋无数量限制。",
  tengchaoWeapon: "武器，攻击范围 2。对异性角色使用欧阳锋时，令其随机弃一张手牌；若无手牌，你摸 1 张。",
  xiaogeshenli: "武器，攻击范围 2。使用欧阳锋时无视目标防具。",
  yaqian: "武器，攻击范围 2。造成伤害时若目标有牌，可改为弃置其两张牌。",
  tiaojiani: "武器，攻击范围 3。欧阳锋被黄荣抵消后，若还有欧阳锋，可立即追加一次。",
  shedouluo: "武器，攻击范围 3。可将两张手牌当一张欧阳锋使用。",
  wanggenmp3: "武器，攻击范围 3。欧阳锋被抵消后，可弃两张手牌令其仍造成伤害。",
  chain: "武器，攻击范围 5。欧阳锋造成伤害时，可弃置目标装备区的一匹坐骑。",
  cba: "防具。需要打出黄荣时可判定，若为红色，视为打出黄荣。",
  fuzhaoyan: "防具。黑色欧阳锋对你无效。",
  gexin: "+1 马。其他角色计算与你的距离时 +1。",
  zhoumingMount: "-1 马。你计算与其他角色的距离时 -1。"
};

const COUNTS = [
  ["ouyangfeng", 30],
  ["huangrong", 15],
  ["liqing", 8],
  ["fengziquqian", 4],
  ["chunikunba", 6],
  ["rangwokankan", 5],
  ["jubeiyaomingyue", 3],
  ["zhuxun", 3],
  ["zhangxiaohui", 1],
  ["tangguochaotian", 1],
  ["jinitamei", 2],
  ["xiangnvsheng", 2],
  ["zhoudafu", 4],
  ["nantingshaokao", 3],
  ["yangyongjun", 2],
  ["zhuxunzuipao", 2],
  ["tengchaoWeapon", 1],
  ["xiaogeshenli", 1],
  ["yaqian", 1],
  ["tiaojiani", 1],
  ["shedouluo", 1],
  ["wanggenmp3", 1],
  ["chain", 1],
  ["cba", 2],
  ["fuzhaoyan", 1],
  ["gexin", 4],
  ["zhoumingMount", 3]
];

const SUITS = [
  { id: "heart", name: "红桃", symbol: "♥", color: "red" },
  { id: "diamond", name: "方块", symbol: "♦", color: "red" },
  { id: "spade", name: "黑桃", symbol: "♠", color: "black" },
  { id: "club", name: "梅花", symbol: "♣", color: "black" }
];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const DECK_SPEC = [
  ["spade", "A", ["jubeiyaomingyue", "yangyongjun"]],
  ["spade", "2", ["tengchaoWeapon", "yaqian", "cba"]],
  ["spade", "3", ["chunikunba", "rangwokankan"]],
  ["spade", "4", ["chunikunba", "rangwokankan"]],
  ["spade", "5", ["tiaojiani", "zhoumingMount"]],
  ["spade", "6", ["xiaogeshenli", "nantingshaokao"]],
  ["spade", "7", ["ouyangfeng", "zhuxun"]],
  ["spade", "8", ["ouyangfeng", "ouyangfeng"]],
  ["spade", "9", ["ouyangfeng", "ouyangfeng"]],
  ["spade", "10", ["ouyangfeng", "ouyangfeng"]],
  ["spade", "J", ["rangwokankan", "zhoudafu"]],
  ["spade", "Q", ["chunikunba", "shedouluo"]],
  ["spade", "K", ["zhuxun", "gexin"]],
  ["heart", "A", ["zhangxiaohui", "tangguochaotian"]],
  ["heart", "2", ["huangrong", "huangrong"]],
  ["heart", "3", ["liqing", "jinitamei"]],
  ["heart", "4", ["liqing", "jinitamei"]],
  ["heart", "5", ["chain"]],
  ["heart", "6", ["liqing", "nantingshaokao"]],
  ["heart", "7", ["liqing", "fengziquqian"]],
  ["heart", "8", ["liqing", "fengziquqian"]],
  ["heart", "9", ["liqing", "fengziquqian"]],
  ["heart", "10", ["ouyangfeng", "ouyangfeng"]],
  ["heart", "J", ["ouyangfeng", "fengziquqian"]],
  ["heart", "Q", ["liqing", "chunikunba", "yangyongjun"]],
  ["heart", "K", ["huangrong", "gexin", "zhoumingMount"]],
  ["club", "A", ["jubeiyaomingyue", "zhuxunzuipao"]],
  ["club", "2", ["ouyangfeng", "cba", "fuzhaoyan"]],
  ["club", "3", ["ouyangfeng", "chunikunba"]],
  ["club", "4", ["ouyangfeng", "chunikunba"]],
  ["club", "5", ["ouyangfeng", "gexin"]],
  ["club", "6", ["ouyangfeng", "nantingshaokao"]],
  ["club", "7", ["ouyangfeng", "ouyangfeng"]],
  ["club", "8", ["ouyangfeng", "ouyangfeng"]],
  ["club", "9", ["ouyangfeng", "ouyangfeng"]],
  ["club", "10", ["ouyangfeng", "ouyangfeng"]],
  ["club", "J", ["ouyangfeng"]],
  ["club", "Q", ["xiangnvsheng", "zhoudafu"]],
  ["club", "K", ["xiangnvsheng", "zhoudafu"]],
  ["diamond", "A", ["jubeiyaomingyue", "zhuxunzuipao"]],
  ["diamond", "2", ["huangrong", "huangrong"]],
  ["diamond", "3", ["huangrong", "huangrong"]],
  ["diamond", "4", ["huangrong", "rangwokankan"]],
  ["diamond", "5", ["huangrong", "rangwokankan", "wanggenmp3", "zhoumingMount"]],
  ["diamond", "6", ["ouyangfeng", "huangrong"]],
  ["diamond", "7", ["ouyangfeng", "huangrong"]],
  ["diamond", "8", ["ouyangfeng", "huangrong"]],
  ["diamond", "9", ["ouyangfeng", "huangrong"]],
  ["diamond", "10", ["ouyangfeng", "liqing"]],
  ["diamond", "J", ["huangrong"]],
  ["diamond", "Q", ["huangrong", "zhoudafu"]],
  ["diamond", "K", ["ouyangfeng", "gexin"]]
];

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8"
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, `http://${req.headers.host}`).pathname);
  const requested = urlPath === "/" ? "/index.html" : urlPath;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requested));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream" });
    res.end(data);
  });
});

server.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
  socket.write(["HTTP/1.1 101 Switching Protocols", "Upgrade: websocket", "Connection: Upgrade", `Sec-WebSocket-Accept: ${accept}`, "", ""].join("\r\n"));
  const client = { id: crypto.randomUUID(), socket, roomCode: null, playerId: null, name: "玩家" };
  sockets.set(client.id, client);
  socket.on("data", (chunk) => handleSocketData(client, chunk));
  socket.on("close", () => disconnect(client));
  socket.on("error", () => disconnect(client));
  send(client, "welcome", { clientId: client.id, heroes: HEROES, cardDefs: publicCardDefs() });
});

server.listen(PORT, () => {
  console.log(`兴中杀v2.0 running at http://localhost:${PORT}`);
});

function handleSocketData(client, chunk) {
  let text;
  try {
    text = decodeFrame(chunk);
  } catch {
    client.socket.destroy();
    return;
  }
  if (!text) return;
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    send(client, "error", { message: "消息格式错误。" });
    return;
  }
  try {
    dispatch(client, payload.type, payload.data || {});
  } catch (error) {
    send(client, "error", { message: error.message });
  }
}

function dispatch(client, type, data) {
  if (type === "createRoom") createRoom(client, data);
  else if (type === "joinRoom") joinRoom(client, data);
  else if (type === "chooseHero") chooseHero(client, data);
  else if (type === "ready") ready(client);
  else if (type === "playCard") playCard(client, data);
  else if (type === "discardCard") discardCard(client, data);
  else if (type === "unequip") unequip(client, data);
  else if (type === "useEquipmentSkill") useEquipmentSkill(client, data);
  else if (type === "useHeroSkill") useHeroSkill(client, data);
  else if (type === "pass") pass(client);
  else if (type === "endTurn") endTurn(client);
  else send(client, "error", { message: "未知操作。" });
}

function createRoom(client, data) {
  leaveRoom(client);
  const code = createRoomCode();
  const room = {
    code,
    status: "lobby",
    players: [],
    deck: [],
    discard: [],
    turnPlayerId: null,
    pending: null,
    winnerTeam: null,
    log: []
  };
  rooms.set(code, room);
  addPlayer(room, client, data.name);
  broadcastRoom(room);
}

function joinRoom(client, data) {
  leaveRoom(client);
  const code = String(data.code || "").trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) throw new Error("房间不存在。");
  if (room.players.length >= 4) throw new Error("房间已满。");
  if (room.status !== "lobby") throw new Error("牌局已经开始。");
  addPlayer(room, client, data.name);
  broadcastRoom(room);
}

function addPlayer(room, client, name) {
  const seat = room.players.length + 1;
  client.roomCode = room.code;
  client.playerId = crypto.randomUUID();
  client.name = cleanName(name) || `玩家${seat}`;
  room.players.push({
    id: client.playerId,
    clientId: client.id,
    name: client.name,
    seat,
    team: seat % 2 === 1 ? "A" : "B",
    connected: true,
    ready: false,
    heroId: null,
    heroName: null,
    faction: "",
    gender: "",
    maxHp: 0,
    hp: 0,
    dead: false,
    hand: [],
    equipment: { weapon: null, armor: null, plusMount: null, minusMount: null },
    judges: [],
    shaUsed: 0,
    skipPlay: false,
    ignoreDistance: false,
    zhoumingStreak: 0,
    usedGaowanhui: false,
    usedBeiliya: false,
    usedGongniu: false,
    shield: 0,
    shieldSources: []
  });
  room.log.push(`${client.name} 坐上 ${seat} 号位，加入 ${seat % 2 === 1 ? "A" : "B"} 队。`);
}

function chooseHero(client, data) {
  const { room, player } = getContext(client);
  if (room.status !== "lobby") throw new Error("牌局已开始。");
  const hero = HEROES.find((item) => item.id === data.heroId);
  if (!hero) throw new Error("角色不存在。");
  player.heroId = hero.id;
  player.heroName = hero.name;
  player.faction = hero.faction;
  player.gender = hero.gender;
  player.maxHp = hero.hp;
  player.hp = hero.hp;
  player.ready = false;
  room.log.push(`${player.name} 选择了 ${hero.name}。`);
  broadcastRoom(room);
}

function ready(client) {
  const { room, player } = getContext(client);
  if (room.status !== "lobby") return;
  if (!player.heroId) throw new Error("请先选择角色。");
  if (player.ready) return;
  player.ready = true;
  room.log.push(`${player.name} 已准备。`);
  if (room.players.length === 4 && room.players.every((item) => item.ready)) startGame(room);
  broadcastRoom(room);
}

function startGame(room) {
  room.status = "playing";
  room.deck = shuffle(createDeck());
  room.discard = [];
  room.pending = null;
  room.winnerTeam = null;
  for (const player of room.players) {
    player.dead = false;
    player.hand = drawCards(room, 4);
    player.judges = [];
    player.equipment = { weapon: null, armor: null, plusMount: null, minusMount: null };
    player.shaUsed = 0;
    player.skipPlay = false;
    player.ignoreDistance = false;
    player.zhoumingStreak = 0;
    player.usedGaowanhui = false;
    player.usedBeiliya = false;
    player.usedGongniu = false;
    player.shield = 0;
    player.shieldSources = [];
  }
  room.turnPlayerId = room.players[0].id;
  room.log.push("游戏开始，1&3 号位对 2&4 号位。");
  beginTurn(room, room.players[0]);
}

function beginTurn(room, player) {
  if (player.dead) return;
  player.shaUsed = 0;
  player.skipPlay = false;
  player.ignoreDistance = false;
  player.usedGaowanhui = false;
  player.usedBeiliya = false;
  player.usedGongniu = false;
  room.log.push(`轮到 ${player.name}。`);
  processHeroStart(room, player);
  if (!processJudges(room, player)) return;
  finishTurnStart(room, player);
}

function finishTurnStart(room, player) {
  if (room.status !== "playing" || player.dead || room.pending) return;
  if (player.heroId === "furen") removeMadamShields(room, player.id);
  const count = player.heroId === "huizhang" ? 4 : 2;
  player.hand.push(...drawCards(room, count));
  room.log.push(`${player.name} 摸 ${count} 张牌。`);
}

function processHeroStart(room, player) {
  if (player.heroId === "leidianfawang") {
    const judge = judgeCard(room, "杨永信");
    if (judge.suit === "spade") {
      player.hand.push(createSpecificCard("yangyongjun"));
      room.log.push(`${player.name} 判定为黑桃，获得一张杨永军。`);
    }
  }
  if (player.heroId === "zhouming") {
    const judge = judgeCard(room, "甲亢");
    if (judge.suit === "heart") {
      player.ignoreDistance = true;
      player.zhoumingStreak += 1;
      room.log.push(`${player.name} 甲亢成功，本回合无视距离。`);
      if (player.zhoumingStreak >= 2 && player.hp < player.maxHp) {
        player.hp += 1;
        room.log.push(`${player.name} 连续两回合甲亢成功，回复 1 点体力。`);
        player.zhoumingStreak = 0;
      }
    } else {
      player.zhoumingStreak = 0;
    }
  }
}

function processJudges(room, player) {
  const judges = [...player.judges];
  player.judges = [];
  return processJudgeQueue(room, player, judges);
}

function processJudgeQueue(room, player, judges) {
  for (const delay of judges) {
    if (delay.kind === "nantingshaokao") {
      room.pending = {
        type: "delayNullify",
        targetId: player.id,
        delay,
        remainingJudges: judges.slice(judges.indexOf(delay) + 1),
        passIds: [],
        reason: "南亭烧烤"
      };
      room.log.push(`${player.name} 的南亭烧烤即将判定，任意角色可打出周大伏取消。`);
      return false;
    } else if (delay.kind === "yangyongjun") {
      const judge = judgeCard(room, "杨永军");
      const rank = rankValue(judge.rank);
      if (judge.suit === "spade" && rank >= 2 && rank <= 9) {
        if (chouchouAvoidsTrick(room, player, "杨永军")) {
          room.log.push(`${player.name} 免疫了杨永军伤害。`);
        } else {
          room.log.push(`${player.name} 的杨永军命中，受到 3 点雷电伤害。`);
          damage(room, player, null, 3, "杨永军");
        }
        room.discard.push(delay);
        if (room.pending) return false;
      } else {
        const next = nextAlive(room, player);
        next.judges.push(delay);
        room.log.push(`杨永军未命中，移动到 ${next.name} 的判定区。`);
      }
    }
  }
  return true;
}

function resolveNanting(room, player, delay) {
  const judge = judgeCard(room, "南亭烧烤");
  if (judge.suit !== "heart") {
    if (chouchouAvoidsTrick(room, player, "南亭烧烤")) {
      room.log.push(`${player.name} 免疫了南亭烧烤的跳过出牌效果。`);
    } else {
      player.skipPlay = true;
      room.log.push(`${player.name} 的南亭烧烤判定未中红桃，本回合跳过出牌。`);
    }
  } else {
    room.log.push(`${player.name} 的南亭烧烤判定为红桃，没有效果。`);
  }
  room.discard.push(delay);
}

function continueTurnStartAfterDelay(room, pending, canceled) {
  const player = room.players.find((item) => item.id === pending.targetId);
  if (!player) return;
  if (canceled) {
    room.discard.push(pending.delay);
    room.log.push(`${player.name} 的南亭烧烤被取消。`);
  } else {
    resolveNanting(room, player, pending.delay);
  }
  room.pending = null;
  if (processJudgeQueue(room, player, pending.remainingJudges || [])) {
    finishTurnStart(room, player);
  }
}

function playCard(client, data) {
  const { room, player } = getContext(client);
  ensurePlaying(room);
  ensureAlive(player);
  const card = takeCard(player, data.cardId);
  const def = CARD_DEFS[card.kind];

  try {
    if (room.pending) {
      playDuringPending(room, player, card);
    } else {
      if (room.turnPlayerId !== player.id) throw new Error("还没轮到你。");
      if (player.skipPlay) throw new Error("你本回合跳过出牌阶段，只能结束回合。");
      if (def.type === "basic") playBasic(room, player, card, data.targetId);
      else if (def.type === "trick") playTrick(room, player, card, data.targetId);
      else if (def.type === "equipment") equip(room, player, card);
      else throw new Error("这张牌暂不能使用。");
    }
  } catch (error) {
    player.hand.push(card);
    throw error;
  }

  checkWin(room);
  broadcastRoom(room);
}

function discardCard(client, data) {
  const { room, player } = getContext(client);
  ensurePlaying(room);
  ensureAlive(player);
  if (room.pending) throw new Error("当前有待响应结算，不能主动弃牌。");
  if (room.turnPlayerId !== player.id) throw new Error("只能在自己的回合内主动弃牌。");
  if (player.skipPlay) throw new Error("你本回合跳过出牌阶段，不能主动弃牌。");

  const card = takeCard(player, data.cardId);
  room.discard.push(card);
  room.log.push(`${player.name} 主动弃置了一张${card.name}。`);
  broadcastRoom(room);
}

function unequip(client, data) {
  const { room, player } = getContext(client);
  ensurePlaying(room);
  ensureAlive(player);
  if (room.pending) throw new Error("当前有待响应结算，不能卸下装备。");
  if (room.turnPlayerId !== player.id) throw new Error("只能在自己的回合内卸下装备。");

  const slot = String(data.slot || "");
  if (!Object.prototype.hasOwnProperty.call(player.equipment, slot)) throw new Error("装备栏不存在。");
  const card = player.equipment[slot];
  if (!card) throw new Error("该装备栏没有装备。");
  player.equipment[slot] = null;
  player.hand.push(card);
  room.log.push(`${player.name} 卸下了 ${card.name}，加入手牌。`);
  broadcastRoom(room);
}

function useEquipmentSkill(client, data) {
  const { room, player } = getContext(client);
  ensurePlaying(room);
  ensureAlive(player);
  const skill = String(data.skill || "");

  if (skill === "shedouluo") {
    if (room.pending) throw new Error("当前有待响应结算，不能发动舌斗罗。");
    if (room.turnPlayerId !== player.id) throw new Error("只能在自己的回合内发动舌斗罗。");
    if (player.skipPlay) throw new Error("你本回合跳过出牌阶段，不能发动舌斗罗。");
    if (player.equipment.weapon?.kind !== "shedouluo") throw new Error("你没有装备舌斗罗。");
    if (player.hand.length < 2) throw new Error("发动舌斗罗需要两张手牌。");
    const target = getTarget(room, player, data.targetId);
    if (player.team === target.team) throw new Error("2v2 模式不允许攻击队友。");
    if (!canReach(room, player, target) && !hasIgnoreDistance(room, player) && !isGoldCoach(player, target)) throw new Error("目标不在攻击范围内。");
    if (!hasUnlimitedOuyangfeng(room, player) && player.shaUsed >= 1) throw new Error("本回合欧阳锋次数已用完。");
    const costs = player.hand.splice(0, 2);
    room.discard.push(...costs);
    room.log.push(`${player.name} 发动舌斗罗，将两张手牌当欧阳锋使用。`);
    useAttack(room, player, target, createVirtualCard("ouyangfeng", "舌斗罗"), false);
  } else if (skill === "wanggenmp3") {
    if (!room.pending || room.pending.type !== "wanggenmp3") throw new Error("当前不能发动王亮mp3。");
    if (room.pending.sourceId !== player.id) throw new Error("当前不是你发动王亮mp3。");
    if (player.hand.length < 2) throw new Error("发动王亮mp3需要弃置两张手牌。");
    const target = room.players.find((item) => item.id === room.pending.targetId);
    const costs = player.hand.splice(0, 2);
    room.discard.push(...costs);
    room.pending = null;
    room.log.push(`${player.name} 发动王亮mp3，弃置两张手牌，欧阳锋仍造成伤害。`);
    damage(room, target, player, 1, "王亮mp3");
  } else if (skill === "yaqian") {
    if (!room.pending || room.pending.type !== "yaqian") throw new Error("当前不能发动牙签。");
    if (room.pending.sourceId !== player.id) throw new Error("当前不是你发动牙签。");
    const target = room.players.find((item) => item.id === room.pending.targetId);
    room.pending = null;
    discardRandomCard(room, target, `${player.name} 发动牙签防止伤害并弃置`);
    discardRandomCard(room, target, `${player.name} 发动牙签继续弃置`);
  } else {
    throw new Error("未知装备技能。");
  }

  checkWin(room);
  broadcastRoom(room);
}

function useHeroSkill(client, data) {
  const { room, player } = getContext(client);
  ensurePlaying(room);
  ensureAlive(player);
  if (room.pending) throw new Error("当前有待响应结算，不能发动角色技能。");
  if (room.turnPlayerId !== player.id) throw new Error("只能在自己的回合内发动角色技能。");
  if (player.skipPlay) throw new Error("你本回合跳过出牌阶段，不能发动角色技能。");

  const skill = String(data.skill || "");
  if (skill === "gaowanhui") {
    if (player.heroId !== "huizhang") throw new Error("只有会长可以发动高玩会。");
    if (player.usedGaowanhui) throw new Error("高玩会每回合限一次。");
    player.usedGaowanhui = true;
    const judge = judgeCard(room, "高玩会");
    if (judge.color === "black") {
      const target = chooseTargetOrSample(room, data.targetId, (item) => item.id !== player.id && !item.dead && item.hand.length > 0);
      if (target) {
        player.hand.push(randomTake(target.hand));
        room.log.push(`${player.name} 高玩会成功，获得 ${target.name} 的一张手牌。`);
      } else {
        room.log.push(`${player.name} 高玩会成功，但场上没有可抽取手牌的目标。`);
      }
    } else {
      room.log.push(`${player.name} 高玩会失败。`);
    }
  } else if (skill === "beiliya") {
    if (player.heroId !== "wangliang") throw new Error("只有王亮可以发动贝利亚不死。");
    if (player.usedBeiliya) throw new Error("贝利亚不死每回合限一次。");
    if (player.hp >= player.maxHp) throw new Error("体力已满，不能发动贝利亚不死。");
    const blackCards = player.hand.filter((card) => card.color === "black");
    if (blackCards.length < 2) throw new Error("需要两张黑色手牌。");
    for (let i = 0; i < 2; i += 1) {
      const card = blackCards[i];
      const index = player.hand.findIndex((item) => item.id === card.id);
      room.discard.push(player.hand.splice(index, 1)[0]);
    }
    player.usedBeiliya = true;
    player.hp = Math.min(player.maxHp, player.hp + 1);
    room.log.push(`${player.name} 发动贝利亚不死，弃置两张黑色手牌并回复 1 点体力。`);
  } else if (skill === "gongniu") {
    if (player.heroId !== "chouchou") throw new Error("只有 chouchou 可以发动你看公牛吗。");
    if (player.usedGongniu) throw new Error("你看公牛吗每回合限一次。");
    player.usedGongniu = true;
    const judge = judgeCard(room, "你看公牛吗");
    if (judge.suit === "spade") {
      const target = chooseTargetOrSample(room, data.targetId, (item) => item.id !== player.id && !item.dead && item.gender === "女" && item.hand.length > 0);
      if (target) {
        player.hand.push(randomTake(target.hand));
        room.log.push(`${player.name} 发动你看公牛吗，获得 ${target.name} 的一张手牌。`);
      } else {
        room.log.push(`${player.name} 判定成功，但没有可抽牌的女性角色。`);
      }
    } else {
      room.log.push(`${player.name} 你看公牛吗失败。`);
    }
  } else {
    throw new Error("未知角色技能。");
  }

  checkWin(room);
  broadcastRoom(room);
}

function playBasic(room, player, card, targetId) {
  if (matchesAs(player, card, "ouyangfeng")) {
    const target = getTarget(room, player, targetId);
    useAttack(room, player, target, card, false);
    return;
  }
  if (card.kind === "liqing") {
    const selected = room.players.find((item) => item.id === targetId);
    const target = player.heroId === "furen" && selected && selected.team === player.team && !selected.dead ? selected : player;
    if (target !== player) {
      player.hp = Math.min(player.maxHp, player.hp + 1);
      target.hp = Math.min(target.maxHp, target.hp + 1);
      addShield(target, 1, player.id, "M女士");
      room.log.push(`${player.name} 使用青支援 ${target.name}，双方各回复 1 点体力，${target.name} 获得 1 点护盾。`);
    } else {
      if (player.hp >= player.maxHp) throw new Error("体力已满，不能使用青。");
      player.hp = Math.min(player.maxHp, player.hp + 1);
      room.log.push(`${player.name} 使用青，回复 1 点体力。`);
    }
    room.discard.push(card);
    return;
  }
  throw new Error("这张基础牌现在不能主动使用。");
}

function useAttack(room, source, target, card, virtual) {
  if (source.team === target.team) throw new Error("2v2 模式不允许攻击队友。");
  const sourceWeapon = source.equipment.weapon;
  const unlimited = hasUnlimitedOuyangfeng(room, source) || sourceWeapon?.kind === "zhuxunzuipao";
  if (!unlimited && source.shaUsed >= 1 && !virtual) throw new Error("本回合欧阳锋次数已用完。");
  if (!canReach(room, source, target) && !hasIgnoreDistance(room, source) && !isGoldCoach(source, target)) throw new Error("目标不在攻击范围内。");
  if (!virtual) source.shaUsed += 1;
  room.discard.push(card);
  if (target.equipment.armor?.kind === "fuzhaoyan" && card.color === "black" && !ignoresArmor(source, target)) {
    room.log.push(`${source.name} 的黑色欧阳锋被 ${target.name} 的伏昭延免疫。`);
    return;
  }
  if (sourceWeapon?.kind === "tengchaoWeapon" && source.gender !== target.gender) {
    if (target.hand.length > 0) {
      const discarded = randomTake(target.hand);
      room.discard.push(discarded);
      room.log.push(`${source.name} 的武器滕超触发，${target.name} 随机弃置一张手牌。`);
    } else {
      source.hand.push(...drawCards(room, 1));
      room.log.push(`${source.name} 的武器滕超触发，摸 1 张牌。`);
    }
  }
  const required = isGoldCoach(source, target) ? 2 : 1;
  room.pending = {
    type: "dodge",
    sourceId: source.id,
    targetId: target.id,
    required,
    paid: 0,
    ignoreArmor: ignoresArmor(source, target),
    attackCard: card,
    reason: "欧阳锋"
  };
  room.log.push(`${source.name} 对 ${target.name} 使用欧阳锋，需要 ${required} 张黄荣抵消。`);
}

function playTrick(room, player, card, targetId) {
  const def = CARD_DEFS[card.kind];
  if (card.kind === "zhoudafu") throw new Error("周大伏需要在响应窗口使用。");
  if (def.trick !== "delaySkip" && def.trick !== "delayLightning") room.discard.push(card);

  if (def.trick === "draw2") {
    player.hand.push(...drawCards(room, 2));
    room.log.push(`${player.name} 使用冯子取钱，摸 2 张牌。`);
  } else if (def.trick === "discard") {
    const target = getTarget(room, player, targetId);
    if (chouchouAvoidsTrick(room, target, "除你坤巴")) return;
    discardRandomCard(room, target, `${player.name} 使用除你坤巴`);
  } else if (def.trick === "gain") {
    const target = getTarget(room, player, targetId);
    if (!hasIgnoreDistance(room, player) && distance(room, player, target) > 1) throw new Error("让我看看只能对距离为 1 的角色使用。");
    if (chouchouAvoidsTrick(room, target, "让我看看")) return;
    const cardTaken = takeRandomVisibleCard(target);
    if (!cardTaken) throw new Error("目标没有可获得的牌。");
    player.hand.push(cardTaken);
    room.log.push(`${player.name} 使用让我看看，获得 ${target.name} 的一张牌。`);
  } else if (def.trick === "duel") {
    const target = getTarget(room, player, targetId);
    if (chouchouAvoidsTrick(room, target, "举杯邀明月")) return;
    room.pending = { type: "duel", sourceId: player.id, targetId: target.id, currentId: target.id, lastId: player.id };
    room.log.push(`${player.name} 对 ${target.name} 使用举杯邀明月，${target.name} 先打出欧阳锋。`);
  } else if (def.trick === "aoeAttack") {
    createMultiPending(room, player, "ouyangfeng", "诸巡", 1);
  } else if (def.trick === "aoeDodge") {
    createMultiPending(room, player, "huangrong", "章校徽", 1);
  } else if (def.trick === "healAll") {
    for (const target of alivePlayers(room)) target.hp = Math.min(target.maxHp, target.hp + 1);
    room.log.push(`${player.name} 使用糖果超甜，所有存活角色回复 1 点体力。`);
  } else if (def.trick === "shareDraw") {
    for (const target of alivePlayers(room)) target.hand.push(...drawCards(room, 1));
    room.log.push(`${player.name} 使用鸡你太美，所有存活角色各摸 1 张。`);
  } else if (def.trick === "stealWeapon") {
    const target = getTarget(room, player, targetId);
    if (chouchouAvoidsTrick(room, target, "想女生")) return;
    if (!target.equipment.weapon) throw new Error("目标没有武器。");
    const weapon = target.equipment.weapon;
    target.equipment.weapon = null;
    if (player.equipment.weapon) room.discard.push(player.equipment.weapon);
    player.equipment.weapon = weapon;
    room.log.push(`${player.name} 使用想女生，获得 ${target.name} 的武器。`);
  } else if (def.trick === "delaySkip") {
    const target = getTarget(room, player, targetId);
    if (target.judges.some((item) => item.kind === "nantingshaokao")) throw new Error("目标判定区已有南亭烧烤。");
    target.judges.push(card);
    room.log.push(`${player.name} 将南亭烧烤置入 ${target.name} 的判定区。`);
  } else if (def.trick === "delayLightning") {
    if (player.judges.some((item) => item.kind === "yangyongjun")) throw new Error("你的判定区已有杨永军。");
    player.judges.push(card);
    room.log.push(`${player.name} 将杨永军置入自己的判定区。`);
  }
}

function createMultiPending(room, source, requiredKind, reason, damageValue) {
  const targets = alivePlayers(room).filter((item) => item.id !== source.id && !chouchouAvoidsTrick(room, item, reason));
  if (targets.length === 0) {
    room.log.push(`${reason} 没有需要继续结算的目标。`);
    return;
  }
  room.pending = { type: "multi", sourceId: source.id, targets: targets.map((item) => item.id), index: 0, requiredKind, reason, damageValue };
  const target = targets[0];
  room.log.push(`${source.name} 使用${reason}，等待 ${target.name} 响应。`);
}

function equip(room, player, card) {
  const def = CARD_DEFS[card.kind];
  if (player.heroId === "wangliang") {
    if (def.slot === "armor") throw new Error("王亮无法装备防具。");
    if (def.slot === "weapon" && card.kind !== "wanggenmp3") throw new Error("王亮的武器只能装备王亮mp3。");
  }
  const old = player.equipment[def.slot];
  if (old) player.hand.push(old);
  player.equipment[def.slot] = card;
  room.log.push(`${player.name} 装备了 ${card.name}${old ? `，原装备 ${old.name} 回到手牌` : ""}。`);
}

function playDuringPending(room, player, card) {
  if (card.kind === "zhoudafu") {
    room.discard.push(card);
    if (room.pending.type === "delayNullify") {
      const pending = room.pending;
      room.log.push(`${player.name} 打出周大伏，取消南亭烧烤。`);
      continueTurnStartAfterDelay(room, pending, true);
      return;
    }
    room.log.push(`${player.name} 打出周大伏，抵消当前效果。`);
    room.pending = null;
    return;
  }
  if (room.pending.type === "delayNullify") throw new Error("南亭烧烤判定前只能打出周大伏或放弃响应。");
  if (room.pending.type === "wanggenmp3" || room.pending.type === "yaqian") throw new Error("当前只能发动装备技能或放弃。");
  if (room.pending.type === "dying") {
    if (card.kind !== "liqing") throw new Error("濒死阶段只能使用青。");
    const target = room.players.find((item) => item.id === room.pending.targetId);
    target.hp += 1;
    room.discard.push(card);
    room.log.push(`${player.name} 使用青救回 ${target.name}。`);
    room.pending = null;
    return;
  }
  if (room.pending.type === "dodge") {
    if (room.pending.targetId !== player.id) throw new Error("当前不是你响应。");
    if (!matchesAs(player, card, "huangrong")) throw new Error("需要打出黄荣。");
    room.discard.push(card);
    room.pending.paid += 1;
    room.log.push(`${player.name} 打出黄荣（${room.pending.paid}/${room.pending.required}）。`);
    if (room.pending.paid >= room.pending.required) {
      const source = room.players.find((item) => item.id === room.pending.sourceId);
      const sourceWeapon = source?.equipment.weapon;
      if (sourceWeapon?.kind === "tiaojiani") {
        const extra = findHandIndex(source, "ouyangfeng");
        if (extra >= 0) {
          const extraCard = source.hand.splice(extra, 1)[0];
          room.log.push(`${source.name} 的条件逆天触发，追加一张欧阳锋。`);
          room.pending = null;
          useAttack(room, source, player, extraCard, true);
          return;
        }
      }
      if (sourceWeapon?.kind === "wanggenmp3" && source.hand.length >= 2) {
        room.pending = { type: "wanggenmp3", sourceId: source.id, targetId: player.id };
        room.log.push(`${source.name} 可发动王亮mp3，弃置两张手牌令欧阳锋仍造成伤害。`);
        return;
      }
      room.log.push("欧阳锋被抵消。");
      room.pending = null;
    }
    return;
  }
  if (room.pending.type === "duel") {
    if (room.pending.currentId !== player.id) throw new Error("当前不是你响应。");
    if (!matchesAs(player, card, "ouyangfeng")) throw new Error("需要打出欧阳锋。");
    room.discard.push(card);
    const nextId = room.pending.lastId;
    room.pending.lastId = player.id;
    room.pending.currentId = nextId;
    const next = room.players.find((item) => item.id === nextId);
    room.log.push(`${player.name} 打出欧阳锋，轮到 ${next.name} 响应举杯邀明月。`);
    return;
  }
  if (room.pending.type === "multi") {
    const targetId = room.pending.targets[room.pending.index];
    if (targetId !== player.id) throw new Error("当前不是你响应。");
    if (!matchesAs(player, card, room.pending.requiredKind)) throw new Error(`需要打出${room.pending.requiredKind === "ouyangfeng" ? "欧阳锋" : "黄荣"}。`);
    room.discard.push(card);
    room.log.push(`${player.name} 响应了${room.pending.reason}。`);
    advanceMulti(room);
  }
}

function pass(client) {
  const { room, player } = getContext(client);
  ensurePlaying(room);
  ensureAlive(player);
  if (!room.pending) throw new Error("当前没有需要跳过的响应。");

  if (room.pending.type === "delayNullify") {
    if (!room.pending.passIds.includes(player.id)) room.pending.passIds.push(player.id);
    room.log.push(`${player.name} 不使用周大伏取消南亭烧烤。`);
    const alive = alivePlayers(room);
    if (alive.every((item) => room.pending.passIds.includes(item.id))) {
      const pending = room.pending;
      continueTurnStartAfterDelay(room, pending, false);
    }
  } else if (room.pending.type === "wanggenmp3") {
    if (room.pending.sourceId !== player.id) throw new Error("当前不是你选择是否发动王亮mp3。");
    room.log.push(`${player.name} 放弃发动王亮mp3，欧阳锋被抵消。`);
    room.pending = null;
  } else if (room.pending.type === "yaqian") {
    if (room.pending.sourceId !== player.id) throw new Error("当前不是你选择是否发动牙签。");
    const target = room.players.find((item) => item.id === room.pending.targetId);
    const source = room.players.find((item) => item.id === room.pending.sourceId);
    const damageValue = room.pending.damage;
    room.pending = null;
    room.log.push(`${player.name} 放弃发动牙签。`);
    damage(room, target, source, damageValue, "欧阳锋");
  } else if (room.pending.type === "dodge") {
    if (room.pending.targetId !== player.id) throw new Error("当前不是你响应。");
    if (!room.pending.ignoreArmor && player.equipment.armor?.kind === "cba") {
      const judge = judgeCard(room, "CBA");
      if (judge.color === "red") {
        room.log.push(`${player.name} 的 CBA 判定为红色，视为打出黄荣。`);
        room.pending = null;
        broadcastRoom(room);
        return;
      }
    }
    const source = room.players.find((item) => item.id === room.pending.sourceId);
    const card = room.pending.attackCard;
    room.pending = null;
    if (source?.equipment.weapon?.kind === "yaqian" && countCards(player) >= 2) {
      room.pending = { type: "yaqian", sourceId: source.id, targetId: player.id, damage: 1 };
      room.log.push(`${source.name} 可发动牙签，防止伤害并弃置 ${player.name} 两张牌。`);
    } else {
      damage(room, player, source, 1, "欧阳锋");
      if (source?.equipment.weapon?.kind === "chain" && player.equipment.plusMount) {
        room.discard.push(player.equipment.plusMount);
        player.equipment.plusMount = null;
        room.log.push(`${source.name} 的 Chain 触发，弃置 ${player.name} 的 +1 马。`);
      }
    }
    if (card) room.discard.push();
  } else if (room.pending.type === "duel") {
    if (room.pending.currentId !== player.id) throw new Error("当前不是你响应。");
    const attacker = room.players.find((item) => item.id === room.pending.lastId);
    room.pending = null;
    damage(room, player, attacker, 1, "举杯邀明月");
  } else if (room.pending.type === "multi") {
    const targetId = room.pending.targets[room.pending.index];
    if (targetId !== player.id) throw new Error("当前不是你响应。");
    const source = room.players.find((item) => item.id === room.pending.sourceId);
    const reason = room.pending.reason;
    const damageValue = room.pending.damageValue;
    room.log.push(`${player.name} 未响应${reason}。`);
    damage(room, player, source, damageValue, reason);
    if (!room.pending || room.pending.type !== "multi") {
      broadcastRoom(room);
      return;
    }
    advanceMulti(room);
  } else if (room.pending.type === "dying") {
    if (!room.pending.passIds.includes(player.id)) room.pending.passIds.push(player.id);
    room.log.push(`${player.name} 放弃救援。`);
    const alive = alivePlayers(room);
    if (alive.every((item) => room.pending.passIds.includes(item.id))) {
      const target = room.players.find((item) => item.id === room.pending.targetId);
      target.dead = true;
      if (target.heroId === "furen") removeMadamShields(room, target.id);
      room.log.push(`${target.name} 阵亡。`);
      room.pending = null;
      checkWin(room);
    }
  }
  checkWin(room);
  broadcastRoom(room);
}

function advanceMulti(room) {
  room.pending.index += 1;
  if (room.pending.index >= room.pending.targets.length) {
    room.log.push(`${room.pending.reason} 结算完毕。`);
    room.pending = null;
    return;
  }
  const next = room.players.find((item) => item.id === room.pending.targets[room.pending.index]);
  room.log.push(`等待 ${next.name} 响应${room.pending.reason}。`);
}

function damage(room, target, source, amount, reason) {
  if (target.dead) return;
  if (source?.heroId === "zhouming" && target.heroId === "furen" && source.team !== target.team) {
    room.log.push(`${target.name} 的将军夫人生效，免疫敌方周明造成的伤害。`);
    return;
  }
  let remaining = amount;
  if (target.shield > 0) {
    const blocked = Math.min(target.shield, remaining);
    consumeShield(target, blocked);
    remaining -= blocked;
    room.log.push(`${target.name} 的护盾抵挡 ${blocked} 点伤害。`);
  }
  if (remaining <= 0) return;
  target.hp -= remaining;
  room.log.push(`${target.name} 受到 ${remaining} 点${reason ? `【${reason}】` : ""}伤害。`);
  if (target.hp <= 0) {
    room.pending = { type: "dying", targetId: target.id, passIds: [] };
    room.log.push(`${target.name} 进入濒死状态，所有玩家可使用青救援。`);
  }
}

function endTurn(client) {
  const { room, player } = getContext(client);
  ensurePlaying(room);
  if (room.pending) throw new Error("请先完成当前响应。");
  if (room.turnPlayerId !== player.id) throw new Error("还没轮到你。");
  discardToLimit(room, player);
  room.log.push(`${player.name} 结束回合。`);
  const next = nextAlive(room, player);
  room.turnPlayerId = next.id;
  beginTurn(room, next);
  checkWin(room);
  broadcastRoom(room);
}

function discardToLimit(room, player) {
  if (player.heroId === "chengkaihua") return;
  const limit = Math.max(0, player.hp);
  while (player.hand.length > limit) {
    const hasEquipped = Object.values(player.equipment).some(Boolean);
    const candidates = hasEquipped ? player.hand.filter((card) => CARD_DEFS[card.kind]?.type !== "equipment") : player.hand;
    if (candidates.length === 0) {
      room.log.push(`${player.name} 手牌中的装备牌因已装备装备而保留。`);
      break;
    }
    const card = sample(candidates);
    const index = player.hand.findIndex((item) => item.id === card.id);
    room.discard.push(player.hand.splice(index, 1)[0]);
  }
}

function checkWin(room) {
  if (room.status !== "playing") return;
  const aliveTeams = new Set(alivePlayers(room).map((item) => item.team));
  if (aliveTeams.size === 1) {
    room.winnerTeam = [...aliveTeams][0];
    room.status = "finished";
    room.pending = null;
    room.log.push(`${room.winnerTeam} 队获胜。`);
  }
}

function drawCards(room, count) {
  const cards = [];
  for (let index = 0; index < count; index += 1) {
    if (room.deck.length === 0) {
      room.deck = shuffle(room.discard);
      room.discard = [];
      if (room.deck.length === 0) break;
    }
    cards.push(room.deck.pop());
  }
  return cards;
}

function judgeCard(room, reason) {
  const card = drawCards(room, 1)[0] || createSpecificCard("ouyangfeng");
  room.discard.push(card);
  room.log.push(`${reason} 判定：${card.suitSymbol}${card.rank} ${card.name}。`);
  return card;
}

function createDeck() {
  const deck = [];
  let serial = 1;
  for (const [suitId, rank, kinds] of DECK_SPEC) {
    for (const kind of kinds) {
      deck.push(createSpecificCard(kind, serial, suitId, rank));
      serial += 1;
    }
  }
  return deck;
}

function createSpecificCard(kind, serial = Math.floor(Math.random() * 100000), suitId = null, rank = null) {
  const def = CARD_DEFS[kind];
  const suit = SUITS.find((item) => item.id === suitId) || SUITS[serial % SUITS.length];
  const cardRank = rank || RANKS[serial % RANKS.length];
  return {
    id: `c${serial}-${crypto.randomUUID().slice(0, 8)}`,
    kind,
    name: def.name,
    type: def.type,
    suit: suit.id,
    suitName: suit.name,
    suitSymbol: suit.symbol,
    color: suit.color,
    rank: cardRank,
    slot: def.slot || null,
    range: def.range || null
  };
}

function createVirtualCard(kind, sourceName) {
  const def = CARD_DEFS[kind];
  return {
    id: `v-${kind}-${crypto.randomUUID().slice(0, 8)}`,
    kind,
    name: def.name,
    type: def.type,
    suit: "virtual",
    suitName: "无花色",
    suitSymbol: "◇",
    color: "none",
    rank: sourceName,
    slot: null,
    range: null
  };
}

function shuffle(cards) {
  const result = [...cards];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

function matchesAs(player, card, expectedKind) {
  if (card.kind === expectedKind) return true;
  if (player.heroId === "tengchao") {
    if (expectedKind === "ouyangfeng" && card.kind === "huangrong") return true;
    if (expectedKind === "huangrong" && card.kind === "ouyangfeng") return true;
  }
  if (player.heroId === "wangliang") {
    if (expectedKind === "ouyangfeng" && card.suit === "spade") return true;
    if (expectedKind === "huangrong" && card.color === "black") return true;
  }
  return false;
}

function canReach(room, source, target) {
  const weaponRange = source.equipment.weapon?.range || 1;
  return distance(room, source, target) <= weaponRange;
}

function distance(room, source, target) {
  const players = room.players;
  const n = players.length;
  const raw = Math.abs(source.seat - target.seat);
  let dist = Math.min(raw, n - raw);
  if (source.equipment.minusMount) dist -= 1;
  if (target.equipment.plusMount) dist += 1;
  return Math.max(1, dist);
}

function hasIgnoreDistance(room, source) {
  if (source.ignoreDistance) return true;
  if (source.heroId !== "zhouming") return false;
  return room.players.some((item) => item.heroId === "furen" && item.team === source.team && !item.dead);
}

function hasUnlimitedOuyangfeng(room, source) {
  if (source.heroId === "qiaodan") return true;
  if (source.heroId !== "zhouming") return false;
  return room.players.some((item) => item.heroId === "furen" && item.team === source.team && item.dead);
}

function isGoldCoach(source, target) {
  return source.heroId === "chengkaihua" && target.faction === "学生";
}

function ignoresArmor(source, target) {
  return source.equipment.weapon?.kind === "xiaogeshenli" || isGoldCoach(source, target);
}

function chouchouAvoidsTrick(room, target, reason) {
  if (target.heroId !== "chouchou" || target.dead) return false;
  const judge = judgeCard(room, `小学生-${reason}`);
  if (judge.suit === "heart") {
    room.log.push(`${target.name} 的小学生判定为红桃，免疫${reason}。`);
    return true;
  }
  room.log.push(`${target.name} 的小学生判定失败，继续结算${reason}。`);
  return false;
}

function chooseTargetOrSample(room, targetId, predicate) {
  const selected = room.players.find((item) => item.id === targetId);
  if (selected && predicate(selected)) return selected;
  return sample(room.players.filter(predicate));
}

function addShield(player, amount, sourcePlayerId, sourceSkill) {
  player.shield = (player.shield || 0) + amount;
  player.shieldSources.push({ sourcePlayerId, sourceSkill, amount });
}

function consumeShield(player, amount) {
  let remaining = amount;
  while (remaining > 0 && player.shieldSources.length > 0) {
    const source = player.shieldSources[0];
    const used = Math.min(source.amount, remaining);
    source.amount -= used;
    player.shield -= used;
    remaining -= used;
    if (source.amount <= 0) player.shieldSources.shift();
  }
  player.shield = Math.max(0, player.shield || 0);
}

function removeMadamShields(room, madamId) {
  for (const player of room.players) {
    const before = player.shield || 0;
    player.shieldSources = player.shieldSources.filter((source) => !(source.sourcePlayerId === madamId && source.sourceSkill === "M女士"));
    player.shield = player.shieldSources.reduce((sum, source) => sum + source.amount, 0);
    if (before !== player.shield) room.log.push(`${player.name} 来自 M女士 的护盾解除。`);
  }
}

function getTarget(room, player, targetId) {
  const target = room.players.find((item) => item.id === targetId);
  if (!target || target.dead || target.id === player.id) throw new Error("请选择有效目标。");
  return target;
}

function takeCard(player, cardId) {
  const index = player.hand.findIndex((card) => card.id === cardId);
  if (index === -1) throw new Error("手牌不存在。");
  return player.hand.splice(index, 1)[0];
}

function findHandIndex(player, kind) {
  return player.hand.findIndex((card) => matchesAs(player, card, kind));
}

function discardRandomCard(room, target, prefix) {
  const card = takeRandomVisibleCard(target);
  if (!card) {
    room.log.push(`${prefix}，但 ${target.name} 没有牌。`);
    return null;
  }
  room.discard.push(card);
  room.log.push(`${prefix}，弃置 ${target.name} 的一张牌。`);
  return card;
}

function takeRandomVisibleCard(player) {
  if (player.hand.length > 0) return randomTake(player.hand);
  const slots = Object.keys(player.equipment).filter((slot) => player.equipment[slot]);
  if (slots.length === 0) return null;
  const slot = sample(slots);
  const card = player.equipment[slot];
  player.equipment[slot] = null;
  return card;
}

function countCards(player) {
  return player.hand.length + Object.values(player.equipment).filter(Boolean).length;
}

function randomTake(cards) {
  const index = Math.floor(Math.random() * cards.length);
  return cards.splice(index, 1)[0];
}

function sample(items) {
  if (!items.length) return null;
  return items[Math.floor(Math.random() * items.length)];
}

function alivePlayers(room) {
  return room.players.filter((player) => !player.dead);
}

function nextAlive(room, player) {
  const players = room.players;
  let index = players.findIndex((item) => item.id === player.id);
  for (let step = 1; step <= players.length; step += 1) {
    const next = players[(index + step) % players.length];
    if (!next.dead) return next;
  }
  return player;
}

function rankValue(rank) {
  if (rank === "A") return 1;
  if (rank === "J") return 11;
  if (rank === "Q") return 12;
  if (rank === "K") return 13;
  return Number(rank);
}

function getContext(client) {
  const room = rooms.get(client.roomCode);
  if (!room) throw new Error("你还不在房间中。");
  const player = room.players.find((item) => item.id === client.playerId);
  if (!player) throw new Error("玩家不存在。");
  return { room, player };
}

function ensurePlaying(room) {
  if (room.status !== "playing") throw new Error("牌局还未开始。");
}

function ensureAlive(player) {
  if (player.dead) throw new Error("你已经阵亡。");
}

function publicCardDefs() {
  return Object.fromEntries(Object.entries(CARD_DEFS).map(([kind, def]) => [kind, {
    name: def.name,
    type: def.type,
    trick: def.trick,
    slot: def.slot,
    range: def.range,
    effect: CARD_EFFECTS[kind] || ""
  }]));
}

function broadcastRoom(room) {
  for (const player of room.players) {
    const client = sockets.get(player.clientId);
    if (client) send(client, "state", maskRoom(room, player.id));
  }
}

function maskRoom(room, viewerId) {
  return {
    code: room.code,
    status: room.status,
    heroes: HEROES,
    cardDefs: publicCardDefs(),
    viewerId,
    turnPlayerId: room.turnPlayerId,
    pending: room.pending,
    winnerTeam: room.winnerTeam,
    deckCount: room.deck.length,
    discardCount: room.discard.length,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      seat: player.seat,
      team: player.team,
      connected: player.connected,
      ready: player.ready,
      heroId: player.heroId,
      heroName: player.heroName,
      faction: player.faction,
      gender: player.gender,
      maxHp: player.maxHp,
      hp: player.hp,
      dead: player.dead,
      handCount: player.hand.length,
      hand: player.id === viewerId ? player.hand : [],
      equipment: player.equipment,
      judges: player.judges,
      shaUsed: player.shaUsed,
      skipPlay: player.skipPlay,
      ignoreDistance: hasIgnoreDistance(room, player),
      shield: player.shield || 0,
      usedGaowanhui: player.usedGaowanhui,
      usedBeiliya: player.usedBeiliya,
      usedGongniu: player.usedGongniu
    })),
    log: room.log.slice(-50)
  };
}

function send(client, type, data) {
  if (client.socket.destroyed) return;
  client.socket.write(encodeFrame(JSON.stringify({ type, data })));
}

function disconnect(client) {
  if (!sockets.has(client.id)) return;
  sockets.delete(client.id);
  const room = rooms.get(client.roomCode);
  if (!room) return;
  const player = room.players.find((item) => item.id === client.playerId);
  if (player) {
    player.connected = false;
    room.log.push(`${player.name} 断开连接。`);
    broadcastRoom(room);
  }
}

function leaveRoom(client) {
  const room = rooms.get(client.roomCode);
  if (!room) return;
  room.players = room.players.filter((player) => player.id !== client.playerId);
  if (room.players.length === 0) rooms.delete(room.code);
  else {
    room.players.forEach((player, index) => {
      player.seat = index + 1;
      player.team = player.seat % 2 === 1 ? "A" : "B";
    });
    broadcastRoom(room);
  }
  client.roomCode = null;
  client.playerId = null;
}

function cleanName(name) {
  return String(name || "").trim().slice(0, 12);
}

function createRoomCode() {
  let code;
  do {
    code = Math.random().toString(36).slice(2, 6).toUpperCase();
  } while (rooms.has(code));
  return code;
}

function decodeFrame(buffer) {
  const opcode = buffer[0] & 0x0f;
  if (opcode === 0x8) return null;
  if (opcode !== 0x1) throw new Error("Unsupported frame");
  const second = buffer[1];
  const masked = Boolean(second & 0x80);
  let length = second & 0x7f;
  let offset = 2;
  if (length === 126) {
    length = buffer.readUInt16BE(offset);
    offset += 2;
  } else if (length === 127) {
    length = Number(buffer.readBigUInt64BE(offset));
    offset += 8;
  }
  let payload;
  if (masked) {
    const mask = buffer.slice(offset, offset + 4);
    offset += 4;
    payload = Buffer.from(buffer.slice(offset, offset + length));
    for (let index = 0; index < payload.length; index += 1) payload[index] ^= mask[index % 4];
  } else {
    payload = buffer.slice(offset, offset + length);
  }
  return payload.toString("utf8");
}

function encodeFrame(message) {
  const payload = Buffer.from(message);
  if (payload.length < 126) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  if (payload.length < 65536) {
    const header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
    return Buffer.concat([header, payload]);
  }
  const header = Buffer.alloc(10);
  header[0] = 0x81;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([header, payload]);
}
