import * as THREE from 'three';
import { KallaraAnimationController } from '../characters/KallaraAnimationController';
import { KallaraSkeletonRigger } from '../characters/KallaraSkeletonRigger';

export class KallaraFirstPersonHands {
  private handModel: THREE.Group | null = null;
  private animationController: KallaraAnimationController | null = null;
  private skeletonRigger: KallaraSkeletonRigger | null = null;

  private leftHand: THREE.SkinnedMesh | null = null;
  private rightHand: THREE.SkinnedMesh | null = null;

  private currentGrip: 'idle' | 'weapon' | 'interact' = 'idle';
  private swingInProgress = false;

  constructor(private camera: THREE.PerspectiveCamera) {}

  /**
   * Initialize hands with a loaded glTF model
   * Expected: Model with SkinnedMesh 'Hand.L' and 'Hand.R'
   */
  async loadHandsModel(modelUrl: string): Promise<void> {
    try {
      const loader = new (await import('three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader();
      const gltf = await loader.loadAsync(modelUrl);

      this.handModel = gltf.scene as THREE.Group;
      this.handModel.position.set(0.2, -0.3, -0.5);
      this.camera.add(this.handModel);

      // Find hand meshes
      gltf.scene.traverse((child) => {
        if (child.name === 'Hand.L' && child instanceof THREE.SkinnedMesh) {
          this.leftHand = child;
        }
        if (child.name === 'Hand.R' && child instanceof THREE.SkinnedMesh) {
          this.rightHand = child;
        }
      });

      // Setup animation controller if we have hands
      if (this.rightHand) {
        this.animationController = new KallaraAnimationController(this.rightHand);
        this.skeletonRigger = new KallaraSkeletonRigger(this.rightHand);

        // Add animations from the model
        gltf.animations.forEach((clip) => {
          this.animationController?.addAnimationClip(clip.name, clip);
        });

        // Play default idle animation
        this.playIdleAnimation();
      }

      console.log('✓ First-person hands loaded');
    } catch (err) {
      console.error('Failed to load hands model:', err);
    }
  }

  /**
   * Fallback: Create hands from basic geometry
   */
  createHandsFromGeometry(): void {
    this.handModel = new THREE.Group();
    this.handModel.position.set(0.2, -0.3, -0.5);

    // Right hand (visible in first-person)
    const handGeo = new THREE.BoxGeometry(0.08, 0.15, 0.1);
    const handMat = new THREE.MeshStandardMaterial({
      color: 0xc9a876,
      roughness: 0.5,
      metalness: 0,
    });
    const rightHandMesh = new THREE.Mesh(handGeo, handMat);
    rightHandMesh.position.set(0.05, 0, 0);
    this.rightHand = rightHandMesh as any;

    // Add fingers (simple boxes for now)
    const fingerGeo = new THREE.BoxGeometry(0.02, 0.06, 0.03);
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(fingerGeo, handMat);
      finger.position.set(0.02 + i * 0.015, -0.08, 0);
      rightHandMesh.add(finger);
    }

    this.handModel.add(rightHandMesh);
    this.camera.add(this.handModel);

    console.log('✓ First-person hands created from geometry');
  }

  /**
   * Play idle hand animation
   */
  playIdleAnimation(): void {
    if (!this.animationController) return;
    this.animationController.playAnimation('Idle', 0.3);
    this.currentGrip = 'idle';
  }

  /**
   * Play gripping animation for holding a weapon
   */
  playGripAnimation(weaponType: 'axe' | 'spear' | 'knife' | 'bow' = 'axe'): void {
    if (!this.animationController) return;

    const gripAnimName = `Grip_${weaponType}`;
    const hasAnimation = this.animationController.playAnimation(gripAnimName, 0.2);

    if (!hasAnimation) {
      // Fallback: generic grip
      this.animationController.playAnimation('Grip', 0.2);
    }

    this.currentGrip = 'weapon';
  }

  /**
   * Play swing animation
   */
  playSwingAnimation(power: number = 1): void {
    if (!this.animationController || this.swingInProgress) return;

    this.swingInProgress = true;
    const speedFactor = 0.5 + power * 0.5;
    this.animationController.playAnimation('Swing', 0.1);
    this.animationController.setAnimationSpeed(speedFactor);

    const duration = (this.animationController.getAnimationDuration('Swing') || 0.5) / speedFactor;
    setTimeout(() => {
      this.swingInProgress = false;
      if (this.currentGrip === 'weapon') {
        this.playGripAnimation();
      } else {
        this.playIdleAnimation();
      }
    }, duration * 1000);
  }

  /**
   * Play thrust animation (spear/knife)
   */
  playThrustAnimation(): void {
    if (!this.animationController || this.swingInProgress) return;

    this.swingInProgress = true;
    this.animationController.playAnimation('Thrust', 0.1);

    const duration = this.animationController.getAnimationDuration('Thrust') || 0.3;
    setTimeout(() => {
      this.swingInProgress = false;
      if (this.currentGrip === 'weapon') {
        this.playGripAnimation();
      } else {
        this.playIdleAnimation();
      }
    }, duration * 1000);
  }

  /**
   * Play drawing bow animation
   */
  playDrawBowAnimation(): void {
    if (!this.animationController) return;
    this.animationController.playAnimation('DrawBow', 0.2);
  }

  /**
   * Play interaction animation (picking up, building, etc.)
   */
  playInteractionAnimation(): void {
    if (!this.animationController) return;
    this.animationController.playAnimation('Interact', 0.2);
    this.currentGrip = 'interact';
  }

  /**
   * Play pain/injury reaction
   */
  playPainAnimation(): void {
    if (!this.animationController) return;
    this.animationController.playAnimation('Pain', 0.1);

    const duration = this.animationController.getAnimationDuration('Pain') || 0.5;
    setTimeout(() => {
      this.playIdleAnimation();
    }, duration * 1000);
  }

  /**
   * Update hand bobbing/sway based on movement
   */
  updateHandBob(velocity: THREE.Vector3, dt: number): void {
    if (!this.handModel) return;

    const speed = velocity.length();
    const bobAmount = Math.sin(Date.now() * 0.005) * speed * 0.002;
    const swayAmount = Math.cos(Date.now() * 0.003) * speed * 0.001;

    this.handModel.position.y = -0.3 + bobAmount;
    this.handModel.position.x = 0.2 + swayAmount;
  }

  /**
   * Procedurally animate hand to look at target
   */
  makeHandLookAt(target: THREE.Vector3): void {
    if (!this.skeletonRigger) return;

    const wristBone = this.skeletonRigger.getBone('Wrist.R') || this.skeletonRigger.getBone('Hand.R');
    if (wristBone) {
      this.skeletonRigger.lookAt('Wrist.R', target);
    }
  }

  /**
   * Make hand reach toward a position (uses IK)
   */
  makeHandReachTo(target: THREE.Vector3): void {
    if (!this.skeletonRigger) return;

    // Try to solve IK chain if set up
    const ikSolved = this.skeletonRigger.solveIK('arm_ik', target);
    if (!ikSolved) {
      // Fallback: just make hand look at target
      this.makeHandLookAt(target);
    }
  }

  /**
   * Get current hand position in world space
   */
  getHandPosition(): THREE.Vector3 {
    if (!this.rightHand) return new THREE.Vector3();

    const pos = new THREE.Vector3();
    this.rightHand.getWorldPosition(pos);
    return pos;
  }

  /**
   * Check if hand is currently swinging
   */
  isSwinging(): boolean {
    return this.swingInProgress;
  }

  /**
   * Update hands each frame
   */
  update(dt: number, velocity: THREE.Vector3): void {
    this.updateHandBob(velocity, dt);

    if (this.animationController) {
      this.animationController.update(dt);
    }
  }

  /**
   * Cleanup
   */
  dispose(): void {
    if (this.handModel) {
      this.camera.remove(this.handModel);
    }
    if (this.animationController) {
      this.animationController.dispose();
    }
    if (this.skeletonRigger) {
      this.skeletonRigger.dispose();
    }
  }
}
