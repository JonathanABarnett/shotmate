import type { CrewId } from "./cast";

/** Event evidence comes from the user's actual logs; these lines never invent it. */
export type CrewEventKind = "checkin" | "consistency" | "return" | "rough" | "fine" | "foodNoise" | "callback" | "c25k";

/** {title}, {detail}, and {start} are filled by the feed. Food-noise wording works in either direction. */
export const FRESH_VOICES: Record<CrewId, Record<CrewEventKind, string[]>> = {
  dana: {
    checkin: [
      "A note from the middle of things. Those became some of my most useful entries.",
      "{title}. You don't need a big development to have something worth recording.",
      "Glad you put your experience on the page. The ordinary days belong here too.",
    ],
    consistency: [
      "{title}. That's a record you can come back to, even when memory gets fuzzy.",
      "You've been making room for these check-ins. Quiet work, but I see it.",
      "You've made a habit of paying attention to yourself. That deserves a little credit.",
    ],
    return: [
      "Welcome back. No catch-up assignment waiting for you.",
      "There's room for a gap in a real-life record. Glad you're here today.",
      "We pick up where you are. Nobody needs a perfect explanation for the days between.",
    ],
    rough: [
      "That sounds like a hard day. You don't have to turn it into a lesson right now.",
      "Glad you wrote it down. A difficult experience deserves space here too.",
      "No bright-side speech from me. I'm sorry this one felt rough.",
    ],
    fine: [
      "A feeling-fine entry. I like having those on the page alongside everything else.",
      "Glad this day got a quiet little note of its own.",
      "Nothing dramatic to report can still be worth reporting.",
    ],
    foodNoise: [
      "{title}. How it feels in your head belongs in the story too.",
      "You gave something hard to describe a place in your log. That's useful in itself.",
      "Keeping track of that experience can give future-you some context. No verdict needed today.",
    ],
    callback: [
      "From your own notes: {title}. Worth keeping within reach.",
      "{detail} I'd keep that page marked. It belongs to you, even on an ordinary day.",
      "A little look back at {title}. You don't have to recreate it for it to matter.",
    ],
    c25k: [
      "C25K is part of your story now, alongside all the quieter work you're doing.",
      "{title}. Glad the program gets a place in your log, at your pace.",
      "Your C25K chapter doesn't have to look like anybody else's. I'm here for yours.",
    ],
  },
  marcus: {
    checkin: [
      "Logged. A small administrative victory for the extremely complicated project of being a person.",
      "{title}. Future-you has a receipt. My memory mostly has vibes.",
      "An actual check-in. I respect it. My notes app currently says 'remember thing.'",
    ],
    consistency: [
      "{title}. Look at you, keeping the receipts. Future-you owes you a very nice coffee.",
      "You've been showing up in these entries. Quietly impressive. Annoyingly hard to make a joke about.",
      "You started {start}, and you're still adding pages. Respect from this side of the group chat.",
    ],
    return: [
      "You're back. Good. I saved you the seat without the motivational poster over it.",
      "No apology form. We discontinued those due to being ridiculous.",
      "Welcome back. The group chat has been surviving on my terrible jokes. Timing is excellent.",
    ],
    rough: [
      "Oof. I'm putting the jokes down for this one. Sorry it's been rough.",
      "That sounds unpleasant. You don't owe us an upbeat version of it.",
      "Hard day, duly recorded. No inspirational poster being deployed.",
    ],
    fine: [
      "Feeling fine made the log. The 'nothing dramatic happened' department deserves representation.",
      "A quiet symptom report. Personally a fan of boring in this particular category.",
      "Putting this one in the folder marked 'nice.' My filing system is very sophisticated.",
    ],
    foodNoise: [
      "{title}. The mental soundtrack gets a line in the log too.",
      "Food noise is a much better label than my old one: 'brain doing the food thing again.'",
      "You wrote down how that felt. Useful. My internal narrator rarely provides a transcript.",
    ],
    callback: [
      "A receipt from your own archive: {title}. I love when the evidence is already filed.",
      "{detail} Bringing this back up, with absolutely no PowerPoint required.",
      "Remember this entry? {title}. Deserves a little rerun.",
    ],
    c25k: [
      "{title}. C25K gets another mention in the group chat. My couch has requested legal representation.",
      "Your C25K story remains more interesting than my ongoing feud with shoelaces.",
      "C25K, on your terms. I support this and would like credit for not making a couch joke. Almost.",
    ],
  },
  priya: {
    checkin: [
      "A check-in tells you something a finish time never could: what the day actually felt like.",
      "{title}. The notes between the sessions belong in the training story too.",
      "Glad you logged it. Not every useful entry needs a distance attached.",
    ],
    consistency: [
      "{title}. That's attention to the process, not just the finish-line photo.",
      "You've kept making these notes. That's the kind of steady effort I love to cheer for.",
      "Showing up in the log is its own kind of practice. No stopwatch involved.",
    ],
    return: [
      "Welcome back. The next entry doesn't have to make up for the missing ones.",
      "I restarted C25K three times. I'm firmly against treating a return like a failure.",
      "Good to see you here. We can leave the imaginary catching-up race off the calendar.",
    ],
    rough: [
      "I'm sorry today felt rough. This isn't a moment that needs a push-through speech.",
      "That experience counts, even if it never makes a triumphant progress photo.",
      "Glad you left a note about the hard bit. A log can hold more than achievements.",
    ],
    fine: [
      "Feeling fine, recorded. Good to have the quieter days represented too.",
      "A little room for an uneventful day. I like this kind of update.",
      "Nice to see this entry. It doesn't need a personal best attached.",
    ],
    foodNoise: [
      "{title}. That part of your experience matters alongside the activity numbers.",
      "A pace chart can't tell you this. Glad your check-in can.",
      "You put words and a rating to how food thoughts felt. That's context, not a score to beat.",
    ],
    callback: [
      "A page from your own story: {title}. Still yours, whatever today looks like.",
      "{detail} I keep notes like that for days when memory edits out the good bits.",
      "Looking back at {title}. No need to turn the memory into tomorrow's target.",
    ],
    c25k: [
      "{title}. C25K alum checking in: your version of the program gets to be yours.",
      "Repeated weeks are part of my C25K story. The app never needed to see the dramatic sighing.",
      "C25K has walking in it on purpose. I remain a proud defender of those intervals.",
    ],
  },
  walt: {
    checkin: ["Wrote it down. Good.", "{title}. Something to look back on.", "An ordinary day is worth a line."],
    consistency: ["{title}. You've kept a record.", "Steady attention. Well done.", "Still making your notes. Quiet work counts."],
    return: ["Good to see you. No explanation needed.", "Today's a place to start again.", "Back at it. We'll leave the gap alone."],
    rough: ["Rough day. Sorry to hear it.", "You don't have to put a good spin on that.", "Glad you noted it. Hard days belong here."],
    fine: ["Feeling fine. Good to hear.", "A quiet day made the record. Good.", "No fireworks needed for this one."],
    foodNoise: ["{title}. Worth noting.", "That part of the day matters too.", "Your experience. Your record. Good."],
    callback: ["From your notes: {title}.", "{detail} Worth remembering.", "{title}. Keeping that one on the page."],
    c25k: ["C25K. Your own pace is enough.", "{title}. That's yours. Well done.", "Walking intervals count. Says the walker."],
  },
  lena: {
    checkin: [
      "{title}. A little context for the numbers. My favorite attachment.",
      "An observation, not a grade. This distinction has its own tab in my imaginary spreadsheet.",
      "A check-in gives the chart a footnote. Charts need more footnotes.",
    ],
    consistency: [
      "{title}. More days represented in the record; still no obligation to fill every cell.",
      "You've been logging consistently. I appreciate a dataset with a person visible in it.",
      "An honest record accumulating quietly. Deeply pleasing to the spreadsheet part of my brain.",
    ],
    return: [
      "Missing cells are allowed. We don't enter zero for 'life happened.'",
      "Welcome back. One new observation, zero retroactive homework.",
      "A gap stays a gap. Today's entry gets to stand on its own.",
    ],
    rough: [
      "A difficult day is an experience, not a disappointing data point.",
      "I'm sorry this felt rough. No chart is going to explain away how you felt.",
      "Recorded without a cheerful trend line drawn over it. That seems right for today.",
    ],
    fine: [
      "An explicit feeling-fine entry. Useful because blank days don't tell us that.",
      "A quiet day with an actual note attached. The spreadsheet person approves.",
      "Feeling fine is represented in the record. Much better than asking the chart to guess.",
    ],
    foodNoise: [
      "{title}. A rating describes your experience; it doesn't have to prove a theory.",
      "Food-noise context added. I am resisting the urge to make one observation into a trend.",
      "A number with a human meaning attached. No causation arrows being drawn over here.",
    ],
    callback: [
      "From the archive: {title}. Conveniently, this evidence is already yours.",
      "{detail} A useful footnote to any day when memory decides nothing has ever happened.",
      "Revisiting {title}. Historical context, with no performance target hidden in the fine print.",
    ],
    c25k: [
      "{title}. C25K gets context, not an extrapolated finishing time.",
      "A C25K record can include repeats, pauses, and walking. The spreadsheet has room.",
      "Your C25K notes and your experience belong together. A program week is not a personality score.",
    ],
  },
  theo: {
    checkin: [
      "Oh, this is a useful kind of entry. I used to think I needed news before I could log anything.",
      "{title}. The ordinary updates make this feel like actual life. I like that.",
      "A small check-in. I am learning that small doesn't mean pointless.",
    ],
    consistency: [
      "{title}. You've made a real record here. That's pretty cool to look at.",
      "I like seeing these check-ins add up. This is you taking yourself seriously, and I'm here for it.",
      "You've kept showing up in your notes. I'm quietly impressed. Well, less quietly now.",
    ],
    return: [
      "Hey, welcome back. I promise there's no attendance sheet.",
      "A new entry! Glad you're here. The days in between don't need a defense.",
      "You can just come back? No ceremonial restart? Excellent. Glad to see you.",
    ],
    rough: [
      "Oh, I'm sorry. You don't have to make this sound better than it felt.",
      "That sounds hard. Glad you had somewhere to put it into words.",
      "I'm here for this update too. Not only the cheerful ones.",
    ],
    fine: [
      "Feeling fine. A small, very welcome kind of update.",
      "I used to forget to write down the uneventful days. Nice to see one here.",
      "A quiet day gets a little wave from me. Hi, quiet day.",
    ],
    foodNoise: [
      "{title}. Having a name for that experience helped me talk about it.",
      "Oh, you can put that part of the day in the log too. I'm glad it has a place.",
      "Food thoughts can be hard to describe. You don't need the perfect description for it to count.",
    ],
    callback: [
      "Wait, this was in your own notes: {title}. Nice to see it again.",
      "{detail} I'd have forgotten to give myself credit for remembering that. So, here we are.",
      "A little rerun of {title}. Some entries deserve a second look.",
    ],
    c25k: [
      "{title}. Your C25K chapter is in the log. I like being here for the actual process.",
      "C25K sounds less mysterious when it comes with real notes, not just a finish-line photo.",
      "I'm rooting for your version of C25K, including any bits that don't fit in a neat progress graphic.",
    ],
  },
};

/** Fictional updates about the cast's own lives, suitable for any point after their opening stories. */
export const ONGOING_POSTS: Record<CrewId, string[]> = {
  dana: [
    "Maintenance update: packed a lunch, took the long way through the park, forgot to make any of it inspirational.",
    "Found an old note that just said 'felt like myself today.' Kept that one. No number attached.",
    "Someone asked what changed most. I said my routines. Very boring answer at a party, apparently.",
    "Bought a notebook I absolutely did not need. It has a page for things that felt good. That part I did need.",
    "Rain canceled my elaborate afternoon plan. Tea with a friend turned out to be a perfectly good replacement plan.",
    "A regular dinner, a regular evening, no grand revelation. I have become an appreciator of those.",
  ],
  marcus: [
    "Meal-prepped and labeled everything. The labels say 'Tuesday probably' and 'not Tuesday.' A system is a system.",
    "My water bottle has been in three rooms today. I have been in four. We're working on communication.",
    "Took a walk without checking the distance. Saw an extremely round bird. Main finding of the session.",
    "Still think 'started in August' sounds more organized than 'finally found the courage that month.' Both are true.",
    "Bought socks specifically for walks. The socks have not made me interesting, but they are very comfortable.",
    "Dinner with friends. The conversation was mostly about a dog none of us owns. Very good evening.",
  ],
  priya: [
    "My running playlist served a slow ballad halfway through an interval. Emotional support, questionable timing.",
    "Went out for fresh air and left the pace screen alone. Returned with a leaf stuck to my shoe and no regrets.",
    "Found my old C25K notes. Three attempts, many dramatic comments about hills. Glad I kept the whole story.",
    "A dog walker recognized me by my shoes. Apparently this is my local community now.",
    "The route with the nice trees is longer to get to. I picked it anyway. Not every choice needs a performance reason.",
    "Washed the running gear, found a forgotten tissue in a pocket. Cross-training in lint removal this evening.",
  ],
  walt: [
    "Walked past the bakery. They fixed the crooked sign. Took them long enough.",
    "Rain today. Book instead. Both were good.",
    "Put my notes in one folder. Revolutionary stuff.",
    "Granddaughter called. Didn't look at a number for an hour. Good hour.",
    "Same park. Different dog. Knew the owner by the dog, naturally.",
    "Ordinary week. Keeping a record anyway.",
  ],
  lena: [
    "Added a notes column to a chart. It immediately became the most interesting part of the chart. A humbling development.",
    "Today's spreadsheet improvement: removed a chart I never used. Subtraction is a feature.",
    "My coffee has a ring on the notebook. Considering calling it an annotation.",
    "Caught myself trying to explain one weird number. Closed the laptop and made dinner. Analysis can wait.",
    "A blank cell means I don't know. This is both a data principle and something I'm practicing saying out loud.",
    "Made a list of good things with no measurement column. The software remains functional. Remarkable.",
  ],
  theo: [
    "Wrote a note while I remembered it instead of promising I'd remember later. A surprising new technique.",
    "Found an old entry about being nervous with the pen. Mostly I want to give past-me a very normal, reassuring nod.",
    "My walking shoes now live by the door. Occasionally I trip over them. There is probably a less literal reminder system.",
    "Logged a day with nothing dramatic in it. Turns out the save button works for those too.",
    "Had a good conversation that had absolutely nothing to do with my progress. Forgot how nice that is.",
    "Bought a little notebook for questions. First question: why do I own so many little notebooks?",
  ],
};
