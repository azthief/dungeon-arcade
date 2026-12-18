import { BaseStageScene } from './BaseStageScene';
import { prepareEnding } from '../intro/filmSource';

export class Stage5Scene extends BaseStageScene {
  private cancelEndingPreload?: () => void;

  constructor() {
    super('Stage5Scene', 'stage5');
  }

  public override update(time: number, delta: number): void {
    super.update(time, delta);
    if (!this.cancelEndingPreload && (this.boss || this.latestGuestSnapshot?.boss)) {
      const cancel = prepareEnding(this.classId);
      this.cancelEndingPreload = cancel;
      this.events.once('shutdown', () => {
        this.cancelEndingPreload = undefined;
        // EndingScene takes the element in the same transition. Release it
        // on defeat, disconnect, or any other exit that does not use it.
        window.setTimeout(cancel, 0);
      });
    }
  }
}
