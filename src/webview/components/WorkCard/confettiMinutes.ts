import { createContext, useContext } from "react";
import { CONFETTI_MINUTES_DEFAULT } from "../../../core/cards/confetti.ts";

/** `romeo-azdo.cards.confettiMinutes` (022 FR-017): how long a finished card keeps its confetti; 0 = off. */
export const ConfettiMinutesContext = createContext<number>(CONFETTI_MINUTES_DEFAULT);

export const useConfettiMinutes = (): number => useContext(ConfettiMinutesContext);
