import {wordsIn} from "../../../shared/words";
import {KOREAN} from "./korean";

/** Says it in whichever language was chosen on the front page. Everything there
 *  is to read goes through this, and has a line in `korean.ts`. */
export const t = wordsIn(KOREAN);
