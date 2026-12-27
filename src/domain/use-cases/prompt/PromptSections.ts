import { User, calculateAge } from '../../entities/User';
import { WeightRecord } from '../../entities/WeightRecord';
import { CSV_PROMPT_CONTRACT } from '../routine/CsvPromptContract';

export function latestReading(
    records: WeightRecord[],
    pick: (record: WeightRecord) => number | null,
): WeightRecord | null {
    return [...records]
        .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())
        .find((record) => pick(record) !== null) ?? null;
}

export function buildGoalSection(user: User): string {
    return `## Goal
- Objective: ${user.objective}
- Reference weight: ${user.goalWeight} kg. This is only one indicator of the objective. Body composition (fat vs. muscle), health markers and performance matter as well, so the weight may stay the same while the user becomes healthier.`;
}

export function buildProfileSection(user: User, weightRecords: WeightRecord[]): string {
    const latestWeight = latestReading(weightRecords, (record) => record.weightKg);
    const latestBodyFat = latestReading(weightRecords, (record) => record.bodyFatPercentage);
    const latestProtein = latestReading(weightRecords, (record) => record.proteinPercentage);

    return `## User Profile
- Name: ${user.name}
- Age: ${calculateAge(user.dateOfBirth)} years
- Height: ${user.height} cm
- Current Weight: ${latestWeight?.weightKg ?? 'Unknown'} kg
- Goal Weight: ${user.goalWeight} kg
- Body Fat Percentage: ${latestBodyFat?.bodyFatPercentage ?? 'Unknown'}%
- Protein Percentage: ${latestProtein?.proteinPercentage ?? 'Unknown'}%`;
}

const CSV_FORMATTING_RULES = `**CSV formatting rules (strictly follow these):**
- "dia": Portuguese weekday name (e.g. "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo").
- "horário": start time only in HH:MM format (e.g. "07:30"). Do NOT use ranges (e.g. "07:30-08:30").
- "atividade/refeição": for workout sessions use ONLY one of the exact values: "Calistenia", "HIT", or "Musculação". For meals use descriptive names (e.g. "Café da Manhã", "Almoço", "Lanche da Tarde", "Jantar", "Ceia").
- "o que fazer/o que comer":
  - For meals: describe foods, ingredients, and portion sizes (e.g. "2 fatias de pão integral + 3 ovos mexidos + 1 banana").
  - For workouts: list exercises separated by "+". Follow the prescription syntax:
    * Rep-based: "<sets>x <reps> <Nome do Exercício>" (e.g. "4x 10-12 Flexão declinada", "3x 10 Supino reto").
    * Time-based: "<sets>x <duração>s ou min <Nome>" (e.g. "4x 45s Wall sit", "3x 1:20min Prancha").
    * Weight / load: include in parentheses with kg (e.g. "(7kg)", "(4.5kg)").
    * Rest intervals: include rest between series and rest before next exercise (e.g. "(descanso: 15s / 30s transição)", "(rest: 15s, 30s proximo)", or trailing "+ 15s rest").
    * Shared sets prefix: "3 séries: 45s prancha + 35s wall sit (4.5kg) + 26 shoulder taps".
    * Alternatives: separate with "/" (e.g. "3x 12-15 Bicep curl (4kg) / KB halo (7.5kg)").
    * HIT/video: 1x 25min Treino HIT (one exercise, one timed set; no invented reps/load).
- "foco/motivo": for workouts, the muscle group / workout focus (e.g. "Peitoral e Tríceps", "Core & Estabilidade"). For meals, the biological/nutritional objective (e.g. "Aporte proteico e fibras", "Recuperação pós-treino").`;

export const OUTPUT_FORMAT_SECTION = `## Output Format
The weekly plan must be a single CSV with columns:
dia;horário;atividade/refeição;o que fazer/o que comer;foco/motivo

${CSV_FORMATTING_RULES}

${CSV_PROMPT_CONTRACT}`;

export const CLOSING_REMINDER =
    "Ensure the plan is realistic, achievable, and serves the user's full objective as described in the Goal section, not only the target weight.";
