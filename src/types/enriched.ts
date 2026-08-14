import type { Trainingstagbuch } from './app';

export type EnrichedTrainingstagbuch = Trainingstagbuch & {
  uebungName: string;
};
