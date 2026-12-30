/** A decorative placeholder in a deck that a picture can later replace (see `placeDeckImage` in package.ts). */
export type ImageSlot = {
  slot_id: string;
  slide_number: number;
  /** The name of the placeholder shape in the slide (its object name in PowerPoint's selection pane). */
  shape_name: string;
  width_px: number;
  height_px: number;
  suggested_prompt: string;
  alt_text?: string;
};

/** The name a picture placeholder's shape carries in PowerPoint, by which placeDeckImage finds it again. */
export const slotShapeName = (id: string) => `RS Image Slot - ${id}`;

/** Pixels to the inch of a slot's size: PowerPoint's own, 96 to the inch. */
export const SLOT_DPI = 96;

/** The corner radius, in inches, of a placeholder and of the picture that replaces it. */
export const slotRadius = (w: number, h: number) => Math.min(0.16, Math.min(w, h) / 4);
