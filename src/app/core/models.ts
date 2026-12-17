export type ToolMode = 'select' | 'wand' | 'erase' | 'restore' | 'eyedropper';

export type BackdropMode = 'checker-light' | 'checker-dark' | 'white' | 'slate' | 'custom';

export type BlendMode = 'source-over' | 'multiply' | 'screen' | 'overlay';

export type ExportFormat = 'png' | 'webp' | 'jpeg' | 'svg' | 'json';

export type ExportScope = 'canvas' | 'selected';

export type AlignmentType =
  | 'left'
  | 'center-h'
  | 'right'
  | 'top'
  | 'center-v'
  | 'bottom'
  | 'distribute-h'
  | 'distribute-v';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface AutoCutoutOptions {
  tolerance: number;
  feather: number;
  removeInteriorHoles: boolean;
  defringe: boolean;
}

export interface LayerItem {
  id: string;
  name: string;
  x: number;
  y: number;
  naturalWidth: number;
  naturalHeight: number;
  scale: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  flipX: boolean;
  flipY: boolean;
  blendMode: BlendMode;
  backgroundRemoved: boolean;
  transparentPercent: number;
  thumbnailUrl: string;
  lastCutoutOptions?: AutoCutoutOptions;
}

export interface CanvasPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

export interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SampleAsset {
  id: string;
  name: string;
  category: string;
  src: string;
}

export interface SvgLayerPayload {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  flipX: boolean;
  flipY: boolean;
  dataUrl: string;
}

export interface SerializedProjectLayer {
  id: string;
  name: string;
  x: number;
  y: number;
  naturalWidth: number;
  naturalHeight: number;
  scale: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  flipX: boolean;
  flipY: boolean;
  blendMode: BlendMode;
  backgroundRemoved: boolean;
  transparentPercent: number;
  originalDataUrl: string;
  workingDataUrl: string;
}

export interface SerializedProject {
  version: 1;
  app: 'ChromaCut Studio';
  canvasWidth: number;
  canvasHeight: number;
  backdropMode: BackdropMode;
  backdropColor: string;
  layers: SerializedProjectLayer[];
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  { id: 'square', label: 'Square 1080', width: 1080, height: 1080 },
  { id: 'portrait', label: 'Portrait 1350', width: 1080, height: 1350 },
  { id: 'landscape', label: 'Landscape 1920', width: 1920, height: 1080 },
  { id: 'product', label: 'Product 1200', width: 1200, height: 1200 },
];

export const SAMPLE_ASSETS: SampleAsset[] = [
  {
    id: 'sneaker',
    name: 'Coral Sneaker',
    category: 'Footwear',
    src: '/src/assets/images/sample_sneaker_studio_1797514938520.jpg',
  },
  {
    id: 'camera',
    name: 'Rangefinder Camera',
    category: 'Hardware',
    src: '/src/assets/images/sample_camera_vintage_1797514938122.jpg',
  },
  {
    id: 'monstera',
    name: 'Monstera Plant',
    category: 'Botanical',
    src: '/src/assets/images/sample_monstera_pot_1797514938956.jpg',
  },
  {
    id: 'headphones',
    name: 'Sage Headphones',
    category: 'Audio',
    src: '/src/assets/images/sample_headphones_audio_1797514939943.jpg',
  },
];
