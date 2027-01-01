export type LocomotionState = 'idle' | 'walk' | 'jog' | 'sprint' | 'airborne' | 'landing';

export interface LocomotionOutput {
  state: LocomotionState;
  gaitPhase: number;
  verticalBob: number;
  lateralSway: number;
  rollLean: number;
  pitchLean: number;
  landingDip: number;
}

export class KallaraLocomotion {
  state: LocomotionState = 'idle';
  gaitPhase = 0;
  private idlePhase = 0;
  private landingDip = 0;
  private wasGrounded = true;
  private rollLean = 0;
  private pitchLean = 0;

  update(
    dt: number,
    horizSpeed: number,
    verticalVel: number,
    grounded: boolean,
    forwardInput: number,
    rightInput: number,
  ): LocomotionOutput {
    if (!this.wasGrounded && grounded && verticalVel < -1.8) {
      this.landingDip = Math.min(0.24, Math.abs(verticalVel) * 0.028);
      this.state = 'landing';
    }
    this.wasGrounded = grounded;
    this.landingDip = Math.max(0, this.landingDip - dt * 1.15);

    if (!grounded) {
      this.state = 'airborne';
    } else if (this.landingDip > 0.04) {
      this.state = 'landing';
    } else if (horizSpeed < 0.35) {
      this.state = 'idle';
    } else if (horizSpeed < 3.6) {
      this.state = 'walk';
    } else if (horizSpeed < 5.4) {
      this.state = 'jog';
    } else {
      this.state = 'sprint';
    }

    if (grounded && horizSpeed >= 0.35) {
      this.gaitPhase = (this.gaitPhase + dt * horizSpeed * 1.85) % (Math.PI * 2);
    } else {
      this.idlePhase = (this.idlePhase + dt * 1.8) % (Math.PI * 2);
    }

    const strideAmp = grounded ? Math.min(1, horizSpeed / 5.0) : 0;
    const verticalBob =
      grounded && horizSpeed >= 0.35
        ? Math.sin(this.gaitPhase * 2) * 0.035 * strideAmp
        : Math.sin(this.idlePhase) * 0.006;
    const lateralSway =
      grounded && horizSpeed >= 0.35 ? Math.cos(this.gaitPhase) * 0.018 * strideAmp : 0;

    const targetRoll = -rightInput * 0.02;
    const targetPitch = -forwardInput * 0.012 * strideAmp;
    this.rollLean += (targetRoll - this.rollLean) * Math.min(1, 10 * dt);
    this.pitchLean += (targetPitch - this.pitchLean) * Math.min(1, 10 * dt);

    return {
      state: this.state,
      gaitPhase: this.gaitPhase,
      verticalBob,
      lateralSway,
      rollLean: this.rollLean,
      pitchLean: this.pitchLean,
      landingDip: this.landingDip,
    };
  }
}
