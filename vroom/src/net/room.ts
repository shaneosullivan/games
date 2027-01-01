import {
  Room as AnyRoom,
  RoomRules,
  codeFromText as codeIn,
  tidyCode as tidied,
} from "../../../shared/room";
import {NET} from "../config";
import {Control, tidyControl} from "./protocol";

// Vroom's own kind of room. How two screens find each other and talk is in
// shared/room.ts, which Kinsale uses too; this is only what is said in it, and
// the numbers.

const RULES: RoomRules<Control> = {game: "vroom", tidy: tidyControl, ...NET};

export type Room = AnyRoom<Control>;
export const Room = {
  open: (): Promise<Room> => AnyRoom.open(RULES),
  join: (code: string): Promise<Room> => AnyRoom.join(RULES, code),
};

export const tidyCode = (raw: string): string => tidied(raw, NET);
export const codeFromText = (raw: string): string => codeIn(raw, NET);
