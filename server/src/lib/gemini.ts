/**
 * Gemini AI wrapper.
 * Falls back to a deterministic commentary when no API key is set,
 * so the simulator always works in a demo/test environment.
 */

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

interface BallData {
  batsmanName: string;
  bowlerName: string;
  runs: number;
  extras: number;
  extraType?: string | null;
  isWicket: boolean;
  wicketType?: string | null;
  overNumber: number;
  ballInOver: number;
  totalRuns: number;
  totalWickets: number;
}

async function callGemini(prompt: string, maxTokens = 200): Promise<string> {
  if (!GEMINI_API_KEY) throw new Error('No GEMINI_API_KEY');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens: maxTokens, temperature: 0.7 },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_LOW_AND_ABOVE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_LOW_AND_ABOVE' },
    ],
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini ${res.status}: ${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
}

/** Deterministic fallback commentary – never undefined */
function fallbackCommentary(ball: BallData): string {
  if (ball.isWicket) {
    return `OUT! ${ball.batsmanName} is dismissed by ${ball.bowlerName}${ball.wicketType ? ` (${ball.wicketType})` : ''}. Big wicket!`;
  }
  if (ball.extraType === 'wide') return `Wide ball from ${ball.bowlerName}. Extra run added.`;
  if (ball.extraType === 'no-ball') return `No-ball! Free hit coming up. ${ball.runs} run(s) off the bat.`;
  if (ball.runs === 6) return `SIX! ${ball.batsmanName} launches ${ball.bowlerName} into the stands!`;
  if (ball.runs === 4) return `FOUR! ${ball.batsmanName} drives ${ball.bowlerName} to the boundary.`;
  if (ball.runs === 0) return `Dot ball. Good delivery from ${ball.bowlerName}, ${ball.batsmanName} defends.`;
  return `${ball.runs} run${ball.runs > 1 ? 's' : ''} taken by ${ball.batsmanName} off ${ball.bowlerName}.`;
}

/** Generate a single line of ball commentary, non-blocking (never throws). */
export async function generateBallCommentary(ball: BallData): Promise<string> {
  if (!GEMINI_API_KEY) return fallbackCommentary(ball);

  const prompt = `You are a cricket commentator. Generate ONE punchy sentence of live commentary for this delivery. Use ONLY the data provided; do not invent any other facts.

Ball data:
- Over: ${ball.overNumber}.${ball.ballInOver}
- Batsman: ${ball.batsmanName}
- Bowler: ${ball.bowlerName}
- Runs scored: ${ball.runs}
- Extras: ${ball.extras}${ball.extraType ? ` (${ball.extraType})` : ''}
- Wicket: ${ball.isWicket}${ball.wicketType ? ` (${ball.wicketType})` : ''}
- Score now: ${ball.totalRuns}/${ball.totalWickets}

Respond with exactly one sentence, no quotes.`;

  try {
    const text = await callGemini(prompt, 80);
    return text || fallbackCommentary(ball);
  } catch (err) {
    console.warn('[Gemini] Commentary fallback:', (err as Error).message);
    return fallbackCommentary(ball);
  }
}

/** Answer a question grounded strictly in provided match data. */
export async function askMatchQuestion(question: string, matchContext: string): Promise<string> {
  if (!GEMINI_API_KEY) {
    return 'AI is not configured. Here is what the data says: ' + matchContext.slice(0, 300);
  }

  const prompt = `You are a cricket analyst assistant. Answer the fan's question using ONLY the match data provided below. 
If the data does not contain enough information to answer accurately, say exactly: "I don't have enough data to answer that."
Never invent player names, scores, or statistics.

MATCH DATA:
${matchContext}

FAN QUESTION: ${question}

Answer in 1-3 sentences, grounded only in the data above.`;

  try {
    const text = await callGemini(prompt, 150);
    return text || "I don't have enough data to answer that.";
  } catch (err) {
    console.warn('[Gemini] Ask fallback:', (err as Error).message);
    return "I couldn't reach the AI right now. Please try again.";
  }
}

/** Moderate a chat message. Returns true if the message is abusive/inappropriate. */
export async function moderateMessage(text: string): Promise<{ blocked: boolean; reason?: string }> {
  if (!GEMINI_API_KEY) {
    // Simple keyword fallback
    const badWords = /\b(fuck|shit|bastard|asshole|bitch|cunt|dick|nigger|faggot)\b/i;
    if (badWords.test(text)) return { blocked: true, reason: 'Abusive language detected' };
    return { blocked: false };
  }

  const prompt = `Classify this cricket fan chat message as SAFE or UNSAFE. 
UNSAFE means: hate speech, extreme abuse, threats, sexual content, spam.
Normal cricket enthusiasm, mild frustration, and casual language is SAFE.

Message: "${text.slice(0, 500)}"

Respond with exactly one word: SAFE or UNSAFE. If UNSAFE, add a colon and a brief reason (max 10 words).`;

  try {
    const result = await callGemini(prompt, 30);
    if (result.toUpperCase().startsWith('UNSAFE')) {
      const reason = result.includes(':') ? result.split(':')[1].trim() : 'Inappropriate content';
      return { blocked: true, reason };
    }
    return { blocked: false };
  } catch (err) {
    console.warn('[Gemini] Moderation fallback:', (err as Error).message);
    return { blocked: false }; // fail open so chat still works
  }
}

/** Generate innings summary with 3 highlights. */
export async function generateInningsSummary(
  innings: number,
  balls: BallData[],
  totalRuns: number,
  totalWickets: number,
  overs: number
): Promise<string> {
  if (!GEMINI_API_KEY) {
    return `Innings ${innings} ended: ${totalRuns}/${totalWickets} in ${overs} overs.`;
  }

  const topScorer = findTopScorer(balls);
  const topWicketTaker = findTopWicketTaker(balls);

  const prompt = `You are a cricket analyst. Write a 3-sentence innings summary with 3 highlights.
Use ONLY the stats provided. Do not invent any numbers.

Innings ${innings} stats:
- Total: ${totalRuns}/${totalWickets} in ${overs} overs
- Run rate: ${overs > 0 ? (totalRuns / overs).toFixed(2) : 0}
- Top scorer: ${topScorer.name} (${topScorer.runs} runs)
- Top wicket taker: ${topWicketTaker.name} (${topWicketTaker.wickets} wickets)
- Boundaries (4s): ${balls.filter((b) => b.runs === 4 && !b.extraType).length}
- Sixes (6s): ${balls.filter((b) => b.runs === 6).length}

Write exactly 3 sentences, each highlighting a key moment or performer.`;

  try {
    return (await callGemini(prompt, 200)) || `Innings ${innings}: ${totalRuns}/${totalWickets} in ${overs} overs.`;
  } catch {
    return `Innings ${innings} ended: ${totalRuns}/${totalWickets} in ${overs} overs.`;
  }
}

function findTopScorer(balls: BallData[]): { name: string; runs: number } {
  const map: Record<string, number> = {};
  for (const b of balls) {
    if (!b.extraType) map[b.batsmanName] = (map[b.batsmanName] || 0) + b.runs;
  }
  const [name = 'Unknown', runs = 0] = Object.entries(map).sort((a, b) => b[1] - a[1])[0] || [];
  return { name: String(name), runs: Number(runs) };
}

function findTopWicketTaker(balls: BallData[]): { name: string; wickets: number } {
  const map: Record<string, number> = {};
  for (const b of balls) {
    if (b.isWicket) map[b.bowlerName] = (map[b.bowlerName] || 0) + 1;
  }
  const [name = 'Unknown', wickets = 0] = Object.entries(map).sort((a, b) => b[1] - a[1])[0] || [];
  return { name: String(name), wickets: Number(wickets) };
}
