import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Delete, Lightbulb, RotateCcw, Tv } from 'lucide-react';
import { adMobService } from '../services/admob';
import { feedback } from '../services/feedback';

interface WordGuessGameProps {
  coins: number;
  wins: number;
  onSpendCoins: (amount: number) => boolean;
  onWin: (rewardCoins: number) => void;
  onNotify: (msg: string) => void;
}

type LetterState = 'correct' | 'present' | 'absent' | 'empty';

const HINT_COST = 20;
const MAX_GUESSES = 6;

const WORDS_5: string[] = [
  'APPLE', 'BRAIN', 'BRAVE', 'BRICK', 'CHAIN', 'CHAIR', 'CHARM', 'CHASE', 'CHEST', 'CHIEF',
  'CLEAN', 'CLEAR', 'CLOCK', 'CLOUD', 'COAST', 'COUNT', 'CRAFT', 'CRANE', 'CRISP', 'CROWN',
  'DANCE', 'DREAM', 'DRIFT', 'DRINK', 'EARTH', 'EMBER', 'EMPTY', 'EQUAL', 'FAITH', 'FEAST',
  'FIELD', 'FLAME', 'FLASH', 'FLOAT', 'FLOOR', 'FOCUS', 'FORCE', 'FRAME', 'FRESH', 'FRONT',
  'FROST', 'GHOST', 'GIANT', 'GLASS', 'GLIDE', 'GLOBE', 'GLORY', 'GRACE', 'GRAIN', 'GRAND',
  'GRAPE', 'GRAPH', 'GRASP', 'GREEN', 'GUARD', 'GUESS', 'GUIDE', 'HAPPY', 'HEART', 'HEAVY',
  'HONEY', 'HORSE', 'HOUSE', 'HUMAN', 'IMAGE', 'INDEX', 'INPUT', 'JELLY', 'JUICE', 'KNIFE',
  'LASER', 'LAUGH', 'LAYER', 'LEARN', 'LEMON', 'LIGHT', 'LIMIT', 'LUCKY', 'MAGIC', 'MAPLE',
  'MARCH', 'MATCH', 'MEDAL', 'METAL', 'MIGHT', 'MODEL', 'MONEY', 'MONTH', 'MOUNT', 'MOUSE',
  'MUSIC', 'NERVE', 'NIGHT', 'NOISE', 'NORTH', 'NOVEL', 'OCEAN', 'OLIVE', 'ORBIT', 'ORDER',
  'PAINT', 'PANEL', 'PAPER', 'PARTY', 'PEACE', 'PEARL', 'PHASE', 'PHONE', 'PIANO', 'PILOT',
  'PIXEL', 'PLACE', 'PLAIN', 'PLANE', 'PLANT', 'PLATE', 'POINT', 'POWER', 'PRESS', 'PRICE',
  'PRIDE', 'PRIME', 'PRIZE', 'PROOF', 'PROUD', 'PULSE', 'QUEEN', 'QUICK', 'QUIET', 'QUILT',
  'RADIO', 'RAISE', 'RANGE', 'RAPID', 'REACH', 'REACT', 'READY', 'RELAX', 'RIVER', 'ROBIN',
  'ROBOT', 'ROCKY', 'ROUGH', 'ROUND', 'ROUTE', 'ROYAL', 'SCALE', 'SCENE', 'SCORE', 'SCOUT',
  'SHADE', 'SHAPE', 'SHARE', 'SHARK', 'SHARP', 'SHELL', 'SHIFT', 'SHINE', 'SHIRT', 'SHOCK',
  'SHORE', 'SHORT', 'SIGHT', 'SKILL', 'SLEEP', 'SLICE', 'SLIDE', 'SMART', 'SMILE', 'SMOKE',
  'SNAKE', 'SOLAR', 'SOLID', 'SOLVE', 'SOUND', 'SOUTH', 'SPACE', 'SPARK', 'SPEAK', 'SPEED',
  'SPICE', 'SPINE', 'SPLIT', 'SPORT', 'STACK', 'STAGE', 'STAMP', 'STAND', 'START', 'STATE',
  'STEAM', 'STEEL', 'STICK', 'STONE', 'STORE', 'STORM', 'STORY', 'STYLE', 'SUGAR', 'SUNNY',
  'SUPER', 'SWEET', 'SWING', 'TABLE', 'TASTE', 'TEACH', 'THANK', 'THEME', 'THINK', 'THREE',
  'TIGER', 'TIMER', 'TITLE', 'TODAY', 'TOKEN', 'TOUCH', 'TOWER', 'TRACK', 'TRADE', 'TRAIN',
  'TREAT', 'TREND', 'TRIAL', 'TRICK', 'TRUST', 'TRUTH', 'ULTRA', 'UNDER', 'UNION', 'UNITY',
  'UPPER', 'URBAN', 'VALID', 'VALUE', 'VIDEO', 'VIRUS', 'VISIT', 'VITAL', 'VOICE', 'WATCH',
  'WATER', 'WHEEL', 'WHITE', 'WHOLE', 'WORLD', 'WORTH', 'WRITE', 'YIELD', 'YOUNG', 'ZEBRA',
];

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'DEL'],
];

function evaluateGuess(guess: string, target: string): LetterState[] {
  const result: LetterState[] = Array(5).fill('absent');
  const remaining: Record<string, number> = {};

  for (let i = 0; i < 5; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
    } else {
      remaining[target[i]] = (remaining[target[i]] || 0) + 1;
    }
  }

  for (let i = 0; i < 5; i++) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    if (remaining[ch] && remaining[ch] > 0) {
      result[i] = 'present';
      remaining[ch] -= 1;
    }
  }
  return result;
}

function pickRandomWord(): string {
  return WORDS_5[Math.floor(Math.random() * WORDS_5.length)];
}

export const WordGuessGame: React.FC<WordGuessGameProps> = ({
  coins,
  wins,
  onSpendCoins,
  onWin,
  onNotify,
}) => {
  const [target, setTarget] = useState<string>(() => pickRandomWord());
  const [guesses, setGuesses] = useState<string[]>([]);
  const [current, setCurrent] = useState<string>('');
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const keyStates = useMemo(() => {
    const map: Record<string, LetterState> = {};
    const rank: Record<LetterState, number> = { empty: 0, absent: 1, present: 2, correct: 3 };
    guesses.forEach((g) => {
      const evals = evaluateGuess(g, target);
      for (let i = 0; i < 5; i++) {
        const ch = g[i];
        const nextState = evals[i];
        if (!map[ch] || rank[nextState] > rank[map[ch]]) {
          map[ch] = nextState;
        }
      }
    });
    return map;
  }, [guesses, target]);

  const startNewWord = useCallback(() => {
    setTarget(pickRandomWord());
    setGuesses([]);
    setCurrent('');
    setStatus('playing');
  }, []);

  const submitGuess = useCallback(() => {
    if (status !== 'playing') return;
    if (current.length < 5) {
      feedback.sound('error');
      onNotify('Enter 5 letters first');
      return;
    }

    const nextGuesses = [...guesses, current];
    setGuesses(nextGuesses);
    setCurrent('');

    if (current === target) {
      setStatus('won');
      feedback.sound('win');
      void feedback.haptic('success');
      onWin(25);
      void adMobService.trackRoundAndMaybeShowInterstitial();
    } else if (nextGuesses.length >= MAX_GUESSES) {
      setStatus('lost');
      feedback.sound('error');
      void feedback.haptic('error');
      void adMobService.trackRoundAndMaybeShowInterstitial();
    } else {
      feedback.sound('tap');
    }
  }, [current, guesses, onNotify, onWin, status, target]);

  const handleKeyPress = useCallback(
    (key: string) => {
      if (status !== 'playing') return;
      if (key === 'ENTER') {
        submitGuess();
        return;
      }
      if (key === 'DEL' || key === 'BACKSPACE') {
        setCurrent((prev) => prev.slice(0, -1));
        feedback.sound('tap');
        return;
      }
      if (/^[A-Z]$/.test(key) && current.length < 5) {
        setCurrent((prev) => prev + key);
        feedback.sound('tap');
      }
    },
    [current.length, status, submitGuess],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (k === 'ENTER' || k === 'BACKSPACE' || /^[A-Z]$/.test(k)) {
        handleKeyPress(k);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKeyPress]);

  const revealHintLetter = () => {
    if (status !== 'playing') return;
    // Find an index not yet solved correctly in previous guesses
    const solvedIndices = new Set<number>();
    guesses.forEach((g) => {
      for (let i = 0; i < 5; i++) {
        if (g[i] === target[i]) solvedIndices.add(i);
      }
    });

    const padded = current.padEnd(5, ' ').split('');
    let chosenIdx = -1;
    for (let i = 0; i < 5; i++) {
      if (!solvedIndices.has(i) && padded[i] !== target[i]) {
        chosenIdx = i;
        break;
      }
    }
    if (chosenIdx === -1) chosenIdx = 0;

    // Fill current guess up to chosenIdx + 1 or notify exact letter position
    onNotify(`Hint: Letter #${chosenIdx + 1} is "${target[chosenIdx]}"`);
    if (current.length === chosenIdx) {
      setCurrent((prev) => prev + target[chosenIdx]);
    }
    feedback.sound('connect');
  };

  const handleCoinHint = () => {
    if (onSpendCoins(HINT_COST)) {
      revealHintLetter();
    } else {
      onNotify(`Need ${HINT_COST} coins — or watch an ad for a letter hint!`);
    }
  };

  const handleAdHint = async () => {
    const rewarded = await adMobService.showRewardedAd({
      placement: 'word_hint',
      rewardLabel: 'Reveal 1 Letter Position',
    });
    if (rewarded) {
      revealHintLetter();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="game-toolbar">
        <div className="score-boxes">
          <div className="score-box">
            <small>Tries</small>
            <strong>
              {guesses.length}/{MAX_GUESSES}
            </strong>
          </div>
          <div className="score-box">
            <small>Wins</small>
            <strong>{wins}</strong>
          </div>
        </div>

        <button className="icon-btn" onClick={startNewWord} aria-label="New word">
          <RotateCcw size={17} />
        </button>
      </div>

      <div className="word-board">
        {Array.from({ length: MAX_GUESSES }, (_, r) => {
          const isSubmitted = r < guesses.length;
          const isActive = r === guesses.length && status === 'playing';
          const word = isSubmitted ? guesses[r] : isActive ? current : '';
          const evals = isSubmitted ? evaluateGuess(word, target) : null;

          return (
            <div key={r} className="word-row">
              {Array.from({ length: 5 }, (_, c) => {
                const ch = word[c] || '';
                const state = evals ? evals[c] : ch ? 'typed' : 'empty';
                return (
                  <div key={c} className={`word-tile ${state}`}>
                    {ch}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="word-keyboard">
        {KEYBOARD_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="word-kb-row">
            {row.map((key) => {
              const state = key.length === 1 ? keyStates[key] || '' : '';
              const wide = key === 'ENTER' || key === 'DEL';
              return (
                <button
                  key={key}
                  className={`word-kb-key ${wide ? 'wide' : ''} ${state}`}
                  onClick={() => handleKeyPress(key)}
                >
                  {key === 'DEL' ? <Delete size={16} /> : key}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="action-row">
        <button
          className="btn-secondary"
          disabled={status !== 'playing' || coins < HINT_COST}
          onClick={handleCoinHint}
        >
          <Lightbulb size={16} /> Letter ({HINT_COST})
        </button>
        <button
          className="btn-reward"
          disabled={status !== 'playing'}
          onClick={handleAdHint}
        >
          <Tv size={16} /> Free Letter (Ad)
        </button>
      </div>

      {status !== 'playing' && (
        <div className="modal-backdrop">
          <div className="win-card">
            <h3>{status === 'won' ? 'Word Solved!' : 'Out of Tries!'}</h3>
            <p>
              {status === 'won'
                ? `You guessed "${target}" in ${guesses.length} tries! Earned +25 Coins.`
                : `The word was "${target}". Try the next one!`}
            </p>
            <button className="btn-primary full-width" onClick={startNewWord}>
              Next Word
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
