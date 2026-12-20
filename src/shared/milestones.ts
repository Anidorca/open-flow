/**
 * Fun stats, speaking speed comparisons, and word-count milestones
 * ("You already talked as much as a comic book!") shared across
 * the Home dashboard and floating Bottom Pill popup cards.
 */

export interface WordMilestone {
  id: string;
  minWords: number;
  title: string;
  article: string;
  emoji: string;
  tagline: string;
}

export const WORD_MILESTONES: readonly WordMilestone[] = [
  {
    id: 'sticky-note',
    minWords: 0,
    title: 'Sticky Note',
    article: 'a sticky note',
    emoji: '📝',
    tagline: 'Warming up your voice',
  },
  {
    id: 'postcard',
    minWords: 50,
    title: 'Postcard',
    article: 'a postcard',
    emoji: '✉️',
    tagline: 'Wish you were typing less',
  },
  {
    id: 'hit-song',
    minWords: 200,
    title: 'Pop Song',
    article: 'a pop song',
    emoji: '🎵',
    tagline: 'Enough words for a full chorus & verse',
  },
  {
    id: 'comic-book',
    minWords: 500,
    title: 'Comic Book',
    article: 'a comic book',
    emoji: '💬',
    tagline: 'Speech bubbles unlocked',
  },
  {
    id: 'short-story',
    minWords: 1500,
    title: 'Short Story',
    article: 'a short story',
    emoji: '📖',
    tagline: 'Effortless storytelling at voice speed',
  },
  {
    id: 'hp-chapter',
    minWords: 4000,
    title: 'Harry Potter Chapter',
    article: 'a Harry Potter chapter',
    emoji: '⚡',
    tagline: 'Pure keyboard magic without touching keys',
  },
  {
    id: 'little-prince',
    minWords: 10000,
    title: 'The Little Prince',
    article: 'The Little Prince',
    emoji: '✨',
    tagline: 'A classic book spoken out loud',
  },
  {
    id: 'novella',
    minWords: 25000,
    title: 'Full Novella',
    article: 'a full novella',
    emoji: '📚',
    tagline: 'Your fingers owe you a vacation',
  },
  {
    id: 'great-gatsby',
    minWords: 47000,
    title: 'The Great Gatsby',
    article: 'The Great Gatsby',
    emoji: '🥂',
    tagline: 'Legendary output at speaking speed',
  },
  {
    id: 'full-novel',
    minWords: 90000,
    title: 'Full Novel',
    article: 'a full-length novel',
    emoji: '🏆',
    tagline: 'Certified voice-typing grandmaster',
  },
];

export const AVERAGE_TYPING_WPM = 45;

export interface MilestoneInput {
  totalWords: number;
  averageWpm: number;
  totalSessions?: number;
  streakDays?: number;
}

export interface MilestoneSummary {
  totalWords: number;
  averageWpm: number;
  speedMultiplier: number;
  timeSavedMinutes: number;
  espressosSaved: number;
  streakDays: number;
  current: WordMilestone;
  next: WordMilestone | null;
  progressPct: number;
  wordsToNext: number;
  /** Playful main headline e.g. "You already talked as much as a comic book!" */
  headline: string;
  /** Speed comparison line e.g. "You talk at 148 WPM — 3.3× faster than typing" */
  speedLine: string;
  /** Extra charming fun fact */
  funFact: string;
}

export function buildMilestoneSummary(input: MilestoneInput): MilestoneSummary {
  const totalWords = Math.max(0, Math.round(Number.isFinite(input.totalWords) ? input.totalWords : 0));
  const rawWpm = Number.isFinite(input.averageWpm) && input.averageWpm > 0 ? Math.round(input.averageWpm) : 0;
  const effectiveWpm = rawWpm > 0 ? rawWpm : 135;
  const streakDays = Math.max(0, Math.round(Number.isFinite(input.streakDays ?? 0) ? (input.streakDays ?? 0) : 0));

  let currentIdx = 0;
  for (let i = 0; i < WORD_MILESTONES.length; i++) {
    if (totalWords >= WORD_MILESTONES[i].minWords) {
      currentIdx = i;
    }
  }

  const current = WORD_MILESTONES[currentIdx];
  const next = currentIdx + 1 < WORD_MILESTONES.length ? WORD_MILESTONES[currentIdx + 1] : null;

  let progressPct = 100;
  let wordsToNext = 0;
  if (next) {
    const span = Math.max(1, next.minWords - current.minWords);
    const earned = Math.max(0, totalWords - current.minWords);
    progressPct = Math.min(100, Math.max(0, Math.round((earned / span) * 100)));
    wordsToNext = Math.max(0, next.minWords - totalWords);
  }

  const speedMultiplier = Number(Math.max(1, effectiveWpm / AVERAGE_TYPING_WPM).toFixed(1));
  const typingMinutes = totalWords / AVERAGE_TYPING_WPM;
  const speakingMinutes = totalWords / Math.max(AVERAGE_TYPING_WPM + 5, effectiveWpm);
  const timeSavedMinutes = Math.max(0, Math.round(typingMinutes - speakingMinutes));
  const espressosSaved = Math.max(1, Math.round(timeSavedMinutes / 4));

  const headline =
    totalWords >= 50
      ? `You already talked as much as ${current.article}!`
      : totalWords > 0
        ? `${totalWords.toLocaleString()} words spoken — ${wordsToNext} more to reach ${next?.article ?? 'a postcard'}!`
        : 'Speak your first sentence to unlock your comic book milestone!';

  const speedLine =
    rawWpm > 0
      ? `You talk at ${rawWpm} WPM — ${speedMultiplier}× faster than typing`
      : 'Average voice speed is ~3× faster than typing';

  let funFact: string;
  if (timeSavedMinutes >= 4) {
    funFact = `Saved ~${timeSavedMinutes} min so far — enough time to brew ${espressosSaved} ${espressosSaved === 1 ? 'espresso' : 'espressos'}.`;
  } else if (next && wordsToNext > 0) {
    funFact = `${wordsToNext.toLocaleString()} words away from ${next.article} ${next.emoji}`;
  } else {
    funFact = current.tagline;
  }

  return {
    totalWords,
    averageWpm: rawWpm,
    speedMultiplier,
    timeSavedMinutes,
    espressosSaved,
    streakDays,
    current,
    next,
    progressPct,
    wordsToNext,
    headline,
    speedLine,
    funFact,
  };
}

export interface MilestoneUnlockCheckInput {
  previousTotalWords: number;
  newTotalWords: number;
  sessionWpm: number;
  streakDays: number;
  sessionCount?: number;
}

export interface UnlockedMilestone {
  id: string;
  emoji: string;
  title: string;
  headline: string;
  funFact: string;
}

/**
 * Detects whether the latest dictation just crossed a fun word-count,
 * speed, or streak milestone so we can pop up a cheerful celebration card
 * from below the screen.
 */
export function detectNewlyUnlockedMilestone(
  input: MilestoneUnlockCheckInput,
): UnlockedMilestone | null {
  const prev = Math.max(0, Math.round(input.previousTotalWords));
  const next = Math.max(0, Math.round(input.newTotalWords));
  if (next <= prev) return null;

  // 1. First ever dictation celebration!
  if (prev === 0 && next > 0) {
    return {
      id: 'first-words',
      emoji: '🎉',
      title: 'First Voice Note!',
      headline: 'Your voice just typed for you!',
      funFact:
        input.sessionWpm > 0
          ? `That was ${Math.round(input.sessionWpm)} WPM — way faster than typing.`
          : 'Just keep talking to unlock the Postcard & Comic Book milestones!',
    };
  }

  // 2. Check if we crossed any WORD_MILESTONES threshold (Postcard, Pop Song, Comic Book, etc.)
  for (let i = WORD_MILESTONES.length - 1; i >= 1; i--) {
    const m = WORD_MILESTONES[i];
    if (prev < m.minWords && next >= m.minWords) {
      const savedMin = Math.max(1, Math.round(next / AVERAGE_TYPING_WPM - next / 145));
      return {
        id: m.id,
        emoji: m.emoji,
        title: `${m.title} Unlocked!`,
        headline: `You already talked as much as ${m.article}!`,
        funFact: `${next.toLocaleString()} words spoken · ~${savedMin} min saved so far.`,
      };
    }
  }

  // 3. Speed milestone (150+ WPM burst) every ~5 sessions
  if (input.sessionWpm >= 150 && (input.sessionCount ?? 0) % 5 === 0) {
    const mult = Number((input.sessionWpm / AVERAGE_TYPING_WPM).toFixed(1));
    return {
      id: 'speed-burst',
      emoji: '⚡',
      title: 'Speed Demon!',
      headline: `You just spoke at ${Math.round(input.sessionWpm)} WPM!`,
      funFact: `That is ${mult}× faster than average typing speed.`,
    };
  }

  // 4. Every 250 words mini fun-fact check-in between major milestones
  if (Math.floor(prev / 250) < Math.floor(next / 250) && next >= 250) {
    const summary = buildMilestoneSummary({
      totalWords: next,
      averageWpm: input.sessionWpm || 140,
      streakDays: input.streakDays,
    });
    return {
      id: `words-${Math.floor(next / 250) * 250}`,
      emoji: summary.current.emoji,
      title: `${next.toLocaleString()} Words!`,
      headline: summary.headline,
      funFact: summary.funFact,
    };
  }

  return null;
}

