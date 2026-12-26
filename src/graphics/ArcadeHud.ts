import Phaser from 'phaser';
import { UI_FONT, drawHudPlate } from '../systems/BattleHud';
import type { Award, Merit } from '../systems/ArcadeCombat';

const style = { fontFamily: UI_FONT, fontStyle: 'bold', resolution: 2 };

export class ArcadeHud {
  private goals: Phaser.GameObjects.Text[];
  private chain: Phaser.GameObjects.Graphics;
  private prompt: Phaser.GameObjects.Text;
  private lastCombo = 0;

  constructor(
    private scene: Phaser.Scene,
    cx: number,
    private counter: Phaser.GameObjects.Text
  ) {
    this.goals = ['무피격', '6연타', '묘기'].map((label, i) =>
      scene.add
        .text(cx + (i - 1) * 82, 39, label, { ...style, fontSize: '12px' })
        .setScrollFactor(0)
        .setDepth(6002)
        .setOrigin(0.5)
        .setVisible(false)
    );
    this.chain = scene.add.graphics().setScrollFactor(0).setDepth(6002);
    this.prompt = scene.add
      .text(0, 0, '', {
        ...style,
        fontSize: '14px',
        color: '#ffe6a1',
        stroke: '#211027',
        strokeThickness: 2,
        backgroundColor: '#241320',
        padding: { x: 7, y: 3 },
      })
      .setDepth(5250)
      .setOrigin(0.5)
      .setVisible(false);
    counter
      .setPosition(scene.scale.width - 22, 123)
      .setFontSize(20)
      .setFontStyle('bold italic');
  }

  sync(
    merit: Merit | undefined,
    count: number,
    timeLeft: number,
    canFinish: boolean,
    hero: { x: number; groundY: number; z: number },
    branch?: 'finish' | 'chain'
  ): void {
    const status = [merit?.unhurt, merit?.chain, merit?.technique];
    const labels = ['무피격', '6연타', '묘기'];
    this.goals.forEach((item, i) => {
      item.setVisible(!!merit);
      if (!merit) return;
      const text = (status[i] ? '◆  ' : i ? '◇  ' : '×  ') + labels[i];
      if (item.text !== text) item.setText(text).setColor(status[i] ? '#ffdb79' : i ? '#b2accb' : '#d98b8c');
    });
    const g = this.chain.clear();
    this.counter.setVisible(count >= 2);
    if (count >= 2) {
      const x = this.scene.scale.width - 119;
      const color = count >= 10 ? 0xff7540 : count >= 6 ? 0xffd15a : 0x72edff;
      const ratio = Phaser.Math.Clamp(timeLeft / 2600, 0, 1);
      g.fillStyle(0x170b20, 0.88).fillTriangle(x - 8, 137, x + 108, 102, x + 108, 137);
      g.fillStyle(0x1c1020).fillRect(x, 137, 107, 6);
      g.fillStyle(color).fillRect(x + 1, 138, 105 * ratio, 4);
      g.fillStyle(0xffffff, 0.7).fillRect(x + 1, 138, 105 * ratio, 1);
      if (count !== this.lastCombo) {
        this.scene.tweens.killTweensOf(this.counter);
        this.counter
          .setText(count + ' HIT')
          .setColor('#' + color.toString(16))
          .setScale(1.23);
        this.scene.tweens.add({ targets: this.counter, scale: 1, duration: 145, ease: 'Quad.easeOut' });
      }
    }
    this.lastCombo = count;
    this.prompt.setVisible(canFinish);
    if (this.prompt.visible) {
      const label = branch
        ? (branch === 'finish' ? 'J 절명타' : 'J 연타') + '  ·  I 뒤잡기  ·  K 백점프'
        : '◆ J  절명타';
      if (this.prompt.text !== label) this.prompt.setText(label).setColor('#ffdc6b');
      const edge = this.prompt.width / 2 + 5;
      const x = Phaser.Math.Clamp(hero.x - this.scene.cameras.main.scrollX, edge, this.scene.scale.width - edge);
      this.prompt.setPosition(
        Math.round(x + this.scene.cameras.main.scrollX),
        Math.round(hero.groundY - hero.z - 144)
      );
    }
  }
}

export function showAward(scene: Phaser.Scene, result: Award) {
  const medal = scene.add
    .container(scene.scale.width / 2, 166)
    .setScrollFactor(0)
    .setDepth(6020);
  const g = scene.add.graphics();
  drawHudPlate(g, -147, -25, 294, 50);
  const accent = result.rank === 'S' ? 0xffcc60 : result.rank === 'A' ? 0x76eaff : 0xd6c2f5;
  const color = '#' + accent.toString(16);
  g.fillStyle(accent, 0.16).fillTriangle(-144, 20, -144, -20, -66, -20);
  g.lineStyle(1, accent).strokeCircle(-117, 0, 20);
  g.lineStyle(1, accent, 0.5).strokeCircle(-117, 0, 17);
  const label = (x: number, y: number, msg: string, size: number, fill: string) =>
    scene.add.text(x, y, msg, { ...style, fontSize: size + 'px', color: fill }).setOrigin(0.5);
  const grade = label(-117, 0, result.rank, 26, color).setFontFamily('Georgia, serif').setFontStyle('bold italic');
  const reward = result.routeGold
    ? '돌파 성공    +' + result.gold + ' G  (추가 ' + result.routeGold + ' G 포함)'
    : '전투 완료    +' + result.score + ' PT    +' + result.gold + ' G';
  const title = label(19, -10, reward, 14, '#ffdf98');
  medal.add([g, grade, title]);
  const values = [result.unhurt, result.chain, result.technique];
  ['무피격', '6연타', '묘기'].forEach((part, i) =>
    medal.add(label(-55 + i * 74, 10, (values[i] ? '◆  ' : '◇  ') + part, 12, values[i] ? color : '#93889f'))
  );
  medal.setScale(1.22).setAlpha(0);
  scene.tweens.add({ targets: medal, alpha: 1, scale: 1, y: 150, duration: 155, ease: 'Cubic.easeOut' });
  scene.tweens.add({
    targets: medal,
    alpha: 0,
    y: 133,
    delay: 1650,
    duration: 280,
    onComplete: () => medal.destroy(),
  });
  return medal;
}
