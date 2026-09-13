import type { MomentKind } from "../moments";
import type { CrewId } from "./cast";

/**
 * What each crew member says about a kind of moment. `{title}` and `{n}` (the first number in
 * the title) fill in from the moment. Specific and true beats cheerleading — no advice, no fluff.
 */
export const VOICES: Record<CrewId, Record<Exclude<MomentKind, "tape">, string[]>> = {
  dana: {
    milestone: [
      "{title} — I still remember celebrating mine. Take a moment with this one.",
      "You get to have a little 'look what I did' moment here. I'll back you up.",
      "Trend average, not one good morning — that's why it counts. Nicely done.",
    ],
    badge: [
      "Badges are the habit showing its work. Keep stacking them.",
      "I'd have loved a record like this in month one.",
      "{title}. A little marker of something you've done. Glad it's in the record.",
    ],
    record: [
      "Longest yet. That deserves its own little celebration.",
      "Those minutes are yours. Nicely done.",
      "You did the moving. Own that bit.",
    ],
    win: [
      "This is the stuff that lasts after the scale plateaus. Write more of these.",
      "Love a non-scale win. Those are the ones you remember.",
      "Noted, and rooting for the next one.",
    ],
  },
  marcus: {
    milestone: [
      "{title} 👀 okay, look at you. This calls for an excessively enthusiastic emoji. 🔥",
      "You started {start}. And now this. Respect from your overly enthusiastic cheering section.",
      "A milestone! Please accept this dignified celebration: LET'S GO.",
    ],
    badge: [
      "Badge acquired. I assume it comes with permission to be pleased with yourself.",
      "Pretty sure this one unlocks a smug feeling. Enjoy it.",
      "Every badge you earn I get a little more motivated. Keep going, it's working.",
    ],
    record: [
      "Longest one yet?? I did a 25-minute walk and called it a day.",
      "Okay that's legit. Your record gets a standing ovation from my sitting position.",
      "This is why I follow you. Fine. Shoes on.",
    ],
    win: [
      "That's a win-win. Sorry. Great one though.",
      "Frame it. Small stuff like this is the real progress.",
      "Love this. Adding it to my list of reasons to keep going.",
    ],
  },
  priya: {
    milestone: [
      "{title}, with C25K part of your story too. That's a lot worth giving yourself credit for.",
      "A milestone in the log. Take your little victory lap, figuratively or otherwise.",
      "This gets a proper cheer from me. You've made room for a lot of work along the way.",
    ],
    badge: [
      "{title}. This is yours. Nicely done.",
      "A badge for the collection. I'm a big believer in actually celebrating these.",
      "You earned this one. A very enthusiastic sideline cheer from me.",
    ],
    record: [
      "Longest one yet. That session gets a place in your personal highlight reel.",
      "Big session. Glad you gave it a spot in the log.",
      "A new duration record! The minutes count, whatever kind of moving you did.",
    ],
    win: [
      "Non-scale wins carried me through my plateau. Keep logging them.",
      "Yes. This is the good stuff.",
      "Wins like this are why the scale doesn't get the last word.",
    ],
  },
  walt: {
    milestone: ["{title}. Good.", "Worth a little celebration. You did that.", "Solid. A milestone on the average."],
    badge: ["Badge earned. Well done.", "Good.", "{title}. One for the record."],
    record: ["Longest one. Good work.", "Those minutes are yours.", "Personal record. I like those."],
    win: ["That's a real one.", "Good. Write those down. You forget them otherwise.", "Nice."],
  },
  lena: {
    milestone: [
      "{title} on the 7-day trend — that's the honest number. Congrats, mathematically.",
      "The trend crossed it, not a single weigh-in. That's the one I believe.",
      "A milestone backed by your logged average. Please imagine a small, tasteful spreadsheet celebration.",
    ],
    badge: [
      "{title}. A very satisfying item to add to the record.",
      "Badge earned. I have mentally color-coded the occasion.",
      "A small marker with actual history behind it. I like that.",
    ],
    record: [
      "New duration record logged. That one gets an annotation.",
      "Longest yet. A personal maximum, duly appreciated.",
      "A new high in session minutes. I am being very normal about how satisfying this is.",
    ],
    win: [
      "Unquantifiable and still the best data point of the week.",
      "Noted. Some things the spreadsheet can't hold.",
      "Keep these. They're the ones you'll reread.",
    ],
  },
  theo: {
    milestone: [
      "{title}?? Okay. Okay! That's a moment worth pausing for.",
      "How?? Tell me your secrets. Actually don't, I'll just keep going.",
      "This is the post I needed today. Thank you.",
    ],
    badge: [
      "Another little thing to be pleased about. I am a fan of those.",
      "I just got my first one and felt ridiculous about how happy I was. So, congrats, seriously.",
      "Goals. Literal goals.",
    ],
    record: [
      "Longest one yet — I remember being proud of 12 minutes. Love seeing your record get its moment.",
      "Okay I'm going for a walk right now because of this.",
      "A personal record! Please tell me you're allowing yourself a tiny pleased-with-yourself grin.",
    ],
    win: [
      "Love this. The wins nobody else sees are the ones that count, right?",
      "Saving this for a bad day.",
      "This is so good. What a thing to log.",
    ],
  },
};
/** Tape milestones come from the measuring tape, not the scale — the crew talks about them differently. */
export const TAPE_VOICES: Record<CrewId, string[]> = {
  dana: [
    "A milestone from the tape. Another part of your story gets a little spotlight.",
    "Two tape check-ins behind this one. Glad you kept the measurements.",
    "I kept every tape number in a notebook. This was the entry I reread most.",
  ],
  marcus: [
    "Belt-notch energy. Respect.",
    "The scale gets the headlines; the tape gets the pants. Congrats on the pants.",
    "Okay, the tape thing is real. Buying one tomorrow.",
  ],
  priya: [
    "A tape milestone gets a cheer of its own. Nicely done.",
    "This part of the story has its own measurements. Glad it's in the log.",
    "Two check-ins behind that milestone. A little celebration seems appropriate.",
  ],
  walt: ["Tape milestone. Good.", "Another one for the record.", "Two tape check-ins. Well done."],
  lena: [
    "A different measurement, another part of the picture. Happily adding this to the archive.",
    "Two consecutive readings behind the milestone. Nicely recorded.",
    "The tape gets its own annotation today. I do love an excuse for an annotation.",
  ],
  theo: [
    "I don't even own a tape yet. Buying one because of this.",
    "Wait, the tape moved that much? Okay. Okay okay okay.",
    "This is the first post that made me want to measure.",
  ],
};
