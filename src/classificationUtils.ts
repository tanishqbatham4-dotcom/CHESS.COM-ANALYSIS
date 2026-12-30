import { CLASSIFICATION_META } from "./types";

export function classificationDot(cls: string): string {
  return CLASSIFICATION_META[cls]?.color ?? "#8b98a5";
}

export function classificationLabel(cls: string): string {
  return CLASSIFICATION_META[cls]?.label ?? cls;
}
