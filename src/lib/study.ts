import type { StudyColor } from '../types';

export const SUBJECT_COLORS: { key: StudyColor; label: string }[] = [
  { key: 'sage', label: 'Sage' },
  { key: 'sky', label: 'Sky' },
  { key: 'amber', label: 'Amber' },
  { key: 'violet', label: 'Violet' },
  { key: 'slate', label: 'Slate' },
  { key: 'clay', label: 'Clay' },
];

export function safeSubjectColor(value: string | null | undefined): StudyColor {
  return SUBJECT_COLORS.some((color) => color.key === value) ? (value as StudyColor) : 'sage';
}

export type StudyBackground = 'clean' | 'mist' | 'dune' | 'rain' | 'lofi' | 'night';

export interface StudyBackgroundOption {
  key: StudyBackground;
  label: string;
  kind: 'Static' | 'Animated';
}

export const STUDY_BACKGROUNDS: StudyBackgroundOption[] = [
  { key: 'clean', label: 'Clean', kind: 'Static' },
  { key: 'mist', label: 'Mist', kind: 'Static' },
  { key: 'dune', label: 'Dune', kind: 'Static' },
  { key: 'rain', label: 'Rain on glass', kind: 'Animated' },
  { key: 'lofi', label: 'Lofi desk', kind: 'Animated' },
  { key: 'night', label: 'Night particles', kind: 'Animated' },
];

export function safeStudyBackground(value: string | null | undefined): StudyBackground {
  return STUDY_BACKGROUNDS.some((option) => option.key === value) ? (value as StudyBackground) : 'clean';
}
