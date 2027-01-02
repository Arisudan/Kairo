// Types for looks.js (realistic-game-graphics skill, three.js r182+ path).
import type { Camera, DirectionalLight, Scene, WebGLRenderer } from 'three';

/** One switch per look, 0 to 1. */
export const on: Record<'noise' | 'normal' | 'rough' | 'ao' | 'shadow' | 'sss' | 'mirror' | 'caustics' | 'rim' | 'fog' | 'bloom' | 'aces', { value: number }>;

export interface Looks {
	composer: { passes: Array<{ camera?: Camera }> };
	air: Record<string, { value: unknown }>;
	bloom: { value: number };
	glow: unknown;
	setSize(width: number, height: number): void;
	render(dt?: number): void;
}

export interface LooksOptions {
	exposure?: number;
	bloom?: number;
	bloomRadius?: number;
	bloomFrom?: number;
	aoRadius?: number;
	aoStrength?: number;
	density?: number;
	base?: number;
	falloff?: number;
	far?: number;
	shafts?: number;
	indoors?: boolean;
}

export function createLooks(renderer: WebGLRenderer, scene: Scene, camera: Camera, sun: DirectionalLight, options?: LooksOptions): Looks;
