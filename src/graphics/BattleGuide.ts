import Phaser from 'phaser';
import { CHARMS, charmDescription } from '../data/charms';
import { ATTACK_ITEM_COOLDOWN_MS } from '../data/items';
import { MAGE_SPELLS } from '../data/mageSpells';
import { getClassSkill } from '../data/skills';
import type { Player } from '../entities/Player';
import { drawHudPlate, UI_FONT } from '../systems/BattleHud';

/** Single-screen guide. The backdrop also prevents clicks from reaching quick slots below it. */
export function battleGuide(
  scene: Phaser.Scene,
  player: Player,
  solo: boolean,
  arena: boolean,
  close: () => void,
  exit: () => void
) {
  const cls = player.classDef;
  const layout = scene.add.container(480, 270).setScrollFactor(0).setDepth(7900).setVisible(false);
  layout.add(scene.add.rectangle(0, 0, 976, 560, 0x070511, 0.81).setInteractive());
  const border = scene.add.graphics();
  drawHudPlate(border, -443, -251, 886, 502);
  border.fillStyle(0xae845f, 0.4).fillRect(0, -189, 1, 387).fillRect(-418, 201, 836, 1);
  layout.add(border);
  const label = (x: number, y: number, msg: string, size: number, color: string, limit: number, bold = false) => {
    const t = scene.add
      .text(x, y, msg, {
        fontFamily: UI_FONT,
        fontSize: size + 'px',
        resolution: 2,
        fontStyle: bold ? 'bold' : 'normal',
        color,
      })
      .setOrigin(0, 0.5);
    if (t.width > limit) t.setScale(limit / t.width);
    layout.add(t);
    return t;
  };
  const category = (x: number, y: number, msg: string) => {
    border.fillStyle(0x473044, 0.66).fillRect(x, y - 13, 396, 26);
    border.fillStyle(0xe4b66e).fillRect(x, y - 13, 3, 26);
    label(x + 12, y, msg, 15, '#ffda90', 375, true);
  };
  const row = (x: number, y: number, key: string, action: string) => {
    label(x + 5, y, key, 14, '#8bdef5', 104, true);
    label(x + 118, y, action, 14, '#f4e0cf', 277);
  };
  const line = (x: number, y: number, msg: string, color = '#eedac6') => label(x + 5, y, msg, 14, color, 390);
  const left = -417,
    right = 21;
  label(left, -216, arena ? '90초 투기장' : '전투 수첩', 23, '#ffe09d', 195, true);
  label(
    -231,
    -215,
    solo ? '일시 정지' : '협동 플레이 중에도 전투가 계속됩니다',
    14,
    solo ? '#b9e6e8' : '#ff9682',
    315,
    true
  );
  label(288, -216, 'F2  화면 효과     M  음소거', 13, '#beaab7', 150);

  category(left, -175, '이동과 전투');
  row(left, -144, 'WASD  /  방향키', '이동     ·     Shift 또는 좌우 두 번으로 대시');
  row(left, -118, 'J  /  Z', '2타 적중 직후   J 연타 · I 뒤잡기 · K 백점프');
  row(left, -92, 'K  /  X  /  Space', '점프     ·     빠르게 두 번 눌러 백점프');
  row(left, -66, 'I  /  F', '슬라이딩     ·     상단 공격과 함정 회피');
  row(left, -40, 'L  /  C', '가드 · 저스트 가드   /   마법 방어는 레오니스만');
  row(left, -14, '가드 + ↓ / J', '앉기 (상단 회피) · 앉아 베기 / 다운 추격');
  row(left, 12, 'U  /  ↓→ J', cls.specialNameKo + '   ·   적중 시 충전');
  row(left, 38, 'J + K', cls.megaCrashNameKo + '   ·   피격 중 탈출   HP −' + player.getMegaCrashHpCost());
  const mage = cls.id === 'mage';
  category(left, 73, mage ? '주문과 탐색' : '장비와 탐색');
  if (mage) {
    row(left, 105, '1 / 2 / 3', MAGE_SPELLS.slice(0, 3).map((s) => s.nameKo).join('  /  '));
    row(left, 131, '4 / 5 / 6', [...MAGE_SPELLS.slice(3).map((s) => s.nameKo), '치유 물약'].join('  /  '));
    row(left, 157, 'Tab  /  Q  /  E', '링 메뉴   ·   ← → 선택   J 사용 / 장착');
  } else {
    row(left, 105, '1 / 2 / 3', '단검  /  성수  /  기름병');
    row(left, 131, '5 / 6 / 7', '물약  /  두루마리  /  주무기 교체');
    row(left, 157, 'Tab  /  Q  /  E', '링 메뉴   ·   실비아는 함정 상자 앞 ↑/E 해제');
  }
  if (arena) line(left, 183, '세 무리와 수문장을 격파하세요. 전투 중에만 시간이 흐릅니다.');
  else row(left, 183, '갈림길  ↑ ↓', '입구에서 길게 누르기   ·   비밀 문 ↑ 또는 E');

  category(right, -175, '일식과 묘기');
  row(right, -144, 'R   ·   1칸', '섬광 돌파   ·   적을 관통하며 짧게 회피');
  row(right, -118, 'L + R   ·   3칸', '6초간 특수기 자동 충전 · 공격력 +30%');
  const charge = player.bonuses.lightCharge === 'heavy' ? '½' : '¼';
  line(right, -92, `근접 공격 ${charge}칸   ·   강공격 ½칸   ·   저스트 가드 1칸`);
  line(right, -66, '절명타로 마지막 타격의 피해를 45% 높이고 1칸 충전');
  line(right, -40, '벽 충돌 튕김 · 다운 적 추격(↓+J) · 낙법(피격 중 점프)');
  line(right, -14, '무피격 + 6연타 + 묘기 = S등급 50 G  ·  ' +
    (arena ? '경험치로 즉시 레벨업' : '↑는 클리어 시 오를 레벨 수'), '#ffdc8b');
  line(right, 12, '비밀방 저주 무기는 30회 공격으로 전설 해방 · 알현실 태양의 종 3회 공명');
  line(
    right,
    38,
    arena
      ? '한 무리마다 HP 15와 일식 1칸 회복   ·   남은 초당 100점'
      : cls.id === 'mage'
        ? '보급품으로 주문 재충전 · 치유 물약은 6번에 보관'
        : `공격 아이템 공통 대기 ${ATTACK_ITEM_COOLDOWN_MS / 1000}초 · ${solo ? '성수 정화 · 기름병 화염' : '쓰러진 동료 곁에서 부활 지원'}`
  );
  category(right, 73, cls.nameKo + '   ◆   ' + cls.passiveNameKo);
  line(right, 104, cls.passiveSummaryKo, cls.accentHex);
  line(right, 130, cls.combatTraitKo);
  if (arena) {
    line(right, 156, '도전할 때마다 배경, 몬스터, 수문장이 무작위로 바뀝니다.');
    line(right, 182, '이 브라우저에 지역과 직업별 최고 점수를 저장합니다.');
  } else {
    for (const [idx, id] of (['stun_strike', 'rising_launcher'] as const).entries()) {
      const skill = getClassSkill(cls.id, id);
      line(right, 156 + idx * 26, '상점 비급    ' + skill.nameKo + '     ·     ' + skill.commandKo, '#d7c0eb');
    }
  }

  if (player.charms.length) {
    label(-415, 225, '부적', 14, '#ffdc85', 52, true);
    const note = label(-416, 183, '', 14, '#ffdc85', 394, true)
      .setBackgroundColor('#24172f')
      .setPadding(8, 6)
      .setVisible(false);
    player.charms.forEach((id, i) => {
      const charm = CHARMS[id];
      const icon = scene.add
        .image(-354 + i * 38, 225, charm.iconKey)
        .setDisplaySize(30, 30)
        .setInteractive({ useHandCursor: true });
      layout.add(icon);
      icon.on('pointerover', () => {
        note.setText(charm.nameKo + '   ·   ' + charmDescription(id, cls.id));
        note.setScale(Math.min(1, 394 / note.width)).setVisible(true);
      });
      icon.on('pointerout', () => note.setVisible(false));
    });
  }

  const resume = scene.add
    .rectangle(0, 225, 208, 32, 0x6a412b)
    .setStrokeStyle(1, 0xf3c686)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', close);
  layout.add(resume);
  label(-73, 225, '계속하기     [ H  /  Esc ]', 15, '#ffe5a6', 160, true);
  if (solo) {
    const quit = label(310, 226, '영웅 선택으로', 14, '#e9b2a8', 112, true).setInteractive({ useHandCursor: true });
    const reset = () => quit.setText('영웅 선택으로');
    quit.on('pointerout', reset);
    quit.on('pointerdown', () => {
      if (quit.text === '영웅 선택으로') {
        quit.setText('포기하려면 한 번 더');
        scene.time.delayedCall(3000, reset);
      } else exit();
    });
  }
  return layout;
}
