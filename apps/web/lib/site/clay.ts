import SPRITES from "./clay-sprites.json";

/** Key of a pre-rendered clay sprite: the seed and hint DnaBot reads. scripts/pets/render.mjs writes the same keys. */
export const spriteKey = (seed: string, hint: string) => `${seed}--${hint.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

/** The clay sprite for this look (rendered from the hero stage's 3D pets), or undefined when none was rendered. */
export const claySprite = (seed: string, hint: string): string | undefined => (SPRITES as Record<string, string>)[spriteKey(seed, hint)];
