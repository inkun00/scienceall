import React from 'react';
import {
  AudioLines, Flag, ArrowLeft, BookOpen, Box, Check, ChevronDown, ChevronLeft, ChevronRight,
  ClipboardList, CloudSun, Compass, Download, Droplet, FlaskConical, Gauge, HeartPulse,
  Leaf, Magnet, Maximize2, Microscope, Minimize2, MoonStar, Mountain, NotebookPen, PawPrint, Plus, Minus, RotateCcw,
  Ruler, Scale, Search, Settings, Sparkles, Sprout, Thermometer, Waves, X, LockKeyhole, Backpack,
} from 'lucide-react';

const icons = {
  flag: Flag, audio: AudioLines, back: ArrowLeft, book: BookOpen, box: Box, check: Check, down: ChevronDown,
  left: ChevronLeft, right: ChevronRight, records: ClipboardList, cloud: CloudSun, compass: Compass,
  download: Download, droplet: Droplet, flask: FlaskConical, gauge: Gauge, heart: HeartPulse, leaf: Leaf,
  magnet: Magnet, lab: Microscope, moon: MoonStar, mountain: Mountain, notebook: NotebookPen,
  paw: PawPrint, plus: Plus, minus: Minus, reset: RotateCcw, ruler: Ruler, scale: Scale, search: Search,
  settings: Settings, spark: Sparkles, sprout: Sprout, thermometer: Thermometer, waves: Waves,
  close: X, lock: LockKeyhole, backpack: Backpack, maximize: Maximize2, minimize: Minimize2,
};

export function Icon({ name, size = 20, ...props }) {
  const Element = icons[name] ?? Compass;
  return <Element size={size} strokeWidth={2} aria-hidden="true" {...props} />;
}
