// The bestiary: every monster and boss at home in its own scene, seen from all round, showing each of its moves for real - the same
// code as in a fight, with its marks on the ground - against a hero nothing can hurt. The page (game.html) draws the lists and words;
// this file has the words, the stage and the camera. It borrows the game: Codex.show() takes the field over, close() hands it back.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { MONSTERS } from './monsters.js';
import { CHIEFS } from './elites.js';
import { LORDS } from './lords.js';
import { DIFFS, ROSTER, WITCH } from './main.js';

// moves: [what to do, its name, the way out of it, { d: how far off the hero stands, away: it has its back to them, rage: only when enraged }]
//   sec: it goes on for at least so long
//   a monster's or its chief's: a name in its `strikes`; a lord's: a name in its `moves`; the mecha's and the witch's: see DO below
// span: how much room it takes sideways (m); fury: what changes below half health
const FALL = ['fall', '倒下', '看它最後一刻。', { d: 4.5 }];
export const CODEX = [
  { key: 'golem', home: 'ember', spec: MONSTERS.ember, span: 2.2,
    about: '遺跡的石頭守衛，胸口一爐火燒了幾百年還沒熄。走得慢，拳頭重。',
    moves: [
      ['Smash', '重拳', '紅圈就是拳頭落下的地方，往旁邊或後面讓開。', { d: 1.9 }],
      ['Combo2', '橫掃', '身前一大片都掃得到。退一步，或繞到它背後。', { d: 1.9 }],
      ['Combo3', '震地', '地波一圈往外滾，跳起來越過，或閃避穿過去。', { d: 3.6 }],
      ['fall', '倒下', '爐心會炸開，紅圈裡的人都遭殃，連它的同伴也是。', { d: 4.5 }]] },
  { key: 'golem_elite', home: 'ember', spec: CHIEFS.ember, span: 2.8,
    about: '燼石衛裡最老的一尊，肩上還扛著太陽王的火盆。它走到哪裡，火就燒到哪裡。',
    moves: [
      ['Smash', '熔拳', '離開紅圈。拳頭落下的地方會再燒幾秒，別急著衝進去。', { d: 2.0 }],
      ['Combo2', '錘掃', '錘子掃得比拳頭遠，退兩步或繞到背後。', { d: 2.0 }],
      ['Combo3', '雙重震地', '地波有兩圈，連跳兩次。', { d: 4 }],
      ['Rite', '炎柱祭', '三條火路從它腳下往外燒，站到兩條中間，或直接繞到它背後。', { d: 5 }],
      ['fall', '倒下', '爐心會炸開，紅圈裡的人都遭殃，連它的同伴也是。', { d: 4.5 }]] },
  { key: 'mecha', home: 'ember', id: 'ironhawk', name: '巨型機甲', role: '流浪首領・鐵鷹／夜梟', boss: true, span: 3.6, scale: 1.75, hint: '每一招都有破綻：貼身它掃不到你，衝撞可以引去撞牆',
    about: '不知哪裡來的巨大機甲，佔了遺跡當據點。無盡與遠征模式會遇到。',
    fury: '躍擊接第二次、光束掃回來、衝撞連兩次、飛彈更多。',
    moves: [
      ['beam', '光束', '槍口對準你就橫向跑開，或站到柱子後面。', { d: 7 }],
      ['slam', '震地躍擊', '跳到紅圈上，落地還有一圈震波：先離開，再跳過去。', { d: 6 }],
      ['barrage', '飛彈齊射', '一顆一個紅圈，不停移動就不會被炸到。', { d: 7 }],
      ['sweep', '掃射光束', '站到掩體後面、貼到它腳邊，或看準時機閃過去。', { d: 6.5 }],
      ['rush', '推進衝撞', '離開地上標出的跑道。引它撞牆，它會暈一陣子。', { d: 7 }],
      FALL] },
  { key: 'colossus', home: 'ember', spec: LORDS.ember, boss: true, span: 4.6,
    about: '把整座遺跡穿在身上的熔爐，太陽王的石像頭是它撿來的。身上的塔、煙囪、拱門都還在冒煙。',
    fury: '重拳留下火地、震波多一圈，並且會用「日輪」。',
    moves: [
      ['enter', '登場', '地面隆起，它從底下爬出來。', { d: 8 }],
      ['smash', '重拳', '離開身前的紅圈就好。', { d: 3.0 }],
      ['sweep', '塔臂橫掃', '整條塔臂貼地掃過，退開或閃避穿過去；背後是安全的。', { d: 3.2 }],
      ['quake', '崩山雙拳', '先離開落點，再連跳兩圈震波。', { d: 5 }],
      ['blast', '熔爐吐納', '它吸氣時往外跑，或躲到柱子後面。噴完火會跪下，爐門開著時傷害加倍。', { d: 6 }],
      ['hurl', '擲柱', '挖起一塊地板丟過來，離開紅圈。', { d: 8 }],
      ['mortar', '煙囪齊射', '熔渣落在你四周，不停移動。', { d: 7 }],
      ['leap', '隕山', '離得太遠它就會跳過來，離開紅圈。', { d: 11 }],
      ['sun', '日輪', '火焰像輪輻一樣轉，跟著同方向繞。', { d: 6, rage: true }],
      FALL] },
  { key: 'reaper', home: 'frost', spec: MONSTERS.frost, span: 2.6,
    about: '替古城守陵的枯骨，斗篷底下只剩骨頭和寒氣。兩手握著一把冰做的長鐮。',
    moves: [
      ['Reap', '鐮擊', '鐮刀比看起來長，再退遠一點。', { d: 2.3 }],
      ['Combo2', '霜旋', '滑過來轉一整圈，別站在它的圈裡。', { d: 3.4 }],
      ['Combo3', '霜隕', '高高躍起，砸在紅圈上；它一離地就走開。', { d: 6 }],
      FALL] },
  { key: 'reaper_elite', home: 'frost', spec: CHIEFS.frost, span: 3.4,
    about: '第一個被葬在這裡的王，如今是陵衛的統領。冠冕和鐮刀都是紫水晶般的冰。',
    moves: [
      ['Reap', '王鐮', '比一般的鐮刀長得多，退遠一點再反擊。', { d: 2.8 }],
      ['Combo2', '紫霜旋', '滑過來轉一整圈，別站在它的圈裡。', { d: 3.8 }],
      ['Combo3', '霜隕', '砸在紅圈上，之後還有一圈冰波：先走開，再跳過去。', { d: 6 }],
      ['Hurl', '死鐮迴旋', '鐮刀沿著地上的路飛出去，停一下，再飛回來。離開那條路，等它接住再靠近。', { d: 5.5 }],
      FALL] },
  { key: 'witch', home: 'frost', id: 'witch', name: WITCH.name, role: '流浪首領・方塊魔女', boss: true, span: 2.6, scale: WITCH.scale, hint: '她不喜歡被貼身：追上去打，她瞬移後再追',
    about: '長成巨人的方塊魔女，總是離你遠遠地繞圈施法。無盡與遠征模式會遇到。',
    fury: '星環、星陣都多一輪，法球多一顆，施法更快。',
    moves: [
      ['bolt', '藥水', '看她舉手就橫向走開。', { d: 7 }],
      ['ring', '星環', '一圈法球往外散，從縫隙鑽過去，或跳過去。', { d: 6 }],
      ['pools', '毒沼', '紅圈會變成毒沼，趁還沒冒泡離開。', { d: 7 }],
      ['star', '六芒星陣', '三條光路交叉，站在光路之間的空地。', { d: 7 }],
      ['hunt', '追魂法球', '會追人，但打得掉。', { d: 8 }],
      ['blink', '瞬移', '貼身太久她就會溜走。', { d: 3 }],
      FALL] },
  { key: 'stag', home: 'frost', spec: LORDS.frost, boss: true, span: 3.8,
    about: '戴著冰晶大角的古城之主。牠低頭的時候，整座城的雪都會停下來。',
    fury: '冰刺線變五條、衝鋒連兩次，並且會喚來「暴風雪」。',
    moves: [
      ['enter', '登場', '一叢冰晶從地上長出來，裂開，牠就在那裡。', { d: 8 }],
      ['gore', '頂角', '往後或往旁邊讓開，別正面硬接。', { d: 3.1 }],
      ['kick', '後踢', '別站在牠正後方。', { d: 3.2, away: true }],
      ['stomp', '裂地霜蹄', '站在兩條冰刺線中間，再跳過後面的小震波。', { d: 6 }],
      ['charge', '霜蹄衝鋒', '離開跑道。引牠撞上石柱會暈，那是最好的機會。', { d: 6.5 }],
      ['lances', '冰晶槍陣', '每支冰槍都會先標出路線，一支一支讓開。', { d: 7 }],
      ['aurora', '極光流幕', '每道光牆都有一個缺口，從缺口走過去。', { d: 7 }],
      ['nova', '霜華綻放', '冰從牠腳下往外爆開，趕快離遠。', { d: 3.4 }],
      ['leap', '踏月', '落點有紅圈，離開就好。', { d: 11 }],
      ['blizzard', '暴風雪', '冰刺一直從你腳下冒出來，不要停。', { d: 6.5, rage: true }],
      FALL] },
  { key: 'imp', home: 'magma', spec: MONSTERS.magma, span: 1.5,
    about: '熔岩凝固時跑出來的小鬼，在熔岩裡也能游泳。一隻不可怕，一群就難說了。',
    moves: [
      ['Rake', '爪擊', '搆得很短，退一步就打不到。', { d: 1.4 }],
      ['Combo2', '撲咬', '整隻飛撲過來，往旁邊閃。', { d: 3.8 }],
      ['Combo3', '熔渣彈', '紅圈是落點，之後還會燒一會兒，別踩進去。', { d: 6 }],
      FALL] },
  { key: 'imp_elite', home: 'magma', spec: CHIEFS.magma, span: 2.8,
    about: '吃得最多、長得最大的熔渣鬼，搶了別人的鐵冠戴在頭上。那對破翅膀還真的飛得起來。',
    moves: [
      ['Rake', '岩爪', '手套是玄武岩做的，退兩步。', { d: 1.9 }],
      ['Combo2', '撲咬', '整隻飛撲過來，往旁邊閃。', { d: 4.2 }],
      ['Combo3', '三連熔渣', '三個紅圈：你腳下和左右兩邊。往前或往後走。', { d: 6 }],
      ['Dive', '墜焰', '紅圈會跟著你，快落地時才停住，那一刻閃開。拳頭卡在地上時打它更痛。', { d: 5.5 }],
      FALL] },
  { key: 'dragon', home: 'magma', spec: LORDS.magma, boss: true, span: 5.4,
    about: '睡在熔淵底下的飛龍，鱗片縫裡都是岩漿。整座祭壇就是為了不要吵醒牠而蓋的。',
    fury: '吐息會左右橫掃，並且會喚下「隕火天降」。',
    moves: [
      ['enter', '登場', '從空中落下，震得四周的火盆都倒了。', { d: 9 }],
      ['bite', '撕咬', '紅圈在牠嘴巴下面，讓開就能打牠的頭。', { d: 3.8 }],
      ['tail', '甩尾', '你在牠背後時才會用：跳起來，或回到牠正面。', { d: 3.6, away: true }],
      ['slam', '震翼', '牠人立起來就退開，再跳過震波。', { d: 3.6 }],
      ['breath', '烈焰吐息', '躲到側面、背後或柱子後面；吐完會喘氣。', { d: 6 }],
      ['swoop', '焚天俯衝', '先躲火球的紅圈，再離開俯衝的跑道。牠落地會累，趁機反擊。', { d: 7 }],
      ['pounce', '天降', '隔著熔岩也追得過來，離開紅圈。', { d: 11 }],
      ['rain', '隕火天降', '四周都是落點，找空隙一直走。', { d: 7, rage: true }],
      FALL] },
  { key: 'fox', home: 'sky', spec: MONSTERS.sky, span: 1.8,
    about: '白狐面具下只有一件燒著藍火的袍子。神苑沒有人之後，它們還在打掃。',
    moves: [
      ['Foxfire', '狐火', '三團火輪流追過來，揮一下就能打掉。', { d: 7 }],
      ['Combo2', '拂袖', '貼近它時的反擊，退一步。', { d: 2.0 }],
      ['Combo3', '狐火蓮華', '腳下和四周依序開出火柱，往圈外走。', { d: 6 }],
      ['blink', '隱身', '被貼身太久就會消失，再從別處出現。', { d: 2.4 }],
      FALL] },
  { key: 'fox_elite', home: 'sky', spec: CHIEFS.sky, span: 2.6,
    about: '戴著笑臉鬼面的狐靈。她把每一個迷路的人都收成一張面具，帶在身邊。',
    moves: [
      ['Foxfire', '緋狐火', '五團火輪流追過來，揮一下就能打掉。', { d: 7 }],
      ['Combo2', '拂袖', '貼近她時的反擊，退兩步。', { d: 2.2 }],
      ['Combo3', '緋蓮', '兩圈火柱由內往外開，腳下的熄了就站回來。', { d: 6 }],
      ['Seal', '緋符陣', '一圈符紙慢慢縮進來，正中央最後會爆。從缺口走出去，或打落一張符再走。', { d: 6 }],
      ['blink', '隱身', '被貼身太久就會消失，再從別處出現。', { d: 2.4 }],
      FALL] },
  { key: 'tenko', home: 'sky', spec: LORDS.sky, boss: true, span: 4.4,
    about: '修成九尾的天狐，雲宮的主人。每一條尾巴的尖端都養著一朵火。',
    fury: '爪擊、尾鞭會接第二次，並且會用「神風」和「九星墜」。',
    moves: [
      ['enter', '登場', '九朵火從天上落成一圈，亮起來，牠就站在那裡。', { d: 8 }],
      ['claw', '爪擊', '往後或繞到旁邊。', { d: 3.0 }],
      ['lash', '九尾鞭', '九條尾巴九條線，站在兩條線中間。', { d: 6 }],
      ['dash', '瞬身連', '化成藍火沿著跑道衝，一次一次往旁邊讓。', { d: 6.5 }],
      ['fires', '九尾狐火', '尾巴上的火會追人，打一下就滅一朵。', { d: 7 }],
      ['lotus', '狐火蓮華', '三圈火由內往外開：第一圈熄了就往裡走。', { d: 4.6 }],
      ['leap', '天狐躍', '隔著雲海也跳得過來，離開紅圈。', { d: 11 }],
      ['gale', '神風', '會把你吹下雲海。逆風跑，或躲到石頭後面。', { d: 6, rage: true }],
      ['stars', '九星墜', '九顆星落在你四周，一直移動。', { d: 7, rage: true }],
      FALL] },
  { key: 'crab', home: 'deep', spec: MONSTERS.deep, span: 2.6,
    about: '宮門的衛士走了以後，寄居蟹撿了他們的三叉戟，也撿了他們的差事。背上的海螺是自己挑的，門口還掛著一顆珍珠當燈。',
    moves: [
      ['guard', '盾螯', '正面的輕擊大多會被擋下。用重擊打破它（連段第三擊、蓄力、下落），或繞到側面和背後。', { d: 2.1, sec: 2.5 }],
      ['Smash', '盾螯重砸', '離開紅圈。盾會卡在地上一下子，這時打它更痛。', { d: 1.9 }],
      ['Combo2', '三叉突刺', '沿著地上標出的長條刺過來，往旁邊跨一步。', { d: 4.0 }],
      ['Combo3', '吐泡', '泡泡飄得慢，揮一下就破，也可以繞開。', { d: 6 }],
      FALL] },
  { key: 'crab_elite', home: 'deep', spec: CHIEFS.deep, span: 3.4,
    about: '最大的那顆海螺、最後一位海后的珠冠，都歸了牠。盾上的金貝是宮裡的徽章，敲一下，整條長廊都聽得見。',
    moves: [
      ['guard', '盾螯', '和蟹衛一樣：重擊破盾，或繞到側面和背後。', { d: 2.4, sec: 2.5 }],
      ['Smash', '金貝重砸', '離開紅圈，再跳過往外推的水波。', { d: 2.2 }],
      ['Combo2', '三叉突刺', '衝得更遠、長條更寬，往旁邊跨一大步。', { d: 4.8 }],
      ['Combo3', '珠沫', '一大片泡泡：揮開正面的幾顆，從缺口走過去。', { d: 6 }],
      ['Spin', '旋螺', '縮進殼裡轉著追人，撞牆會彈回來。側身讓開就好，等牠轉暈了再打，傷害將近兩倍。', { d: 6 }],
      FALL] },
  { key: 'kraken', home: 'deep', spec: LORDS.deep, boss: true, span: 5.2,
    about: '海宮沉下來之後才搬進來的大章魚，把沉船的錨和海王的金冠都據為己有。身上的藍環越亮，牠越生氣。',
    fury: '沉錨後左臂跟著砸、旋錨多轉一圈、觸手更多、墨潮多衝一次。',
    moves: [
      ['enter', '登場', '地上漫開一攤墨，八隻腳先伸出來，接著整隻鑽出來。', { d: 8 }],
      ['slam', '沉錨', '船錨砸在前方的長條上，往旁邊跨一步就好。', { d: 4.2 }],
      ['whip', '腕鞭', '左臂直直打下來，比錨快，範圍比較窄。', { d: 3.6 }],
      ['clasp', '八腕合抱', '貼在牠身上太久，八隻腳會一起收攏：離開紅圈，或閃避。', { d: 2.4 }],
      ['whirl', '旋錨', '錨貼著地面繞圈，每次掃到面前就跳過去。', { d: 4.4 }],
      ['reach', '海觸', '觸手從你腳下的紅圈鑽出來，一直移動；這時牠自己動不了。', { d: 7 }],
      ['ink', '墨潮', '四周變黑，只看得見藍環。離開地上標出的跑道。', { d: 7 }],
      ['maelstrom', '歸墟', '整片海往牠嘴裡轉，往外跑、用閃避掙脫。合攏之後牠會喘氣，傷害加倍。', { d: 5 }],
      ['tide', '喚潮', '叫來一道暗流，離開地上發亮的水道。', { d: 6 }],
      ['leap', '覆海', '離得太遠牠就會游到你頭上再落下，離開紅圈。', { d: 11 }],
      FALL] },
];
for (const E of CODEX) {
  E.spec ??= ROSTER.find((c) => c.id === E.id);
  E.name ??= E.spec.name;
  E.role ??= E.spec.role;
  E.hint ??= E.spec.hint;
}
// which page of the book a felled opponent belongs to (null: a rival character)
export const pageOf = (f) => (f.a.spec.monster ? f.a.spec.id : f.witch ? 'witch' : f.boss ? 'mecha' : null);

const STILL = { x: 0, y: 0, face: null, aimYaw: null };
const DO = {
  slam: (g, f) => g.bossSlam(f, g.player.pos.x, g.player.pos.z), barrage: (g, f) => g.bossBarrage(f),
  // the shield: two light blows of the hero's glance off it, the third is a heavy one
  guard(g, f) {
    const P = g.player, yaw = Math.atan2(f.pos.x - P.pos.x, f.pos.z - P.pos.z), dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), run = g.run;
    [0.2, 0.85, 1.5].forEach((t, i) => g.later(t, () => {
      if (!g.show || !f.alive || g.run !== run) return;
      P._attack(null, yaw);
      g.later(P.atk.hitT / P.atk.speed * 0.95, () => { if (g.show && f.alive) g._damage(f, P, dir, 8 + 16 * (i > 1), i > 1); });
    }));
  },
  ring: (g, f) => g.witchRing(f), pools: (g, f) => g.witchPools(f),
  blink: (g, f) => (f.witch ? g.witchBlink(f) : g.blink(f, { color: f.a.spec.wisp || '#8fc4ff', r0: 5, r1: 3 })),
};

export class Codex {
  // onchange(): something the page shows has changed; free(): how much of the window the page covers { left, right, top, bottom } (px)
  constructor(game, { onchange, onload, free }) {
    Object.assign(this, { game, onchange, onload, free, entry: null, want: null, loading: null, act: null, rage: false, n: 0 });
    this.yaw = 0.75; this.tilt = 0.2; this.zoom = 1; this.touchedT = 9;
    this.at = new THREE.Vector3();
  }

  get on() { return !!this.want; }

  // to this page of the book; asked again while a scene is on its way, the last one asked for wins. Rejects if a download fails
  show(key) {
    this.want = CODEX.find((E) => E.key === key) || CODEX[0];
    if (!this.running) this._start();
    return (this.loading ??= this._go().finally(() => { this.loading = null; this.onchange?.(); }));
  }

  async _go() {
    const g = this.game;
    while (this.want && this.entry !== this.want) {
      const E = this.want;
      this.f = this.act = null;
      if (g.levelId !== E.home) {
        this.onload?.(E.home, 0);
        await g.setLevel(E.home, (_, n) => this.want === E && this.onload?.(E.home, n));
      }
      if (this.want !== E) continue;
      this.rage = false;
      this.entry = E;
      try { await this._stage(E.moves[0][3].d); } catch (e) { this.entry = null; throw e; }
      this.onload?.(null);
      if (this.want === E && E.moves[0][0] === 'enter') this.play(0, true);
    }
  }

  // puts the two of them on the field, `dist` apart with nothing between them
  async _stage(dist, away = false) {
    const g = this.game, E = this.entry, n = ++this.n;
    // (seen from close by, so the full model; a field of five makes do with the light one)
    const actor = await Actor.load(E.spec, null, g.quality === 'low' ? E.spec.lod || E.spec.url : E.spec.url, E.scale || 1);
    if (n !== this.n || !this.want) return void actor.dispose();
    const lord = !!E.spec.lord, L = g.level, P = g.player;
    g._sweep();
    g.run = (g.run || 0) + 1;
    g.props.restock();
    g.braziers.relight();
    g.pillars.restore();
    g.RD = DIFFS.normal;
    g.mode = 'play';
    g.show = true;
    g.wave = 0;
    g.endless = g.voyage = false;
    g._spawnWave({ actors: [actor], hp: 1e4, speed: 0.9, boss: !!E.boss, kind: lord ? 'lord' : E.id === 'witch' ? 'witch' : undefined });
    g.pending = {};                                     // (no wave is to follow)
    const f = (this.f = g.enemies[0]);
    this.order = null;
    f.brain.think = () => { const o = this.order || STILL; this.order = null; return o; };
    const [cx, cz] = L.drySpot(0, 0, 2), S = this._spot(cx, cz, dist);
    f.spawn(S.x, 0, S.z, S.yaw + (away ? Math.PI : 0));
    P.spawn(S.px, 0, S.pz, S.yaw + Math.PI);
    f.came = true;
    this.base = S.yaw;
    g.fx.clear();
    g.traps.reset();
    g.traps.wait = 1e4;
    if (g.tide) { g.tide.reset(); g.tide.t = 1e4; }          // (no current but the one it calls)
    for (let i = 0; i < 3; i++) g.step(1 / 60, STILL);
    g.events.length = 0;
    this._aim(0, true);
  }

  _spot(cx, cz, dist) {
    const L = this.game.level;
    let S = null;
    for (let k = 0; k < 60; k++) {
      const t = 0.6 + (k / 60) * 6.283, sx = Math.sin(t) * dist / 2, sz = Math.cos(t) * dist / 2;
      let ok = true;
      for (let u = -1.6; ok && u <= 1.6; u += 0.1) ok = L.isDry(cx + sx * u, cz + sz * u, 1);
      if (ok || !S) S = { x: cx - sx, z: cz - sz, px: cx + sx, pz: cz + sz, yaw: Math.atan2(sx, sz) };
      if (ok) break;
    }
    return S;
  }

  // its i-th move, from the beginning (now: it stands there already)
  async play(i, now = false) {
    const E = this.entry, m = E?.moves[i];
    if (!m || (this.loading && !now)) return;
    const [what, , , { d = 5, away = false, rage = false } = {}] = m;
    if (!now) await this._stage(d, away);
    const g = this.game, f = this.f;
    if (this.entry !== E || !f || !this.want) return;
    f.rage = !!E.boss && what !== 'enter' && what !== 'fall' && (rage || this.rage);
    this.act = { i, t: 0, idle: 0 };
    const yaw = Math.atan2(g.player.pos.x - f.pos.x, g.player.pos.z - f.pos.z);
    if (what === 'fall') { f.hp = 0; g._kill(f, new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), f.a.bonePos('chest', 0.6)); }
    else if (DO[what]) DO[what](g, f);
    else if (E.spec.strikes?.[what]) { f.strikeName = what; this.order = { x: 0, y: 0, attack: true, face: yaw, aimYaw: yaw }; }
    else if (what === 'beam' || what === 'bolt') this.order = { x: 0, y: 0, attack: true, face: yaw, aimYaw: yaw };
    else g.bossMove(f, what);
    this.onchange?.();
  }

  setRage(on) {
    this.rage = on;
    if (this.f?.alive && !this.act) this.f.rage = on;
    this.onchange?.();
  }

  turn(dx, dy) {
    this.yaw -= dx * 0.008;
    this.tilt = THREE.MathUtils.clamp(this.tilt + dy * 0.005, 0.02, 1.2);
    this.touchedT = 0;
  }

  zoomBy(k) { this.zoom = THREE.MathUtils.clamp(this.zoom * k, 0.45, 1.9); this.touchedT = 0; }

  // looks at it (while it shows a move: at the two of them), in the part of the window the page leaves free
  _aim(dt, cut = false) {
    const g = this.game, f = this.f, E = this.entry, c = g.camera, W = innerWidth, H = innerHeight, F = this.free();
    if (!f) return;
    if (!this.act && (this.touchedT += dt) > 3) this.yaw += dt * 0.16;
    const w = Math.max(80, W - F.left - F.right), h = Math.max(80, H - F.top - F.bottom), P = g.player.pos, acting = this.act && E.moves[this.act.i][0] !== 'fall';
    const low = this.game.level.terrain(f.pos.x, f.pos.z), y = Math.max(f.pos.y, low - 0.5);
    const to = new THREE.Vector3(f.pos.x, y + f.a.height * 0.52, f.pos.z), a = this.base + this.yaw, up = this.tilt;
    let wide = E.span * 1.15, tall = f.a.height * 1.35;
    if (acting) { to.lerp(new THREE.Vector3(P.x, y + f.a.height * 0.45, P.z), 0.42); tall = Math.max(tall, f.a.height * 1.2 + 0.8); }
    else if (this.act) { wide = Math.max(wide, 5.5); tall *= 1.25; }
    // as far off as it takes to have both of them, whole, between the panels
    const tan = Math.tan((c.fov * Math.PI) / 360), tx = tan * c.aspect * (w / W), ty = tan * (h / H);
    let D = tall / (2 * ty) + E.span * 0.3;
    for (const [p, r] of acting ? [[f.pos, wide / 2], [P, 0.6]] : [[f.pos, wide / 2]]) {
      const x = p.x - to.x, z = p.z - to.z, off = Math.abs(x * Math.cos(a) - z * Math.sin(a)), near = (x * Math.sin(a) + z * Math.cos(a)) * Math.cos(up);
      D = Math.max(D, near + r * 0.3 + (off + r) / tx);
      wide = Math.max(wide, 2 * near + r);
    }
    D = Math.min(D, 19) * this.zoom;
    const k = cut ? 1 : 1 - Math.exp(-dt * 3.2);
    this.at.lerp(to, k);
    this.D = cut ? D : this.D + (D - this.D) * k;
    c.position.set(this.at.x + Math.sin(a) * Math.cos(up) * this.D, this.at.y + Math.sin(up) * this.D, this.at.z + Math.cos(a) * Math.cos(up) * this.D);
    c.position.y = Math.max(c.position.y, g.level.terrain(c.position.x, c.position.z) + 0.35);
    c.up.set(0, 1, 0);
    c.lookAt(this.at);
    // pillars and walls between the camera and the stage are cut away, the floor is not
    const half = Math.atan(tan), high = c.position.y - low, down = Math.asin(THREE.MathUtils.clamp((c.position.y - this.at.y) / this.D, -1, 1)) + half;
    c.near = Math.max(0.1, Math.min(this.D - wide * 0.5 - 1.6, down > 0.02 ? (0.9 * high * Math.cos(half)) / Math.sin(down) : 1e3));
    c.setViewOffset(W, H, Math.round((F.right - F.left) / 2), Math.round((F.bottom - F.top) / 2), W, H);
    c.updateMatrixWorld();
    g.sky.position.copy(c.position);
  }

  frame(dt) {
    const g = this.game, f = this.f, P = g.player;
    if (f && this.want) {
      const n = Math.max(1, Math.ceil(dt * 60 - 0.01));
      P.hp = P.maxHp;
      for (let i = 0; i < n; i++) { P.invuln = 1; g.step(dt / n, STILL); }
      if (this.act) {
        const A = this.act;
        A.t += dt;
        A.idle = f.alive && f.state === 'move' && f.grounded ? A.idle + dt : 0;
        if (f.gone || !g.enemies.includes(f) || A.t > 16) { this.act = null; this.f = null; this._stage(this.entry.moves[0][3].d).catch(() => {}); this.onchange?.(); return; }
        if (f.alive && A.t > (this.entry.moves[A.i][3].sec ?? 0.4) && A.idle > 1.4) { this.act = null; f.rage = !!this.entry.boss && this.rage; this.onchange?.(); }
      }
      this._aim(dt);
    }
    g.render();
    g.hud?.(g);
  }

  _start() {
    this.running = true;
    const id = (this.loop = {});
    let last = performance.now();
    const loop = (now) => {
      if (this.loop !== id) return;
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (!document.hidden && !this.held) this.frame(dt);
    };
    requestAnimationFrame(loop);
  }

  // the field is the game's again (resolves once a scene still on its way has come down)
  async close() {
    this.want = null;
    this.n++;
    this.loop = null;
    this.running = false;
    this.f = this.act = this.entry = null;
    await this.loading?.catch(() => {});
    const c = this.game.camera;
    c.clearViewOffset();
    c.near = 0.1;
    c.updateProjectionMatrix();
    this.game.show = false;
    this.game.reset();
  }
}
