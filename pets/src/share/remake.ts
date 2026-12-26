import {carveApart} from "../dog/carver";
import {Dog} from "../dog/dog";
import {WEAR, Wardrobe} from "../dog/wear";
import {pack} from "./pack";
import {breedOf, hairOf, isRecipe, readBack} from "./recipe";

/**
 * A shared dog as a model, whichever way it was stored.
 *
 * It is made again just as the shop makes one, and goes from there into the same
 * sort of file that used to be stored. So the page, and what it saves for other
 * apps, only have to know about the one kind; and the dogs that were shared as
 * models, before there were recipes, still work.
 */
export async function modelOf(file: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(file);
  if (!isRecipe(bytes)) {
    return file;
  }
  const recipe = readBack(bytes);
  const {words} = recipe;
  const breed = breedOf(recipe);
  const carved = await carveApart(breed.build);
  const dog = new Dog(breed, carved, hairOf(recipe, carved));
  dog.resize(words.grown);
  const {earL, earR} = dog.bones;
  const [lx, lz, rx, rz] = words.ears;
  earL.rotation.set(lx, 0, lz);
  earR.rotation.set(rx, 0, rz);
  dog.groom.settle();
  const wardrobe = new Wardrobe(dog);
  for (const [id, hex, spot] of words.worn) {
    if (
      WEAR.some(w => w.id === id) &&
      (spot === null || (spot >= 0 && spot < words.points))
    ) {
      wardrobe.add(id, hex, spot);
    }
  }
  const model = await pack(dog, words.called);
  wardrobe.clear();
  dog.dispose();
  return model;
}
