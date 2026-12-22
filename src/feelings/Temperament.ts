import type { ArchetypeId } from "../config/Archetypes";
import type { Gesture, Mood } from "./Feeling";

/** One acted beat; `{name}` in the thought becomes the other ball's name. */
export interface Act {
  mood: Mood;
  gesture?: Gesture;
  emote?: string;
  thought: string;
}

/** How each archetype carries a knockout. */
export const VICTORY_ACTS: Record<ArchetypeId, Act> = {
  brawler: {
    mood: "gloating",
    gesture: "puff",
    emote: "💪",
    thought: "Flexing over {name}",
  },
  tactician: {
    mood: "smug",
    gesture: "nod",
    emote: "✔️",
    thought: "{name} fell for it",
  },
  survivor: {
    mood: "relieved",
    gesture: "droop",
    emote: "💦",
    thought: "Can't believe that worked on {name}",
  },
  scavenger: {
    mood: "cheering",
    gesture: "hop",
    emote: "✨",
    thought: "Adding {name} to the collection",
  },
  bully: {
    mood: "gloating",
    gesture: "laugh",
    emote: "😂",
    thought: "Laughing at {name}",
  },
  avenger: {
    mood: "proud",
    gesture: "nod",
    emote: "🔥",
    thought: "Crossing {name} off the list",
  },
  juggernaut: {
    mood: "proud",
    gesture: "nod",
    emote: "😤",
    thought: "Barely noticed {name}",
  },
  wildcard: {
    mood: "cheering",
    gesture: "twirl",
    emote: "🎵",
    thought: "Dancing about {name}",
  },
};

/** How each archetype reacts when the viewer taps it. */
export const POKE_ACTS: Record<ArchetypeId, Act> = {
  brawler: {
    mood: "angry",
    gesture: "puff",
    emote: "💢",
    thought: "“What are you looking at?”",
  },
  tactician: {
    mood: "curious",
    gesture: "nod",
    emote: "❓",
    thought: "“Taking notes on you, too.”",
  },
  survivor: {
    mood: "shocked",
    gesture: "flinch",
    emote: "❗",
    thought: "“Please don't do that!”",
  },
  scavenger: {
    mood: "eager",
    gesture: "hop",
    emote: "✨",
    thought: "“Did you bring me something?”",
  },
  bully: {
    mood: "gloating",
    gesture: "laugh",
    emote: "😂",
    thought: "“Watch what I do to these guys.”",
  },
  avenger: {
    mood: "angry",
    gesture: "nod",
    emote: "🔥",
    thought: "“I'll remember that.”",
  },
  juggernaut: {
    mood: "weary",
    gesture: "nod",
    emote: "💤",
    thought: "“…Hm? Oh. Hello.”",
  },
  wildcard: {
    mood: "winking",
    gesture: "twirl",
    emote: "🎵",
    thought: "“Again! Again!”",
  },
};

/** Poked too often in a row, everyone feels the same about it. */
export const POKED_TOO_MUCH: Act = {
  mood: "angry",
  gesture: "shake",
  emote: "💢",
  thought: "“Stop poking me!”",
};
export const TOO_MANY_POKES = 4;
