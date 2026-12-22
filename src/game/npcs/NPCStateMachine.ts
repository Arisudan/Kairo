export type NPCState =
  | 'idle'
  | 'walking'
  | 'working'
  | 'sitting'
  | 'waiting'
  | 'talking'
  | 'listening'
  | 'looking'
  | 'stumbling'
  | 'recovering';

export class NPCStateMachine {
  state: NPCState = 'idle';
  private previousState: NPCState = 'idle';

  transition(next: NPCState) {
    if (this.state === next) return;
    this.state = next;
  }

  beginTalk(isSpeaker = true) {
    if (this.state !== 'talking' && this.state !== 'listening') {
      this.previousState = this.state;
    }
    this.state = isSpeaker ? 'talking' : 'listening';
  }

  endTalk() {
    if (this.state === 'talking' || this.state === 'listening') {
      this.state = (this.previousState === 'talking' || this.previousState === 'listening') ? 'idle' : this.previousState;
    }
  }

  clipForState(): string {
    switch (this.state) {
      case 'walking':
        return 'Player_Walk';
      case 'working':
        return 'Player_UseWorkstation';
      case 'sitting':
        return 'Player_Sit';
      case 'talking':
        return 'Player_Talk';
      case 'listening':
        return 'Player_Listen';
      case 'looking':
        return 'Player_LookAround';
      case 'stumbling':
        return 'Player_Stumble';
      case 'recovering':
        return 'Player_GetUp';
      case 'waiting':
      case 'idle':
      default:
        return 'Player_Breathe';
    }
  }
}
