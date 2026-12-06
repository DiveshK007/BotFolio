// Browser half of render.mjs. The same portrait recipe serves private and uncatalogued pets on the site.
import { createPetPortraitRenderer } from "../../components/three/pet-portrait";

const portraits = createPetPortraitRenderer({ shadows: true });
Object.assign(window, {
  renderPet: (seed: string, hint: string, px: number, version: number) => portraits.render({ seed, hint, px, version }),
});
