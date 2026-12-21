declare module "threejs-components/build/backgrounds/liquid1.min.js" {
  export interface LiquidApp {
    three: {
      maxPixelRatio?: number;
      resize: () => void;
    };
    liquidPlane: {
      /** How much ripple speed survives each frame, 0 to 1 */
      attenuation: number;
      material: { metalness: number; roughness: number };
      uniforms: { displacementScale: { value: number } };
    };
    loadImage: (url: string) => Promise<void>;
    setRain: (enabled: boolean) => void;
  }

  export default function LiquidBackground(canvas: HTMLCanvasElement): LiquidApp;
}
