import { ArrowDownUp, FileImage, Files, Images, RotateCw, Scissors, ScanEye, Signature, Trash2 } from 'lucide-react';
import type { Tool } from './pdf/model';

export const groups: { label: string; tools: Tool[] }[] = [
  { label: 'tools', tools: ['merge', 'split', 'sign'] },
  { label: 'convert', tools: ['toImages', 'fromImages'] },
  { label: 'organize', tools: ['reorder', 'delete', 'rotate', 'preview'] },
];

export const tools = {
  merge: { Icon: Files, color: 'purple' },
  split: { Icon: Scissors, color: 'blue' },
  sign: { Icon: Signature, color: 'purple' },
  toImages: { Icon: FileImage, color: 'green' },
  fromImages: { Icon: Images, color: 'orange' },
  reorder: { Icon: ArrowDownUp, color: 'blue' },
  delete: { Icon: Trash2, color: 'rose' },
  rotate: { Icon: RotateCw, color: 'purple' },
  preview: { Icon: ScanEye, color: 'green' },
} as const;
