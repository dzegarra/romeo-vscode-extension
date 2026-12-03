// The break siren (024 T010, FR-007): OLD's `alarm` notes (fun/sounds.ts), synthesized with the
// Web Audio API in the sidebar page: no audio file, no change to the CSP. It sounds once each time
// it becomes wanted (a shown branch is broken, `ci.baseBranchAlarmSound` is on, the view is
// visible) and is cut when it stops being wanted (fixed, hidden, the view hidden).

export interface Note {
  /** Hz */
  frequency: number;
  /** Seconds from the start of the sound */
  start: number;
  /** Seconds until it has faded out */
  duration: number;
  wave: "sine" | "square" | "triangle";
}

/** Peak gain of a note: quiet on purpose, it plays at work. */
export const SOUND_VOLUME = 0.12;

const E5 = 659.25;
const A5 = 880;
const SIREN_CYCLES = 3;
const SIREN_STEP = 0.3;

/** A two-tone siren (square waves, harsh on purpose). */
export const SIREN_NOTES: readonly Note[] = Array.from(
  { length: SIREN_CYCLES * 2 },
  (_, index) => ({
    frequency: index % 2 ? E5 : A5,
    start: index * SIREN_STEP,
    duration: SIREN_STEP,
    wave: "square" as const,
  }),
);

/** Seconds until the last note has faded out. */
export const SIREN_LENGTH = Math.max(...SIREN_NOTES.map((n) => n.start + n.duration));

/** Whether the siren should sound now. */
export const sirenWanted = (flag: boolean, visible: boolean): boolean => flag && visible;

/** What to do when the wish changes: start on the rising edge, stop on the falling one, else nothing. */
export function sirenStep(was: boolean, wanted: boolean): "start" | "stop" | undefined {
  if (wanted === was) return undefined;
  return wanted ? "start" : "stop";
}

export interface SirenPlayer {
  start(notes: readonly Note[]): void;
  stop(): void;
}

/** Follows the wish: `set` is called with the current wish, the player starts or stops on a change. */
export function createSiren(player: SirenPlayer): (wanted: boolean) => void {
  let was = false;
  return (wanted) => {
    const step = sirenStep(was, wanted);
    was = wanted;
    if (step === "start") player.start(SIREN_NOTES);
    else if (step === "stop") player.stop();
  };
}

/** The player of the page: oscillators with a quick attack and an exponential fade. Silent when the page may not play audio. */
export function webAudioPlayer(): SirenPlayer {
  let audio: AudioContext | undefined;
  let playing: OscillatorNode[] = [];
  const stop = () => {
    for (const oscillator of playing) {
      try {
        oscillator.stop();
      } catch {
        // already ended
      }
    }
    playing = [];
  };
  return {
    start(notes) {
      try {
        stop();
        audio ??= new AudioContext();
        const context = audio;
        if (context.state === "suspended") void context.resume();
        const now = context.currentTime;
        for (const note of notes) {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = note.wave;
          oscillator.frequency.value = note.frequency;
          const at = now + note.start;
          gain.gain.setValueAtTime(0.0001, at);
          gain.gain.exponentialRampToValueAtTime(SOUND_VOLUME, at + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, at + note.duration);
          oscillator.connect(gain).connect(context.destination);
          oscillator.start(at);
          oscillator.stop(at + note.duration + 0.05);
          playing.push(oscillator);
        }
      } catch {
        // No audio in this page: the siren stays silent
      }
    },
    stop,
  };
}
